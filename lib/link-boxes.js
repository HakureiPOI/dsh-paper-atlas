import { extractLayoutText } from './pdf.js'

const compact = text => text.replace(/\s+/gu, '')

// Keep Poppler's reading order for word ranges. Only reference matching
// needs the secondary top-to-bottom ordering. Match the CropBox raster
// orientation even when Poppler reports an unrotated page size.
export function wordsOf(tsv, raster) {
  let width, height, lineNo = 0
  const words = []
  for (const line of tsv.split('\n', 40000)) {
    const fields = line.split('\t', 12)
    if (fields.length !== 12) continue
    if (fields[0] === '4') { lineNo++; continue }
    const [x, y, w, h] = fields.slice(6, 10).map(Number)
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue
    if (fields[0] === '1') {
      const swap = raster && (raster.width > raster.height) !== (w > h)
      width = swap ? h : w
      height = swap ? w : h
      continue
    }
    if (fields[0] !== '5' || !width || !height || !fields[11].trim()) continue
    const left = Math.max(0, x / width), right = Math.min(1, (x + w) / width)
    const top = Math.max(0, y / height), bottom = Math.min(1, (y + h) / height)
    if (right <= left || bottom <= top) continue
    const text = fields[11].replace(/[\x00-\x1f\x7f]/g, '').trim()
    if (!text) continue
    const prev = words.at(-1)
    const gap = prev && left - (prev.x + prev.w)
    const joined = prev && (lineNo === prev.line && gap >= -.2 * h / width && gap < .12 * h / width ||
      /[\p{Script=Han}，。！？、；：（《“]$/u.test(prev.text) && /^[\p{Script=Han}，。！？、；：）》”]/u.test(text))
    words.push({ text, line: lineNo, x: left, y: top, w: right - left, h: bottom - top, ...(joined && { joined }) })
    if (words.length > 16000) return []
  }
  return words
}

export async function pdfWords(bytes, page, signal, raster) {
  try { return wordsOf(await extractLayoutText(bytes, page, page, signal), raster) }
  catch { signal?.throwIfAborted(); return [] }
}

// Reconstruct only referenced paragraphs. Row boxes already encode the
// reading order of the columns. A caption box may cover several baselines.
function runsOf(row, words) {
  const lines = []
  for (const b of row.boxes) {
    let line
    for (const word of words) {
      if (word.cy > b.y + b.h) break
      if (word.cy < b.y || word.cx < b.x || word.cx > b.x + b.w) continue
      if (!line || word.cy - line[0].cy > Math.max(word.h, line[0].h) * .5) {
        line = []
        lines.push(line)
      }
      line.push(word)
    }
  }
  const runs = []
  let text = ''
  for (const line of lines) line.sort((a, b) => a.left - b.left)
  for (const [line, words] of lines.entries()) {
    for (const word of words) {
      // Poppler may break “Figure” into “Fig-” and “ure” over two lines.
      const wrapped = word === words.at(-1) && /\p{L}[-\u00ad]$/u.test(word.text) &&
        /^\p{L}/u.test(lines[line + 1]?.[0].text || '')
      const start = text.length
      text += wrapped ? word.text.slice(0, -1) : word.text
      runs.push({ word, line, start, end: text.length })
    }
  }
  return { runs, text }
}

// Inline math and dehyphenation can change offsets between Poppler text
// and the rendered row. Require a unique local match in both strings.
function offset(original, actual, start, length) {
  if (original === actual) return start
  for (const size of [24, 10, 4, 0]) {
    const left = Math.max(0, start - size)
    const part = original.slice(left, start + length + size)
    const found = actual.indexOf(part)
    if (found >= 0 && actual.lastIndexOf(part) === found &&
        original.indexOf(part) === left && original.lastIndexOf(part) === left) return found + start - left
  }
}

// Clip attached punctuation rather than turning the entire sentence into
// an interactive target. A wrapped reference gets one rectangle per line.
function rectangles(runs, start, end) {
  const bounds = new Map()
  for (const r of runs) {
    if (r.end <= start) continue
    if (r.start >= end) break
    const { left, right, top, bottom } = r.word
    const unit = (right - left) / (r.end - r.start)
    const x = left + Math.max(0, start - r.start) * unit
    const edge = right - Math.max(0, r.end - end) * unit
    const prev = bounds.get(r.line)
    if (prev) {
      prev.right = Math.max(prev.right, edge)
      prev.y = Math.min(prev.y, top)
      prev.bottom = Math.max(prev.bottom, bottom)
    } else bounds.set(r.line, { x, right: edge, y: top, bottom })
  }
  return Array.from(bounds.values(), ({ x, right, y, bottom }) => ({ x, y, w: right - x, h: bottom - y }))
}

export async function linkBoxes(bytes, page, links, signal, extracted) {
  signal?.throwIfAborted()
  const wanted = []
  for (const [i, row] of page.rows.entries()) {
    const source = row.source || (/\p{Script=Han}/u.test(row.text) ? 'zh' : 'en')
    const refs = links?.[page.number + '-' + i]?.[source]
    if (refs?.length && row.boxes?.length && !row.crop) wanted.push({ i, row, refs })
  }
  if (!wanted.length) return []
  try {
    const raw = extracted ?? await pdfWords(bytes, page.number, signal)
    const words = raw.map(({ x, y, w, h, text }) => ({
      text: compact(text), left: x, right: x + w, top: y, bottom: y + h, h, cx: x + w / 2, cy: y + h / 2,
    })).sort((a, b) => a.cy - b.cy)
    const result = []
    for (const { i, row, refs } of wanted) {
      const { runs, text } = runsOf(row, words)
      const original = compact(row.text)
      for (const { start, end } of refs) {
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > row.text.length) continue
        const length = compact(row.text.slice(start, end)).length
        const at = offset(original, text, compact(row.text.slice(0, start)).length, length)
        if (!length || at == null) continue
        const boxes = rectangles(runs, at, at + length)
        if (boxes.length) result.push({ i, start, end, boxes })
      }
    }
    return result
  } catch {
    signal?.throwIfAborted()
    return []
  }
}
