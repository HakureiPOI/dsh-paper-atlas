import { mathHtml } from '../math.js'
import { catalogue } from '../references.js'

const compact = s => (s || '').normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
const caption = /^(?:Table|Algorithm|表|算法)\s*(\d+(?:\.\d+)*)\s*[.:：]?\s*/i
const section = /^(?:\d+(?:\.\d+)*|[IVX]+)[.、]?\s+/i
const equation = /(?:^|\s)[(（]([A-Z]?\d{1,4}(?:\.\d+)*[a-z]?)[)）]\s*$/im
const symbols = text => text.normalize('NFKC').replace(/−/g, '-').replace(/[\s\u2061-\u2064]/g, '')
const sorted = s => [...s].sort().join('')

// A unique number alone is insufficient. Match actual math symbols including
// operators and case. Fraction bars often divide the Poppler text into several
// lines in a different order. Accept those only with the same explicit tag
// and complete symbol multiset, and keep the PDF visible for comparison.
function keys(item, value) {
  if (item.kind === 'equation') {
    const text = symbols(value)
    if (text.length < 3 || text.length > 4096) return []
    const keys = ['eq:' + text]
    if (item.num && text.length >= 14 && item.stacked) keys.push('stack:' + item.num + ':' + sorted(text))
    return keys
  }
  const title = compact(value.replace(item.kind === 'heading' ? section : caption, ''))
  return title.length >= (item.kind === 'heading' ? 2 : 5) ? [item.kind + ':' + title] : []
}

function unique(map, key, item) {
  map.set(key, map.has(key) ? null : item)
}

const numbers = text => text.normalize('NFKC').replace(/−/g, '-').match(/-?\d+(?:\.\d+)?/g) || []
const words = text => new Set(text.toLowerCase().match(/\p{L}{3,}/gu))

export function anchors(doc, rawPages = []) {
  const pages = doc.layout.pages
  const { targets } = catalogue(pages)
  const values = new Map(rawPages.map(page => [page.number, new Set(numbers(page.text))]))
  const index = new Map()
  let technical = 0
  for (const page of pages) for (const [i, row] of page.rows.entries()) {
    const { kind, text } = row
    const id = page.number + '-' + i
    const target = targets[id]
    let item, value
    if ((kind === 'heading' || kind === 'body') && text.length <= 240) {
      item = { kind: 'heading' }
      value = text
    } else if (kind === 'equation' || kind === 'formal') {
      item = { kind: 'equation', num: equation.exec(text)?.[1], stacked: text.includes('\n') }
      value = text.replace(equation, '')
    } else if (kind === 'algorithm' || (kind === 'figure' && target?.kind === 'table' && target.caption)) {
      value = kind === 'figure' ? page.rows[Number(target.caption.split('-')[1])].text : text.split('\n')[0]
      item = { kind: target?.kind, num: caption.exec(value)?.[1] }
      if (!item.num) continue
      if (kind === 'figure') item.values = values.get(page.number)
      else item.words = words(text.slice(value.length))
    } else continue
    if (item.kind !== 'heading') technical++
    for (const key of keys(item, value)) unique(index, key, { id, ...item })
  }
  return { title: compact(doc.paper.title), index, technical }
}

function tableText(cells) {
  if (!cells || cells.length < 2 || cells.length > 120 || cells[0].length < 2 || cells[0].length > 32 ||
      cells.some(row => row.length !== cells[0].length || row.some(cell => cell.length > 500))) return
  return cells.map(row => row.join('\t')).join('\n')
}

export function align(source, pdf, format) {
  if (pdf.title.length < 5 || compact(source.title) !== pdf.title) return
  const candidates = new Map()
  let equations = 0
  for (const block of source.blocks.slice(0, 2500)) {
    const { kind, label, cells, level } = block
    const text = kind === 'table' ? tableText(cells) : block.text
    if (!text || text.length > 20000 || /[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/.test(text.replace(/\r/g, ''))) continue
    const item = { kind, format }
    let value = label || text
    if (kind === 'heading') item.level = level
    else if (kind === 'equation') {
      if (++equations > 160) continue
      const xml = mathHtml(text, true)
      if (!xml) continue
      value = xml.replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&')
      Object.assign(item, { text, num: block.num, stacked: xml.includes('<mfrac') })
    } else {
      item.num = caption.exec(label)?.[1]
      item.text = text
      if (kind === 'table') item.cells = cells
    }
    for (const key of keys(item, value)) unique(candidates, key, item)
  }
  const matches = new Map()
  let budget = 240000
  for (const [key, item] of candidates) {
    const target = pdf.index.get(key)
    if (!item || !target || matches.has(target.id)) continue
    if (item.num && item.num !== target.num) continue
    // A matching caption can survive a revision to the data or procedure.
    // Reject new numeric values missing from the physical page and procedures
    // with no vocabulary in common beyond their title.
    if (target.values && numbers(item.text).some(n => !target.values.has(n))) continue
    if (target.words) {
      const shared = words(item.text).intersection(target.words)
      if (shared.size < 2) continue
    }
    const block = { ...item, num: target.num, stacked: key.startsWith('stack:') }
    budget -= JSON.stringify(block).length
    if (budget < 0) break
    matches.set(target.id, block)
  }
  return matches
}
