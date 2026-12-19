import { extractLinkText } from './pdf.js'

// The XML is an optional hint. Only accept Poppler's own local page
// destinations for the '-' output name. Never open a URL or parse a DTD.
const anchor = /<a href="-\.html#([1-9]\d{0,2})">((?:[^<]|<\/?[bi]>){1,320})<\/a>/g
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'" }
function plain(s) {
  return s.replace(/<[^>]*>/g, '')
    .replace(/&(amp|quot|apos|lt|gt|#39);/g, (_, key) => entities[key]).replace(/\s+/g, ' ')
}

function sourceOffset(text, label, line, before) {
  const start = text.indexOf(label)
  if (start < 0) return
  if (text.indexOf(label, start + 1) < 0) return start
  // A small link ("1") often occurs several times in a paragraph. Only
  // keep it if the surrounding words pin down one occurrence.
  const at = before.length
  const left = Math.max(0, at - 24)
  const context = line.slice(left, at + label.length + 24)
  const hit = text.indexOf(context)
  if (hit >= 0 && text.indexOf(context, hit + 1) < 0 && text.startsWith(label, hit + at - left)) return hit + at - left
}

function links(xml, pages) {
  const result = []
  const byPage = new Map(pages.map(p => [p.number, p]))
  let page, width, height, previous, remaining = 12000
  for (const [line] of xml.matchAll(/[^\r\n]+/g)) {
    if (line.startsWith('<page ')) {
      const rect = /^<page number="(\d+)" [^>]*height="(\d+)" width="(\d+)">/.exec(line)
      previous = null
      page = rect && byPage.get(+rect[1])
      if (page) { height = +rect[2]; width = +rect[3] }
      continue
    }
    if (line === '</page>') page = null
    if (!page || !height || !width || line.length > 16384) continue
    const rect = /^<text top="(-?\d+)" left="(-?\d+)" width="(\d+)" height="(\d+)" [^>]+>(.*)<\/text>$/.exec(line)
    if (!rect || +rect[3] <= 0 || +rect[4] <= 0) continue
    // Poppler gives one box for a visual line, not one per link. Match
    // both the line position and the link text against the actual layout.
    const y = (+rect[1] + rect[4] / 2) / height
    const x = rect[2] / width, right = x + rect[3] / width
    // Adjacent type runs (e.g. the bracket and a linked number) may
    // occupy separate text nodes. Keep a short prefix for disambiguation.
    const raw = rect[5]
    const prefix = previous && Math.abs(previous.y - y) * height < 2 &&
      Math.abs(previous.right - x) * width < 3 ? previous.tail : ''
    const content = prefix + plain(raw)
    previous = { right, y, tail: content.slice(-24) }
    if (!raw.includes('<a href="-.html#')) continue
    const candidates = []
    for (const [i, row] of page.rows.entries()) {
      if (!row.text || row.crop || !row.boxes?.some(b => b.x < right && b.x + b.w > x &&
          b.y - b.h * .4 <= y && y <= b.y + b.h * 1.4)) continue
      candidates.push({ row, from: page.number + '-' + i })
    }
    for (const match of raw.matchAll(anchor)) {
      if (!remaining-- || result.length >= 4096) return result
      const target = +match[1]
      const label = plain(match[2]).trim()
      if (!byPage.has(target) || !/[\p{L}\p{N}]/u.test(label)) continue
      const before = prefix + plain(raw.slice(0, match.index) + match[2].match(/^\s*/)[0])
      let source
      for (const { row, from } of candidates) {
        const start = sourceOffset(row.text, label, content, before)
        if (start == null) continue
        if (source) { source = null; break }
        source = { from, start, end: start + label.length, label, page: target }
      }
      if (source) result.push(source)
    }
  }
  return result
}

export async function pdfLinks(bytes, pages, signal) {
  signal?.throwIfAborted()
  if (!bytes || !pages?.length) return []
  try {
    const xml = await extractLinkText(bytes, signal)
    signal?.throwIfAborted()
    return links(xml, pages)
  } catch {
    signal?.throwIfAborted()
    return []
  }
}
