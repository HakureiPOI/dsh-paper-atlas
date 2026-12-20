import { isCaption, pdfLayout } from './layout.js'
import { paragraphs, sourceLanguage } from './translation.js'

export const LAYOUT_SCHEMA = 2
export const literal = row => row.crop || ['meta', 'figure', 'algorithm', 'formal', 'code', 'equation'].includes(row.kind)

// Consume source blocks before paragraph normalization so blank lines,
// indentation and characters such as '#' and '1.' keep their meaning.
function sourceBlock(lines, i) {
  const start = lines[i].trim()
  const fence = /^(\x60{3,}|~{3,})\s*([^\s]*)/.exec(start)
  if (fence) {
    const closing = new RegExp('^' + fence[1][0] + '{' + fence[1].length + ',}$')
    const lang = fence[2].toLowerCase()
    const kind = /^(math|latex|tex)$/.test(lang) ? 'equation' :
      /^(algorithm|pseudo(?:code)?|算法|伪代码)$/.test(lang) ? 'algorithm' :
      /^(?:[ae]?bnf|grammar|formal|logic)$/.test(lang) ? 'formal' : 'code'
    let end = i + 1
    while (end < lines.length && !closing.test(lines[end].trim())) end++
    const text = lines.slice(i + 1, end).join('\n')
    return { kind, text, end, ...(kind === 'equation' && !/^(\$\$|\\\[)/.test(text.trim()) && { tex: true }) }
  }
  if (start.startsWith('$$') || start.startsWith('\\[')) {
    const close = start.startsWith('$$') ? '$$' : '\\]'
    for (let end = i; end < lines.length; end++) {
      const line = lines[end].trim()
      if ((end > i || start.length > 3) && line.endsWith(close)) {
        return { kind: 'equation', text: lines.slice(i, end + 1).join('\n').trim(), end }
      }
      if (line.includes(close, i === end ? 2 : 0) || end > i && !line) break
    }
  }
  const grammar = /^(?:<[^<>]+>|[\p{L}_][\p{L}\d_-]*)\s*(?:::?=|→|->)/u
  if (grammar.test(start) || /^[∀∃⊢⊨¬]/.test(start)) {
    let end = i
    while (end + 1 < lines.length && (grammar.test(lines[end + 1].trim()) || /^\s*\|/.test(lines[end + 1]))) end++
    return { kind: 'formal', text: lines.slice(i, end + 1).join('\n'), end }
  }
  if (/^(?:Algorithm\s+\d+|算法\s*\d+)(?:[:：.\s]|$)/i.test(start) &&
      /^\s*(?:(?:Input|Require|输入|输出)\s*[:：]|\d+\s*[:：])/i.test(lines[i + 1] || '')) {
    let end = i
    while (lines[end + 1]?.trim() && !/^\s*(?:#|\x60{3}|~~~|\$\$)/.test(lines[end + 1])) end++
    return { kind: 'algorithm', text: lines.slice(i, end + 1).join('\n'), end }
  }
}

// Structural fallback for pasted Markdown, legacy text and older Poppler installations.
function plainRows(page, title) {
  const rows = []
  let body = []
  function flush() {
    if (body.length) {
      for (const text of paragraphs(body.join('\n'))) rows.push({ kind: 'body', text })
      body = []
    }
  }
  const lines = page.text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const block = sourceBlock(lines, i)
    if (block) {
      flush()
      const { end, ...row } = block
      if (row.text.trim()) rows.push(row)
      i = end
      continue
    }
    const line = lines[i].trim()
    const md = /^(#{1,5})\s+(.+)$/.exec(line)
    const text = md?.[2] || line
    const numbered = /^((?:\d+\.)*\d+)[.、]?\s+[^\d]/u.exec(text)
    const heading = /^(?:abstract|introduction|methods?|methodology|background|results?|related work|experiments?|calculation|discussion|conclusions?|limitations?|references|摘要|引言|方法|计算|结果|实验结果|讨论|结论|参考文献|局限性|第[一二三四五六七八九十\d]+[章节].*)$/iu.test(text)
    const caption = isCaption(text)
    const first = page.number === 1 && !rows.length && !body.length && text === title && !heading && !numbered
    if (first || md || heading || caption || (numbered && text.length < 110 && !/[。！？!?]$/.test(text))) {
      flush()
      const kind = first ? 'title' : caption ? 'caption' : 'heading'
      const level = md ? Math.max(1, md[1].length - 1) : numbered?.[1].split('.').length || 1
      rows.push({ kind, text, ...(kind === 'heading' && { level: Math.min(3, level) }) })
    } else if (line || body.length) body.push(line)
  }
  flush()
  return rows
}

const key = text => text.normalize('NFKC').replace(/\s+/g, '')
function alignPrevious(doc, pages) {
  if (!doc.translations) return
  const matched = {}
  for (const page of pages) {
    const old = doc.translations[page.number]
    if (!old) continue
    const bySource = new Map(old.filter(pair => pair?.[pair.source]).map(pair => [key(pair[pair.source]), pair]))
    const aligned = page.rows.map(row => {
      if (literal(row)) return null
      const { text, source } = row
      const prior = bySource.get(key(text))
      return prior?.source === source ? { ...prior, [source]: text } : null
    })
    if (aligned.some(Boolean)) matched[page.number] = aligned
  }
  doc.translations = matched
  delete doc.translated
}

export async function prepareArticle(doc, bytes, signal) {
  const { paper } = doc
  if (doc.layout?.schema === LAYOUT_SCHEMA && (!bytes || doc.layout.geometry)) return
  let geometry
  if (paper.pdf && bytes) {
    try {
      const result = await pdfLayout(bytes, paper.pageCount, signal)
      if (result?.length && result.some(p => p.rows.length)) geometry = result
    } catch { signal?.throwIfAborted() }
  }
  signal?.throwIfAborted()
  // Keep the last working PDF anchors if the original file or Poppler is
  // temporarily unavailable. A later re-import can still upgrade the layout.
  if (!geometry && paper.pdf && doc.layout?.geometry) return
  const pages = (paper.pdf ? Array.from({ length: paper.pageCount }, (_, i) => i + 1) : paper.pages.map(p => p.number))
    .map(number => {
      const page = geometry?.find(p => p.number === number)
      const raw = paper.pages.find(p => p.number === number)
      const rows = page ? page.rows : raw ? plainRows(raw, paper.title) : []
      for (const row of rows) row.source = sourceLanguage(row.text)
      return { number, aspect: page?.aspect || .7727, rows }
    })
  alignPrevious(doc, pages)
  doc.layout = { schema: LAYOUT_SCHEMA, geometry: !!geometry, pages, ...articleMetadata(paper, pages, geometry) }
}

export function articleMetadata(paper, pages, geometry) {
  if (geometry) {
    // Use the same reading order for analysis, searching and quotations.
    let budget = 100000
    const clean = []
    for (const { number, rows } of pages) {
      const original = rows.filter(r => r.kind !== 'figure' && r.kind !== 'meta').map(r => r.text).join('\n\n')
      if (original.length > budget) paper.truncated = true
      const text = original.slice(0, budget).replace(/[\uD800-\uDBFF]$/, '')
      if (text) clean.push({ number, text })
      budget -= text.length
    }
    paper.pages = clean.length ? clean : [{ number: 1, text: '' }]
    const title = pages[0].rows.find(r => r.kind === 'title')?.text
    if (title && title.length > 6) paper.title = title.slice(0, 200)
  }
  const text = pages.flatMap(p => p.rows.filter(r => !literal(r)).map(r => r.text)).join('\n')
  return { language: sourceLanguage(text), characters: text.length }
}
