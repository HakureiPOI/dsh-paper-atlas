import { pageGeometry } from './geometry.js'

function printable(code) {
  // A discretionary hyphen can be U+0002 in the glyph API or U+FFFE in text.
  if (code === 2 || code === 0xfffe || code === 0xad) return '-'
  if (!code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return ''
  return String.fromCodePoint(code).replace(/[ﬀ-ﬆ]/gu, s => s.normalize('NFKC'))
}

export function glyphs(page, geometry = pageGeometry(page)) {
  const { module: m } = page
  const text = page.loadTextPage()
  const count = m._FPDFText_CountChars(text)
  if (count > 80000) throw Error('size')
  const ptr = m.wasmExports.malloc(16)
  if (!ptr) throw Error('size')
  try {
    const result = []
    const sideways = m._FPDFPage_GetRotation(page.pageIdx) % 2
    let view
    for (let i = 0; i < count; i++) {
      const char = printable(m._FPDFText_GetUnicode(text, i))
      if (char === '\n' || char === '\r') {
        if (result.at(-1)?.text !== '\n') result.push({ text: '\n' })
      } else if (/\s/u.test(char)) {
        if (result.at(-1)?.text !== ' ') result.push({ text: ' ' })
      } else if (char && !/[\x00-\x1f\x7f]/.test(char)) {
        // Loose boxes include the font's ascent and descent. Using ink bounds
        // here would split one word at capitals and descenders.
        if (!m._FPDFText_GetLooseCharBox(text, i, ptr)) continue
        if (view?.buffer !== m.HEAPU8.buffer) view = new DataView(m.HEAPU8.buffer, ptr, 16)
        const rect = geometry.box(view.getFloat32(0, true), view.getFloat32(12, true),
          view.getFloat32(8, true), view.getFloat32(4, true))
        if (rect.right > rect.x && rect.bottom > rect.y && rect.x < geometry.width &&
            rect.y < geometry.height && rect.right > 0 && rect.bottom > 0) {
          const font = m._FPDFText_GetFontSize(text, i)
          // Some embedded fonts have no ascender/descender metrics. Their
          // loose boxes collapse to ink, splitting a heading or caption at
          // every lowercase letter. Recover the line box from the baseline.
          const h = rect.bottom - rect.y
          if (!sideways && h < .88 * font && h > .22 * font && m._FPDFText_GetCharOrigin(text, i, ptr, ptr + 8)) {
            const base = view.getFloat64(8, true)
            const line = geometry.box(0, base - font * .20, 0, base + font * .73)
            rect.y = Math.min(rect.y, line.y)
            rect.bottom = Math.max(rect.bottom, line.bottom)
          }
          result.push({ text: char, font, ...rect })
        }
      }
    }
    return result
  } finally {
    m.wasmExports.free(ptr)
  }
}

// Emit the page / flow / line / word records consumed by the existing
// layout, word selection and annotation code. Never merge across a gutter.
export function pageTsv(page) {
  const geometry = pageGeometry(page)
  const number = page.number + 1
  const { width, height } = geometry
  const rotation = page.module._FPDFPage_GetRotation(page.pageIdx)
  const rows = [], out = []
  let flow = 0, line = 0, index = 0, word, previous, row = []
  const emit = (level, x, y, w, h, text) => out.push(
    [level, number, 0, flow, line, index, x.toFixed(3), y.toFixed(3), w.toFixed(3), h.toFixed(3), 100, text].join('\t'))
  emit(1, 0, 0, width, height, '###PAGE###')
  function finishWord() {
    if (word) row.push(word)
    word = undefined
  }
  function finishLine() {
    finishWord()
    if (!row.length) return
    const x = Math.min(...row.map(w => w.x)), y = Math.min(...row.map(w => w.y))
    const w = Math.max(...row.map(w => w.right)) - x, h = Math.max(...row.map(w => w.bottom)) - y
    rows.push({ x, y, w, h, words: row })
    row = []
  }
  function emitLine({ x, y, w, h, words }) {
    const dy = y - previous?.y
    // Two stacked section numbers can be as close as ordinary prose.
    const numbered = /^\d+(?:\.\d+)*\.?$/.test(words[0].text) && /^\p{L}/u.test(words[1]?.text ?? '')
    if (!previous || dy < .5 * h || dy > h * (numbered ? 1.45 : 1.65) || Math.abs(x - previous.x) > h * 2.2 ||
        previous.h < h * .86 || previous.h > h * 1.16) {
      flow++
      emit(3, x, y, w, h, '###FLOW###')
    }
    previous = { x, y, h }
    line++
    emit(4, x, y, w, h, '###LINE###')
    index = 0
    for (const item of words) {
      const box = turn(item, rotation, width, height)
      emit(5, box.x, box.y, box.right - box.x, box.bottom - box.y, item.text)
      index++
    }
  }
  for (const item of glyphs(page, geometry)) {
    if (item.text === '\n') { finishLine(); continue }
    if (item.text === ' ') { finishWord(); continue }
    // Group in the unrotated text plane and project each word back to
    // the raster. Otherwise one vertical line becomes a stack of letters.
    if (rotation) Object.assign(item, turn(item, 4 - rotation,
      rotation === 2 ? width : height, rotation === 2 ? height : width))
    const last = word || row.at(-1)
    if (last) {
      const gap = item.x - last.right
      // Embedded fonts can report ink-only boxes for e.g. a period or
      // small caps. Use the font size for spacing within the same run.
      const h = Math.max(item.bottom - item.y, last.bottom - last.y)
      const em = Math.min(h * 2, Math.max(h, item.font, last.font))
      if (gap > em * 1.6 || item.x < last.x - em || item.y >= last.bottom || item.bottom <= last.y) finishLine()
      else if (gap > em * .16 || Math.abs(item.font - last.font) > em * .22) finishWord()
    }
    if (!word) word = item
    else {
      word.text += item.text
      word.x = Math.min(word.x, item.x)
      word.right = Math.max(word.right, item.right)
      word.y = Math.min(word.y, item.y)
      word.bottom = Math.max(word.bottom, item.bottom)
    }
  }
  finishLine()
  if (rotation) rows.sort((a, b) => a.y - b.y || a.x - b.x)
  for (const entry of rows) emitLine(entry)
  return out.join('\n') + '\n'
}

// Clockwise quarter turns. Dimensions describe the destination.
function turn({ x, y, right, bottom }, rotation, width, height) {
  switch (rotation) {
    case 1: return { x: width - bottom, y: x, right: width - y, bottom: right }
    case 2: return { x: width - right, y: height - bottom, right: width - x, bottom: height - y }
    case 3: return { x: y, y: height - right, right: bottom, bottom: height - x }
    default: return { x, y, right, bottom }
  }
}
