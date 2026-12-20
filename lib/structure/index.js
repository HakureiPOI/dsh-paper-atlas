import { findArxiv } from '../paper.js'
import { parseHtml } from './html.js'
import { parseLatex, sourceDocument } from './latex.js'
import { anchors, align } from './align.js'

const MiB = 1024 * 1024
const base = id => id.replace(/v\d+$/i, '').toLowerCase()
const versioned = id => /v\d+$/i.test(id)
const compatible = (a, b) => base(a) === base(b) && (!versioned(a) || !versioned(b) || a.toLowerCase() === b.toLowerCase())

// Use the validated PDF identifier, pinning the version when the PDF bears
// an arXiv stamp. Never follow URLs from the article, archive, or sidecar.
export function sourceId(paper) {
  const id = paper.source.startsWith('https://arxiv.org/abs/') && findArxiv(paper.source)
  const stamp = paper.pages[0]?.text.split('\n', 30).find(line => /^\s*arXiv:\s*\S+\s+\[/.test(line))
  const marked = findArxiv(stamp)
  if (!id) return marked
  if (marked && !compatible(id, marked)) return
  return marked && versioned(marked) ? marked : id
}

async function download(id, format, signal) {
  const html = format === 'HTML'
  const url = 'https://arxiv.org/' + (html ? 'html/' : 'src/') + id
  const max = (html ? 5 : 8) * MiB
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), redirect: 'error', credentials: 'omit',
    headers: { Accept: html ? 'text/html, application/xhtml+xml' : 'application/x-eprint, application/gzip, application/x-tar, text/plain, */*' },
  })
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > max) {
    await response.body?.cancel()
    throw Error('来源不可用')
  }
  let total = 0
  const chunks = []
  for await (const chunk of response.body) {
    total += chunk.byteLength
    if (total > max) throw Error('来源过大')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, total)
}

async function parse(format, bytes) {
  if (format === 'HTML') return parseHtml(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  return parseLatex(await sourceDocument(bytes))
}

export async function readStructure(doc, { kind, companion, smart }, id, signal, rawPages) {
  const remote = kind === 'arxiv'
  const info = { origin: remote ? 'arXiv' : '本地文件', notes: [] }
  const matches = new Map()
  const result = { info, matches, original: doc.layout }
  if (!remote && !companion) return
  if (remote && !smart) info.notes.push('已关闭智能解析')
  else if (remote && (!id || findArxiv('arXiv:' + id) !== id)) info.notes.push('PDF 编号或版本不一致')
  else if (!doc.layout.geometry) info.notes.push('缺少可靠的 PDF 坐标')
  else {
    const pdf = anchors(doc, rawPages)
    const formats = remote ? ['HTML', 'LaTeX'] : [companion.format === 'HTML' ? 'HTML' : 'LaTeX']
    if (remote) info.id = id
    for (const format of formats) {
      signal.throwIfAborted()
      try {
        let bytes
        if (remote) bytes = await download(id, format, signal)
        else {
          if (typeof companion.data !== 'string' || companion.data.length > 2800000) throw Error()
          bytes = Buffer.from(companion.data, 'base64')
          if (bytes.length > 2 * MiB) throw Error()
        }
        signal.throwIfAborted()
        const source = await parse(format, bytes)
        signal.throwIfAborted()
        if (id && source.id && !compatible(id, source.id.trim().replace(/^arxiv:\s*/i, ''))) {
          info.notes.push(format + ' 编号或版本不一致')
          continue
        }
        const aligned = align(source, pdf, format)
        if (!aligned?.size) {
          info.notes.push(format + (aligned ? ' 未找到唯一对应项' : ' 标题与 PDF 不匹配'))
          continue
        }
        for (const [key, block] of aligned) if (!matches.has(key)) matches.set(key, block)
        if (!pdf.technical || [...matches.values()].some(b => b.kind !== 'heading')) break
      } catch {
        signal.throwIfAborted()
        info.notes.push(format + ' 不可用或超出限制')
      }
    }
  }
  return result
}

function updateBlock(row, block) {
  if (row.structured?.kind === 'heading') {
    row.kind = row.structured.originalKind
    if (row.structured.originalLevel) row.level = row.structured.originalLevel
    else delete row.level
  }
  delete row.structured
  if (!block || row.manualRole) return
  if (block.kind === 'heading') {
    row.structured = { ...block, originalKind: row.kind, originalLevel: row.level }
    row.kind = 'heading'
    row.level = block.level
  } else row.structured = block
}

export function refreshStructureCounts(layout) {
  const counts = { heading: 0, equation: 0, table: 0, algorithm: 0 }
  const formats = new Set()
  for (const page of layout.pages) for (const { structured } of page.rows) {
    if (!structured) continue
    counts[structured.kind]++
    formats.add(structured.format)
  }
  layout.structure = { ...layout.structure, formats: [...formats], counts }
}

// Apply only after reloading the newest notes. Row order, PDF content,
// coordinates, translation keys and reference offsets must remain stable.
export function applyStructure(doc, result) {
  const { layout } = doc
  if (!layout.structure && !result) return
  if (result?.matches.size && result.original !== layout && result.original.pages.some((page, n) => {
    const current = layout.pages[n]
    return current?.number !== page.number || current.rows.length !== page.rows.length ||
      page.rows.some((row, i) => row.text !== current.rows[i].text)
  })) {
    result.matches.clear()
    result.info.notes.push('导入期间 PDF 分段发生变化，请重新导入')
  }
  // An undo may restore the old layout, but must not resurrect content from
  // a discarded sidecar. Keep matches only for the same, unchanged PDF row.
  for (const edit of doc.layoutHistory || []) {
    const page = layout.pages.find(p => p.number === edit.page)
    for (const [i, row] of edit.before.entries()) {
      if (!row.structured) continue
      const index = edit.index + i
      const block = result?.matches.get(edit.page + '-' + index)
      const same = page?.rows[index]?.text === row.text && block?.kind === row.structured.kind
      updateBlock(row, same ? block : undefined)
    }
  }
  for (const page of layout.pages) for (const [i, row] of page.rows.entries()) {
    updateBlock(row, result?.matches.get(page.number + '-' + i))
  }
  if (result) {
    layout.structure = result.info
    refreshStructureCounts(layout)
  } else delete layout.structure
}
