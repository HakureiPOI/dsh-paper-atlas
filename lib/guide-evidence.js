// Work only with imported text and the matched rows of this paper. No sidecar,
// image, edit history, translation, annotation or local path belongs in a prompt.
const MAX_PAGES = 40
const MAX_TEXT = 36000
const GAP = '\n[…]\n'
const knownHeading = /^(Abstract|Introduction|Methods?|Methodology|Results?|Experiments?|Evaluation|Discussion|Conclusions?|Limitations?|Threats to validity|Concluding remarks|Ablation study|References|摘要|引言|方法|实验结果|实验|评估|讨论|结论|局限性|有效性威胁|消融实验|参考文献)(?:\s*[:：.—-]\s*|$)/i
const keyHeading = /\b(abstract|introduction|methods?|methodology|approach|experiments?|evaluation|results?|discussion|conclusions?|limitations?|threats to validity|concluding remarks|ablation study)\b|摘要|引言|方法|实验|结果|评估|讨论|结论|局限性|有效性威胁|消融实验/i
const clean = s => s.replace(/\s+/gu, ' ').trim()

function plainBlocks(text, title) {
  const blocks = []
  for (const raw of text.split('\n')) {
    const line = clean(raw)
    if (!line) continue
    const label = line.replace(/^#{1,6}\s+/, '').replace(/^(?:\d+\.)*\d+[.、]?\s+/, '')
    const heading = knownHeading.exec(label)
    if (heading) {
      blocks.push({ kind: 'heading', text: heading[1] })
      const rest = label.slice(heading[0].length)
      if (rest) blocks.push({ kind: 'body', text: rest })
    } else if (!blocks.length && line === title) blocks.push({ kind: 'title', text: line })
    else if (line !== label && label.length < 110) blocks.push({ kind: 'heading', text: line })
    else blocks.push({ kind: 'body', text: line })
  }
  return blocks
}

function layoutBlocks(page, rows, limited) {
  const blocks = []
  let offset = 0
  for (const row of rows) {
    if (row.kind === 'meta') continue
    // Honour the same text boundary as articleMetadata on truncated PDFs.
    const remaining = page.text.length - offset
    if (limited && remaining <= 0) break
    if (row.kind !== 'figure') offset += row.text.length + 2
    const block = row.structured
    if (block?.text && ['table', 'equation', 'algorithm'].includes(block.kind) && (!limited || row.text.length <= remaining)) {
      const label = block.kind === 'algorithm' && row.text.includes('\n') ? row.text.split('\n', 1)[0] : ''
      if (label) blocks.push({ kind: 'caption', text: label })
      const tag = block.kind === 'equation' && block.num && row.text.includes('(' + block.num + ')')
        ? ' (' + block.num + ')' : ''
      blocks.push({ kind: block.kind, text: block.text + tag, structured: true })
    } else if (row.kind !== 'figure') {
      const text = (limited ? row.text.slice(0, remaining) : row.text).trim()
      if (text) blocks.push({ kind: row.kind, text })
    }
  }
  return blocks
}

function sourcePages(paper, layout, target) {
  const pages = new Map()
  const byPage = new Map(layout?.pages?.map(p => [p.number, p.rows]))
  for (const page of paper?.pages ?? []) {
    const n = page.number
    if (!Number.isSafeInteger(n) || n < 1 || pages.has(n) || typeof page.text !== 'string' ||
        (target !== undefined && target !== n)) continue
    const rows = byPage.get(n)
    // Older notebooks may have text but no usable layout.
    const limited = paper.truncated && layout?.geometry && page === paper.pages.at(-1)
    const blocks = rows?.length ? layoutBlocks(page, rows, limited) : plainBlocks(page.text, paper.title)
    if (blocks.length) pages.set(n, { number: n, blocks })
  }
  return [...pages.values()]
}

// Do not spend the guide budget on bibliographies or mistake a cited
// paper's title for a finding. Keep the full pages for explicit follow-ups.
function narrative(pages) {
  let bibliography = false
  const result = []
  for (const page of pages) {
    const blocks = page.blocks.filter(block => {
      if (block.kind === 'heading') {
        bibliography = /^(?:(?:\d+|[ivxlcdm]+)\.?\s+)?(?:references|bibliography|works cited|参考文献)[:：]?$/i.test(block.text.trim())
      }
      return !bibliography
    })
    if (blocks.length) result.push({ ...page, blocks })
  }
  return result
}

function spaced(items, limit) {
  if (items.length <= limit) return items
  if (limit <= 1) return items.slice(0, limit)
  return Array.from({ length: limit }, (_, i) => items[Math.round(i * (items.length - 1) / (limit - 1))])
}

function selectPages(pages) {
  if (pages.length <= MAX_PAGES) return pages
  const keep = new Set([pages[0], pages.at(-1)])
  const headings = pages.filter(p => p.blocks.some(b => b.kind === 'heading' && keyHeading.test(b.text)))
  const data = pages.filter(p => p.blocks.some(b => b.structured))
  for (const page of spaced(headings, MAX_PAGES / 2)) keep.add(page)
  for (const group of [data, headings, pages]) {
    for (const page of spaced(group.filter(p => !keep.has(p)), MAX_PAGES - keep.size)) keep.add(page)
  }
  return pages.filter(p => keep.has(p))
}

// Prefer whole sentences. An exceptionally long unpunctuated passage still
// needs both ends sampled, including results printed at the foot of a page.
function* passages(text, size) {
  let start = 0
  while (text.length - start > size) {
    const window = text.slice(start, start + size)
    const boundaries = /[。！？!?]+[”’）)]*|[.](?=\s)/gu
    let end = 0
    for (const match of window.matchAll(boundaries)) end = match.index + match[0].length
    if (!end) {
      const space = window.lastIndexOf(' ')
      end = space > size / 2 ? space : size
    }
    if (/[\ud800-\udbff]/.test(window[end - 1])) end--
    yield text.slice(start, start + end).trim()
    start += end
  }
  if (text.slice(start).trim()) yield text.slice(start).trim()
}

function pieces(page) {
  const chunks = []
  let key = false
  for (const block of page.blocks) {
    const { kind, text } = block
    if (kind === 'heading') key = keyHeading.test(text)
    const lines = kind === 'body' ? passages(clean(text), 400) : [text]
    for (const part of lines) {
      if (!part) continue
      const previous = chunks.at(-1)
      let priority = key ? 2 : 1
      if (kind === 'heading') priority = key ? 7 : 4
      else if (block.structured) priority = 8
      else if (kind === 'caption' || kind === 'equation' || kind === 'algorithm') priority = 5
      else if (previous?.kind === 'heading' || !previous || previous.kind === 'title') priority = key ? 6 : 4
      if (kind === 'heading' && previous?.kind === 'body') previous.priority = Math.max(previous.priority, 4)
      chunks.push({ ...block, text: part, priority, index: chunks.length, number: page.number })
    }
  }
  if (chunks.length) chunks.at(-1).priority = Math.max(6, chunks.at(-1).priority)
  return chunks
}

function budgetPages(selected) {
  const all = selected.map(pieces)
  const selectedChunks = new Set()
  let remaining = MAX_TEXT
  function add(chunk, quota) {
    if (selectedChunks.has(chunk)) return 0
    const cost = chunk.text.length + GAP.length
    if (cost > Math.min(remaining, quota)) return 0
    selectedChunks.add(chunk)
    remaining -= cost
    return cost
  }
  const rank = (a, b) => b.priority - a.priority
  // Reserve a little context on every selected physical page. Pool the
  // remaining space for equations, tables, methods and results across pages.
  for (const chunks of all) {
    let quota = Math.floor(MAX_TEXT / selected.length / 2)
    for (const chunk of [...chunks].sort(rank)) quota -= add(chunk, quota)
  }
  for (const chunk of all.flat().sort(rank)) add(chunk, remaining)
  let structured = 0, partial = false, characters = 0
  const pages = []
  for (const chunks of all) {
    let text = '', previous
    for (const chunk of chunks) {
      if (!selectedChunks.has(chunk)) { partial = true; continue }
      if (chunk.structured) structured++
      if (previous) text += chunk.index === previous.index + 1 ? '\n' : GAP
      text += chunk.text
      previous = chunk
    }
    if (text) {
      characters += text.length
      pages.push({ number: previous.number, text })
    }
  }
  return { pages, partial, structured, characters }
}

export function guideEvidence(paper, layout, targets) {
  const available = sourcePages(paper, layout)
  const source = narrative(available)
  const selected = targets?.every(t => t.page)
    ? source.filter(p => targets.some(t => t.page === p.number)) : selectPages(source)
  const { pages, partial, structured, characters } = budgetPages(selected)
  const total = Math.max(available.length, paper.pageCount || 0)
  const omitted = available.length !== source.length ||
    source.some((page, i) => page.blocks.length !== available[i].blocks.length)
  const images = layout?.pages?.reduce((sum, p) => sum + p.rows.filter(row => row.kind === 'figure' && !row.structured).length, 0)
  const coverage = {
    ...(images && { images }),
    pages: pages.map(p => p.number), total, characters, structured,
    partial: Boolean(paper.truncated || omitted || partial || pages.length < total),
  }
  return { pages, coverage }
}

export function linkedEvidence(paper, layout, page, passage) {
  if (!Number.isSafeInteger(page)) return []
  const source = sourcePages(paper, layout, page)[0]
  if (!source) return []
  const full = source.blocks.map(b => b.text).join('\n')
  if (full.length <= 3200) return [{ number: page, text: full }]
  // A row selected in a long table must be interpreted with its headers.
  // Preserve whole rows, including their units, rather than sending a clipped cell.
  if (passage) for (const block of source.blocks) {
    if (block.kind !== 'table') continue
    const [header, ...rows] = block.text.split('\n')
    const data = rows.find(row => clean(row).includes(passage) || passage.endsWith(clean(row)))
    if (!data) continue
    const text = block.text.length <= 3200 ? block.text : header + GAP + data
    if (text.length <= 3200) return [{ number: page, text }]
  }
  // Match normalized whitespace, then cut the original source to preserve
  // table cells, algorithm indentation and TeX even on long pages.
  const normalized = passage && clean(full).indexOf(passage)
  let start = 0
  if (normalized > 0) {
    let offset = normalized
    for (const match of full.matchAll(/\s+/gu)) {
      if (match.index >= offset) break
      offset += match[0].length - 1
    }
    start = Math.max(0, offset - 300)
  }
  return [{ number: page, text: full.slice(start, start + 3200).toWellFormed() }]
}

export function localSections(paper, layout) {
  const sections = []
  for (const { number, blocks } of narrative(sourcePages(paper, layout))) {
    let title = '', body = ''
    const hasHeadings = blocks.some(b => b.kind === 'heading')
    function flush() {
      if (body && (title || !hasHeadings)) sections.push({ title: title || '第 ' + number + ' 页摘录', page: number, body })
      body = ''
    }
    for (const block of blocks) {
      if (block.kind === 'heading') { flush(); title = block.text; continue }
      if (block.kind === 'title' && blocks.length > 1) continue
      if (body || !['body', 'caption', 'title'].includes(block.kind)) continue
      const text = clean(block.text)
      const first = passages(text, 480).next().value
      body = first && first.length < text.length && !/[。！？!?.]$/.test(first) ? first + '…' : first
    }
    flush()
    if (sections.at(-1)?.page !== number) {
      const first = blocks.find(b => b.kind !== 'heading') || blocks[0]
      sections.push({ title: title || '第 ' + number + ' 页摘录', page: number, body: first.text.slice(0, 480).toWellFormed() })
    }
  }
  return spaced(sections, 5)
}
