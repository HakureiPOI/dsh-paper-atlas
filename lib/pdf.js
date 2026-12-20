import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { portablePdf } from './portable/index.js'

export const MAX_PDF = 20 * 1024 * 1024
export const MAX_PAGES = 500
const EDGE = 1900
const PNG = Buffer.from('89504e470d0a1a0a', 'hex')

// The native tools use pipes in both directions. No document-controlled
// filename, URL or text appears in a command line.
function pdfTool(pdf, tool, args, signal, job) {
  signal?.throwIfAborted()
  if (!Buffer.isBuffer(pdf) || !pdf.subarray(0, 1024).includes('%PDF-')) {
    throw new Error('未识别到有效 PDF，请检查文件或粘贴正文。')
  }
  if (pdf.length > MAX_PDF) throw new Error('PDF 不能超过 20 MiB。')
  if (process.env.PAPER_ATLAS_PDF_ENGINE === 'builtin') return portablePdf(pdf, job, signal)
  const limited = process.platform === 'linux' && existsSync('/usr/bin/prlimit')
  const command = limited ? '/usr/bin/prlimit' : tool
  if (limited) args.unshift('--as=536870912', '--cpu=20', '--core=0', '--', tool)
  const binary = tool === 'pdftoppm'
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, {
      signal, timeout: 25_000, killSignal: 'SIGKILL', windowsHide: true,
      encoding: binary ? 'buffer' : 'utf8', maxBuffer: (binary ? 16 : 8) * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (signal?.aborted) return reject(signal.reason)
      if (!error) return resolve(stdout)
      if (error.killed || error.signal || error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
        return reject(new Error('PDF 解析超时或超出资源限制，请拆分文件或粘贴正文。'))
      }
      if (/password|encrypted/i.test(stderr)) {
        return reject(new Error('PDF 受密码保护，请上传可读取的版本或粘贴正文。'))
      }
      // prlimit uses 126/127 when the executable is missing or inaccessible.
      // Unsupported -tsv also occurs on older Poppler installations.
      if (['ENOENT', 'EACCES', 126, 127].includes(error.code) || (job.op === 'layout' && error.code === 99)) {
        return resolve(portablePdf(pdf, job, signal))
      }
      reject(new Error('无法解析 PDF，请检查文件是否完整，或粘贴正文。'))
    })
    // Poppler may close its input before consuming all bytes of a broken file.
    child.stdin?.on('error', error => {
      if (error.code !== 'EPIPE') reject(signal?.reason ?? new Error('无法读取 PDF 数据，请重新上传。'))
    })
    child.stdin?.end(pdf)
  })
}

export function extractPdf(pdf, signal) {
  return pdfTool(pdf, 'pdftotext', ['-enc', 'UTF-8', '-eol', 'unix', '-cropbox', '-l', String(MAX_PAGES + 1), '-', '-'],
    signal, { op: 'text', last: MAX_PAGES + 1 })
}

// The structure pass only needs word positions. Work in bounded ranges so
// neither the TSV nor the optional tiny grayscale previews grow with the book.
export function extractLayoutText(pdf, first, last, signal) {
  return pdfTool(pdf, 'pdftotext', ['-tsv', '-enc', 'UTF-8', '-cropbox', '-f', String(first), '-l', String(last), '-', '-'],
    signal, { op: 'layout', first, last })
}

// The second '-' names the output for Poppler's internal page anchors.
// No images, linked files or markup are written to the working directory.
export function extractLinkText(pdf, signal) {
  return pdfTool(pdf, 'pdftohtml', ['-q', '-xml', '-i', '-stdout', '-nomerge', '-enc', 'UTF-8',
    '-zoom', '1', '-l', String(MAX_PAGES), '-', '-'], signal, { op: 'links', last: MAX_PAGES })
}

// Up to 24 8-bit pages per call still fit the 16 MiB pipe limit. A smaller
// preview can miss a table's hairline rule just above the footnote.
export const PREVIEW_EDGE = 720
export function layoutPreviews(pdf, first, last, signal) {
  return pdfTool(pdf, 'pdftoppm', ['-gray', '-cropbox', '-scale-to', String(PREVIEW_EDGE), '-f', String(first), '-l', String(last), '-'],
    signal, { op: 'preview', first, last, edge: PREVIEW_EDGE })
}

// A right-hand caption can be merged with the lines of the main paragraph
// beside it. Only split at a caption preceded by a clear, continuous gutter.
export function separateCaption(words) {
  const i = words.findIndex((word, i) => i > 0 && word.line === words[i - 1].line &&
    word.x - words[i - 1].right > word.h * 0.8 && /^(?:fig(?:ure)?\.?|table|图|表)\d*[:.]?$/i.test(word.text))
  if (i < 0) return [words]
  const gutter = (words[i].x + words[i - 1].right) / 2
  if (words.some(w => w.x < gutter && w.right > gutter)) return [words]
  return [words.filter(w => w.x < gutter), words.filter(w => w.x >= gutter)]
}

export function paragraph(words) {
  const parts = []
  let previous
  for (const word of words) {
    if (previous) {
      const gap = word.x - previous.right
      // Small caps and superscripts can arrive as several touching words.
      const adjacent = gap >= -0.2 * word.h && gap < 0.12 * word.h
      if (word.line !== previous.line) {
        // Keep the hyphen of common compounds even at a line wrap.
        if (!/\b(?:low|high|self|cross|fine|well|non|zero|multi|state|of|the)-$/iu.test(previous.text)) parts.push('\n')
      } else if (!adjacent) parts.push(' ')
    }
    parts.push(word.text)
    previous = word
  }
  return parts.join('').replace(/(\p{L})[-\u00ad]\n(?=\p{L})/gu, '$1')
    .replace(/([\p{Script=Han}，。！？、；：（《“])\s+(?=[\p{Script=Han}，。！？、；：）》”])/gu, '$1')
    .replace(/\s+/gu, ' ').trim()
}

// Poppler TSV emits page, block, line and word rows in reading order. Match
// geometry to the same CropBox as the raster. For 90/270 degree pages the
// words are already rotated but Poppler can report the unrotated page size.
function layout(tsv, width, height) {
  let pageWidth, pageHeight, words
  const groups = []
  for (const row of tsv.split('\n', 40_000)) {
    const fields = row.split('\t', 12)
    if (fields.length !== 12) continue
    const [x, y, w, h] = fields.slice(6, 10).map(Number)
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue
    if (fields[0] === '1') {
      const swap = (w > h) !== (width > height)
      pageWidth = swap ? h : w
      pageHeight = swap ? w : h
    } else if (fields[0] === '3') {
      words = []
      groups.push(words)
    } else if (fields[0] === '5' && words) {
      const text = fields[11].replace(/[\x00-\x1f\x7f]/g, '').trim()
      if (text && x < pageWidth && y < pageHeight && x + w > 0 && y + h > 0) {
        words.push({ x, y, right: x + w, bottom: y + h, h, line: fields[4], text })
      }
    }
  }
  if (!pageWidth || !pageHeight) return []
  const result = []
  for (const group of groups.flatMap(separateCaption)) {
    if (!group.length) continue
    let x = pageWidth, y = pageHeight, right = 0, bottom = 0
    for (const word of group) {
      x = Math.min(x, word.x)
      y = Math.min(y, word.y)
      right = Math.max(right, word.right)
      bottom = Math.max(bottom, word.bottom)
    }
    x = Math.max(0, x / pageWidth)
    y = Math.max(0, y / pageHeight)
    const w = Math.min(1, right / pageWidth) - x
    const h = Math.min(1, bottom / pageHeight) - y
    if (w > 0 && h > 0) result.push({ x, y, w, h, text: paragraph(group) })
    if (result.length >= 512) break
  }
  return result
}

export async function renderPdfPage(bytes, number, signal, { hideAnnotations = false, includeBlocks = true, crop, aspect } = {}) {
  if (!Number.isSafeInteger(number) || number < 1 || number > MAX_PAGES) throw new Error('请提供有效的 PDF 页码。')
  const page = ['-cropbox', '-f', String(number), '-l', String(number)]
  const raster = [...page, '-png', '-singlefile', '-scale-to', String(EDGE)]
  // Standalone offline illustrations should not carry a hidden full page.
  if (crop) {
    const { x, y, w, h } = crop
    if (![x, y, w, h, aspect].every(Number.isFinite) || aspect <= 0 || x < 0 || y < 0 ||
      w <= 0 || h <= 0 || x + w > 1.001 || y + h > 1.001) throw new Error('图表范围无效。')
    const sx = EDGE * Math.min(1, aspect), sy = EDGE * Math.min(1, 1 / aspect)
    raster.push('-x', String(Math.floor(x * sx)), '-y', String(Math.floor(y * sy)),
      '-W', String(Math.ceil(w * sx)), '-H', String(Math.ceil(h * sy)))
  }
  if (hideAnnotations) raster.push('-hide-annotations')
  const png = await pdfTool(bytes, 'pdftoppm', [...raster, '-'], signal,
    { op: 'render', first: number, last: number, edge: EDGE, crop, hideAnnotations })
  if (png.length < 33 || !png.subarray(0, PNG.length).equals(PNG) || png.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('无法生成 PDF 页面。')
  }
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if (!width || !height || Math.max(width, height) > EDGE + 1) throw new Error('PDF 页面尺寸异常。')
  let blocks = []
  const image = 'data:image/png;base64,' + png.toString('base64')
  if (!includeBlocks || crop) return { image, width, height, blocks }
  try {
    const tsv = await extractLayoutText(bytes, number, number, signal)
    blocks = layout(tsv, width, height)
  } catch {
    // Older Poppler builds without -tsv can still show the original page.
    signal?.throwIfAborted()
  }
  return { image, width, height, blocks }
}
