import { pdfLayout } from './layout.js'
import { paragraphs, sourceLanguage } from './translation.js'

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
  for (const raw of page.text.split('\n')) {
    const line = raw.trim()
    const md = /^(#{1,5})\s+(.+)$/.exec(line)
    const text = md?.[2] || line
    const numbered = /^((?:\d+\.)*\d+)[.、]?\s+[^\d]/u.exec(text)
    const heading = /^(?:abstract|introduction|methods?|methodology|background|results?|related work|experiments?|calculation|discussion|conclusions?|limitations?|references|摘要|引言|方法|计算|结果|实验结果|讨论|结论|参考文献|局限性|第[一二三四五六七八九十\d]+[章节].*)$/iu.test(text)
    const caption = /^(?:fig(?:ure)?\.?|table|图|表)\s*\d+[.:：\s]/iu.test(text)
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
    const aligned = page.rows.map(({ text, source }) => {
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
  if (doc.layout?.schema === 1 && (!bytes || doc.layout.geometry)) return
  let geometry
  if (paper.pdf && bytes) {
    try {
      const result = await pdfLayout(bytes, paper.pageCount, signal)
      if (result?.length && result.some(p => p.rows.length)) geometry = result
    } catch { signal?.throwIfAborted() }
  }
  signal?.throwIfAborted()
  const pages = (paper.pdf ? Array.from({ length: paper.pageCount }, (_, i) => i + 1) : paper.pages.map(p => p.number))
    .map(number => {
      const page = geometry?.find(p => p.number === number)
      const raw = paper.pages.find(p => p.number === number)
      const rows = page ? page.rows : raw ? plainRows(raw, paper.title) : []
      for (const row of rows) row.source = sourceLanguage(row.text)
      return { number, aspect: page?.aspect || .7727, rows }
    })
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
  const text = pages.flatMap(p => p.rows.filter(r => !['meta','figure'].includes(r.kind)).map(r => r.text)).join('\n')
  alignPrevious(doc, pages)
  doc.layout = { schema: 1, geometry: !!geometry, language: sourceLanguage(text), characters: text.length, pages }
}
