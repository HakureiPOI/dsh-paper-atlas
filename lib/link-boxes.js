import { extractLayoutText } from './pdf.js'

const compact = text => text.replace(/\s+/gu, '')

function wordsOf(tsv) {
  let width, height
  const words = []
  for (const line of tsv.split('\n', 40000)) {
    const fields = line.split('\t', 12)
    if (fields.length !== 12) continue
    const [x, y, w, h] = fields.slice(6, 10).map(Number)
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue
    if (fields[0] === '1') { width = w; height = h; continue }
    if (fields[0] !== '5' || !width || !height || !fields[11].trim()) continue
    const left = Math.max(0, x / width), right = Math.min(1, (x + w) / width)
    const top = Math.max(0, y / height), bottom = Math.min(1, (y + h) / height)
    if (right <= left || bottom <= top) continue
    words.push({ text: compact(fields[11]), left, right, top, bottom,
      cx: (left + right) / 2, cy: (top + bottom) / 2, h: bottom - top })
    if (words.length > 16000) return []
  }
  return words.sort((a, b) => a.cy - b.cy)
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

export async function linkBoxes(bytes, page, links, signal) {
  signal?.throwIfAborted()
  const wanted = []
  for (const [i, row] of page.rows.entries()) {
    const source = row.source || (/\p{Script=Han}/u.test(row.text) ? 'zh' : 'en')
    const refs = links?.[page.number + '-' + i]?.[source]
    if (refs?.length && row.boxes?.length && !row.crop) wanted.push({ i, row, refs })
  }
  if (!wanted.length) return []
  try {
    const words = wordsOf(await extractLayoutText(bytes, page.number, page.number, signal))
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
