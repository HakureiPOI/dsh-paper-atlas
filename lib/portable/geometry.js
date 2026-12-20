// Ask PDFium for the page-to-screen transform. This accounts for non-zero
// CropBox origins and rotation. Reuse the affine transform for every glyph.
export function pageGeometry(page) {
  const { originalWidth: width, originalHeight: height } = page.getOriginalSize()
  if (![width, height].every(n => Number.isFinite(n) && n >= 1 && n <= 100000)) throw Error('size')
  const { module: m, pageIdx } = page
  const ptr = m.wasmExports.malloc(8)
  if (!ptr) throw Error('size')
  function point(x, y) {
    const w = Math.round(width * 64), h = Math.round(height * 64)
    if (!m._FPDF_PageToDevice(pageIdx, 0, 0, w, h, 0, x, y, ptr, ptr + 4)) throw Error('size')
    const out = new DataView(m.HEAPU8.buffer, ptr, 8)
    return [out.getInt32(0, true) * width / w, out.getInt32(4, true) * height / h]
  }
  try {
    const [x, y] = point(0, 0)
    const [xx, xy] = point(1024, 0)
    const [yx, yy] = point(0, 1024)
    const a = (xx - x) / 1024, b = (xy - y) / 1024, c = (yx - x) / 1024, d = (yy - y) / 1024
    return { width, height, box(left, bottom, right, top) {
      const x1 = x + a * left + c * bottom, y1 = y + b * left + d * bottom
      const x2 = x + a * right + c * top, y2 = y + b * right + d * top
      return { x: Math.min(x1, x2), y: Math.min(y1, y2), right: Math.max(x1, x2), bottom: Math.max(y1, y2) }
    } }
  } finally {
    m.wasmExports.free(ptr)
  }
}
