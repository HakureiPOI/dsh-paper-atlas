import { randomUUID } from 'node:crypto'
import { annotationOrder } from './annotations.js'
import { articleMetadata, LAYOUT_SCHEMA, literal } from './article.js'
import { refreshStructureCounts } from './structure/index.js'
import { sourceLanguage } from './translation.js'
import { extractLayoutText } from './pdf.js'
import { extractRegion, rectangle, splitRegions } from './layout-selection.js'

const textRow = row => row && !row.crop && ['title', 'heading', 'body', 'caption', 'meta'].includes(row.kind)
function source(row, text, boxes) {
  const next = { ...row, text, boxes, source: sourceLanguage(text) }
  if (text !== row.text) delete next.structured
  return next
}

function role(row, { kind, level }) {
  if (!textRow({ kind }) || kind === 'heading' && ![1, 2, 3].includes(level)) throw new Error('请选择有效的段落类型或标题层级。')
  const next = { ...row, kind, manualRole: true }
  delete next.structured
  if (kind === 'heading') next.level = level
  else delete next.level
  return next
}

function replacement(page, input, tsv) {
  const { index, operation, at } = input
  const row = page.rows[index]
  if (!Number.isInteger(index) || !row) throw new Error('请重新选择段落。')
  if (operation === 'crop') {
    if (!row.crop) throw new Error('请选择一张原图。')
    const crop = rectangle(input.rect)
    return [{ ...row, crop, boxes: [crop] }]
  }
  if (!textRow(row)) throw new Error('请选择一个文字段落。')
  switch (operation) {
    case 'replace': {
      const { text, boxes } = extractRegion(tsv, rectangle(input.rect))
      if (input.preview !== text) throw new Error('选区文字已变化，请重新预览。')
      return [source(row, text, boxes)]
    }
    case 'role': return [role(row, input)]
    case 'merge': {
      const next = page.rows[index + 1]
      if (!textRow(next)) throw new Error('只能合并本页相邻的文字段落。')
      const a = row.boxes.at(-1), b = next.boxes[0]
      const touching = Math.abs(a.y - b.y) < .0001 && Math.abs(a.x + a.w - b.x) < .0001
      const han = /[\p{Script=Han}，。！？；、：]$/u.test(row.text) && /^\p{Script=Han}/u.test(next.text)
      const join = touching || han || /^[,.!?，。！？；、：]/u.test(next.text) ? '' : ' '
      const text = row.text + join + next.text
      if (text.length > 24000) throw new Error('合并后段落过长。')
      return [source(row, text, [...row.boxes, ...next.boxes])]
    }
    case 'split': {
      if (!Number.isInteger(at) || at <= 0 || at >= row.text.length) throw new Error('请在段落中间选择拆分位置。')
      const left = row.text.slice(0, at).trimEnd(), right = row.text.slice(at).trimStart()
      const grapheme = new Intl.Segmenter().segment(row.text).containing(at)
      if (!left || !right || grapheme.index !== at) {
        throw new Error('请在段落中间选择拆分位置。')
      }
      const [a, b] = splitRegions(tsv, row, at)
      return [source(row, left, a), source({ kind: 'body' }, right, b)]
    }
    default: throw new Error('未知的版面操作。')
  }
}

// Both internal links and highlights refer to character positions in the
// original row. Never search another row for a similar string.
function moveSpan(index, before, after, i, offset, quote) {
  if (!Number.isInteger(offset)) return
  const original = before[i - index].text
  for (const [j, row] of after.entries()) {
    let start = offset
    if (before.length === 2 && i > index || after.length === 2 && j === 1) {
      start += row.text.length - original.length
    } else if (before.length === after.length && original !== row.text) continue
    const end = start + quote.length
    if (start >= 0 && end <= row.text.length && row.text.slice(start, end) === quote) {
      return { i: index + j, start, end }
    }
  }
}

function spliceLinks(links, { page, index, removed, added }, before, after, undo) {
  const saved = [], result = []
  for (const hint of links) {
    if (!hint.from.startsWith(page + '-')) { result.push(hint); continue }
    const i = Number(hint.from.split('-')[1])
    if (i < index) result.push(hint)
    else if (i >= index + removed) result.push({ ...hint, from: page + '-' + (i + added - removed) })
    else {
      saved.push(hint)
      if (undo) continue
      const moved = moveSpan(index, before, after, i, hint.start, hint.label)
      if (moved) result.push({ ...hint, from: page + '-' + moved.i, start: moved.start, end: moved.end })
    }
  }
  return { saved, pdfLinks: undo ? [...result, ...undo.links] : result }
}

// A split can cut through a highlight. Remember just its anchor for undo,
// so later changes to the comment, color and deletion are never rolled back.
function spliceAnnotations(entries, { page, index, removed, added }, before, after, undo, saved) {
  const restore = new Map(undo?.anchors?.map(anchor => [anchor.id, anchor]))
  return entries.map(a => {
    if (a.page !== page || a.i < index) return a
    if (a.i >= index + removed) return { ...a, i: a.i + added - removed }
    if (restore.has(a.id)) return { ...a, ...restore.get(a.id) }
    const moved = moveSpan(index, before, after, a.i, a.textStart, a.quote)
    if (moved) {
      // PDF start and end are physical word offsets, independent of reflow.
      const span = a.source === 'pdf' ? { i: moved.i } : moved
      return { ...a, ...span, textStart: moved.start }
    }
    const { id, i, start, end, textStart } = a
    if (!undo) saved.push({ id, i, start, end, textStart })
    const next = { ...a, i: index }
    delete next.textStart
    if (a.source === 'text') next.start = next.end = 0
    return next
  }).sort(annotationOrder)
}

function changeLayout(doc, page, input, tsv) {
  const { number, rows } = page
  const { operation, index } = input
  const history = doc.layout.edit ? [...(doc.layoutHistory || [])] : []
  const undo = operation === 'undo' ? history.pop() : undefined
  if (operation === 'undo' && (!undo || undo.page !== number || undo.index !== index)) throw new Error('没有可撤销的版面修改。')
  const after = undo ? undo.before : replacement(page, input, tsv)
  const removed = undo ? undo.added : operation === 'merge' ? 2 : 1
  const before = rows.slice(index, index + removed)
  const added = after.length
  const edit = { revision: randomUUID(), page: number, index, removed, added, operation }
  const { saved, pdfLinks } = spliceLinks(doc.layout.pdfLinks || [], edit, before, after, undo)
  const pages = doc.layout.pages.map(p => p === page ? { ...p, rows: rows.toSpliced(index, removed, ...after) } : p)
  const paper = { ...doc.paper }
  const layout = { ...doc.layout, pages, edit, pdfLinks, ...articleMetadata(paper, pages, true) }
  if (layout.structure) refreshStructureCounts(layout)
  const anchors = []
  const annotations = doc.annotations && spliceAnnotations(doc.annotations, edit, before, after, undo, anchors)

  // Splice by identity, not by a global text lookup (duplicate passages
  // can have different translations). Undo touches only the affected rows.
  const translations = { ...doc.translations }
  const prior = rows.map((_, i) => translations[number]?.[i] || null)
  const reuse = removed === 1 && added === 1 && before[0].text === after[0].text &&
    !!literal(before[0]) === !!literal(after[0])
  const pairs = reuse ? [prior[index] ?? undo?.pairs[0] ?? null] :
    undo ? undo.pairs : after.map(() => null)
  const aligned = prior.toSpliced(index, removed, ...pairs)
  if (aligned.some(Boolean)) translations[number] = aligned
  else delete translations[number]
  if (undo) {
    paper.title = undo.title
    paper.truncated = undo.truncated
  } else {
    history.push({ page: number, index, operation, added, before, links: saved, anchors, pairs: prior.slice(index, index + removed),
      title: doc.paper.title, truncated: doc.paper.truncated })
    if (history.length > 40) history.shift()
  }
  if (history.length) {
    const last = history.at(-1)
    edit.undo = { page: last.page, index: last.index, operation: last.operation }
  }
  const next = { ...doc, paper, layout, layoutHistory: history, translations }
  if (annotations) next.annotations = annotations
  if (layout.characters && pages.every(p => p.rows.every((row, i) => {
    const pair = translations[p.number]?.[i]
    return literal(row) || pair?.source === row.source && pair[row.source] === row.text
  }))) next.translated = true
  else delete next.translated
  return next
}

// Never accept a client-supplied layout or text. Re-read just the physical
// page for edits that need word coordinates. A second tab may switch papers,
// start a translation or make other edits while Poppler is running.
export async function editLayout(book, input) {
  const doc = book.reading.check(input)
  const { signal } = book.cancel
  const preview = input.action === 'layout-preview'
  const page = doc.layout?.pages.find(p => p.number === input.page)
  function check() {
    signal.throwIfAborted()
    if (!doc.paper.pdf || !page || !doc.layout.geometry || doc.layout.schema !== LAYOUT_SCHEMA) {
      throw new Error('需要已识别版面的 PDF 原件。')
    }
    if (book.doc !== doc || input.revision !== (doc.layout.edit?.revision ?? null)) throw new Error('版面已变化，请重新打开纠错。')
    if (book.importing || book.migration || book.reading.exporting) throw new Error('正在处理论文，请稍后再试。')
    if (!preview && (book.reading.article || book.reading.translating)) throw new Error('请先暂停翻译，再保存版面修改。')
  }
  check()
  if (book.editingLayout) throw new Error('正在处理上一次版面操作，请稍候。')
  book.editingLayout = true
  try {
    let tsv
    if (preview || ['split', 'replace'].includes(input.operation)) {
      if (preview || input.operation === 'replace') rectangle(input.rect)
      const bytes = await book.reading.pdf(input)
      check()
      tsv = await extractLayoutText(bytes, page.number, page.number, signal)
      check()
    }
    if (preview) return extractRegion(tsv, rectangle(input.rect))
    const next = changeLayout(doc, page, input, tsv)
    try { book.commit(next) } finally {
      // Even if an auxiliary export failed after state.json was saved, the
      // row-indexed links in images and pending rasterizations are stale.
      if (book.doc === next) book.reading.stop()
    }
  } finally { book.editingLayout = false }
}
