import { crc32, deflateSync } from 'node:zlib'

// Non-interlaced, 8-bit RGB PNG. A cropped export only encodes its own
// rectangle, even when the source is a full-page bitmap.
function chunk(name, bytes) {
  const out = Buffer.alloc(12 + bytes.length)
  out.writeUInt32BE(bytes.length)
  out.write(name, 4, 'ascii')
  out.set(bytes, 8)
  out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4)
  return out
}

function png(width, height, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const pixels = Buffer.alloc(height * (width * 3 + 1))
  for (let y = 0, i = 0, j = 0; y < height; y++) {
    j++ // PNG row filter 0
    for (let x = 0; x < width; x++, i += 4) {
      pixels[j++] = rgba[i]
      pixels[j++] = rgba[i + 1]
      pixels[j++] = rgba[i + 2]
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 3 })), chunk('IEND', Buffer.alloc(0))])
}

export function render(page, { edge, crop, hideAnnotations, op }) {
  const { module: m, pageIdx } = page
  const { originalWidth: w, originalHeight: h } = page.getOriginalSize()
  if (![w, h].every(n => n >= 1 && n <= 100000)) throw Error('size')
  const scale = edge / Math.max(w, h)
  const fullWidth = Math.ceil(w * scale), fullHeight = Math.ceil(h * scale)
  const left = Math.floor((crop?.x || 0) * fullWidth), top = Math.floor((crop?.y || 0) * fullHeight)
  const width = Math.min(fullWidth - left, Math.ceil((crop?.w || 1) * fullWidth))
  const height = Math.min(fullHeight - top, Math.ceil((crop?.h || 1) * fullHeight))
  if (width < 1 || height < 1 || width > edge + 1 || height > edge + 1) throw Error('size')
  const gray = op === 'preview'
  const stride = gray ? (width + 3) & ~3 : width * 4
  const ptr = m.wasmExports.malloc(stride * height)
  if (!ptr) throw Error('size')
  let bitmap
  try {
    bitmap = m._FPDFBitmap_CreateEx(width, height, gray ? 1 : 4, ptr, stride)
    if (!bitmap) throw Error('size')
    m._FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff)
    // GRAYSCALE or REVERSE_BYTE_ORDER (RGBA), optionally ANNOT.
    const flags = (gray ? 8 : 0x10) | (hideAnnotations ? 0 : 1)
    m._FPDF_RenderPageBitmap(bitmap, pageIdx, -left, -top, fullWidth, fullHeight, 0, flags)
    const data = m.HEAPU8.subarray(ptr, ptr + stride * height)
    if (!gray) return png(width, height, data)
    const pixels = Buffer.alloc(width * height)
    for (let y = 0; y < height; y++) pixels.set(data.subarray(y * stride, y * stride + width), y * width)
    return Buffer.concat([Buffer.from('P5\n' + width + ' ' + height + '\n255\n'), pixels])
  } finally {
    if (bitmap) m._FPDFBitmap_Destroy(bitmap)
    m.wasmExports.free(ptr)
  }
}
