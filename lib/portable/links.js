import { pageGeometry } from './geometry.js'
import { glyphs } from './text.js'

const xml = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const rounded = n => Math.max(1, Math.round(n))
const MAX_LINKS = 512

// Resolve only direct destinations and GoTo in the open document. Never
// inspect or execute a URI, remote-file, launch or JavaScript action.
function destinations(page, geometry) {
  const { module: m, pageIdx, documentIdx } = page
  const count = m._FPDF_GetPageCount(documentIdx)
  const ptr = m.wasmExports.malloc(24) // enumeration cursor, link handle, FS_RECTF
  if (!ptr) throw Error('size')
  const links = []
  try {
    m.HEAPU32[ptr / 4] = 0
    for (let i = 0; i < MAX_LINKS && m._FPDFLink_Enumerate(pageIdx, ptr, ptr + 4); i++) {
      const link = m.HEAPU32[ptr / 4 + 1]
      const action = m._FPDFLink_GetAction(link)
      if (action && m._FPDFAction_GetType(action) !== 1) continue // PDFACTION_GOTO
      const dest = action ? m._FPDFAction_GetDest(documentIdx, action) : m._FPDFLink_GetDest(documentIdx, link)
      if (!dest) continue
      const target = m._FPDFDest_GetDestPageIndex(documentIdx, dest)
      if (target < 0 || target >= count || !m._FPDFLink_GetAnnotRect(link, ptr + 8)) continue
      const [left, top, right, bottom] = new Float32Array(m.HEAPU8.buffer, ptr + 8, 4)
      if (![left, top, right, bottom].every(Number.isFinite)) continue
      links.push({ ...geometry.box(left, bottom, right, top), target: target + 1 })
    }
    return links
  } finally {
    m.wasmExports.free(ptr)
  }
}

// Use real printed glyphs, never the annotation's /Contents. Include the
// adjacent text on this line to tell e.g. "Figure 1" and "[1]" apart.
function textRun(chars, start, end, target) {
  const run = chars.slice(start, end)
  const text = run.map(c => c.text).join('')
  if (!/[\p{L}\p{N}]/u.test(text)) return
  const label = xml(text)
  if (label.length > 320) return
  const before = chars.slice(Math.max(0, start - 24), start).map(c => c.text).join('').split('\n').at(-1)
  const after = chars.slice(end, end + 24).map(c => c.text).join('').split('\n')[0]
  const visible = run.filter(c => c.x !== undefined)
  const x = Math.min(...visible.map(c => c.x)), y = Math.min(...visible.map(c => c.y))
  const w = Math.max(...visible.map(c => c.right)) - x, h = Math.max(...visible.map(c => c.bottom)) - y
  return '<text top="' + Math.round(y) + '" left="' + Math.round(x) + '" width="' + rounded(w) +
    '" height="' + rounded(h) + '" font="0">' + xml(before) + '<a href="-.html#' + target + '">' +
    label + '</a>' + xml(after) + '</text>\n'
}

export function pageLinks(page) {
  const geometry = pageGeometry(page)
  const links = destinations(page, geometry)
  if (!links.length) return ''
  const chars = glyphs(page, geometry)
  const lines = []
  // Bound both the glyph scans and the output even for overlapping links
  // or annotations covering many disjoint lines on the same page.
  let budget = 4_000_000
  scan: for (const link of links) {
    if ((budget -= chars.length) < 0) break
    let start, end
    for (let i = 0; i <= chars.length; i++) {
      const c = chars[i]
      if (c?.text === ' ') continue
      if (c && c.x !== undefined) {
        const x = (c.x + c.right) / 2, y = (c.y + c.bottom) / 2
        if (x >= link.x && x <= link.right && y >= link.y && y <= link.bottom) {
          start ??= i
          end = i + 1
          continue
        }
      }
      if (start !== undefined) {
        if (end - start <= 320) {
          const line = textRun(chars, start, end, link.target)
          if (line) lines.push(line)
        }
        start = undefined
        if (lines.length >= MAX_LINKS) break scan
      }
    }
  }
  if (!lines.length) return ''
  return '<page number="' + (page.number + 1) + '" height="' + rounded(geometry.height) +
    '" width="' + rounded(geometry.width) + '">\n' + lines.join('') + '</page>\n'
}
