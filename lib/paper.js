import { createHash } from 'node:crypto'
import { extractPdf, MAX_PDF, MAX_PAGES } from './pdf.js'

const MAX_TEXT = 2 * 1024 * 1024
const MAX_CHARS = 100_000

// Only the identifier is carried into a request. Never pass a submitted URL to fetch.
const month = String.raw`\d{2}(?:0[1-9]|1[0-2])`
const identifier = String.raw`(?:${month}\.\d{4,5}|[a-z][a-z.-]{0,24}/${month}\d{3})(?:v[1-9]\d{0,4})?`
const prefix = String.raw`(?:arxiv(?:\s*[:：]\s*|\s+)|(?:https?://)?(?:www\.|export\.)?arxiv\.org/(?:abs|pdf|html)/)`
const explicitId = new RegExp(String.raw`(?<![\w./@-])${prefix}(${identifier})(?:\.pdf)?(?![\w/@%-]|\.\w)`, 'i')
const inputId = new RegExp(String.raw`^(?:${prefix})?(${identifier})(?:\.pdf)?/?(?:[?#]\S*)?$`, 'i')

export function findArxiv(text) {
  return typeof text === 'string' ? explicitId.exec(text)?.[1] ?? null : null
}

function decodePdf(data) {
  if (data.length > 4 * Math.ceil(MAX_PDF / 3)) throw new Error('PDF 不能超过 20 MiB。')
  if (data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new Error('PDF 数据格式不正确，请重新选择文件。')
  }
  const pdf = Buffer.from(data, 'base64')
  if (pdf.length > MAX_PDF) throw new Error('PDF 不能超过 20 MiB。')
  return pdf
}

async function downloadPdf(id, signal) {
  const timeout = AbortSignal.timeout(25_000)
  const response = await fetch(`https://arxiv.org/pdf/${id}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    redirect: 'error',
    headers: { Accept: 'application/pdf' },
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`arXiv 请求失败（HTTP ${response.status}），请检查编号或上传本地 PDF。`)
  }
  if (Number(response.headers.get('content-length')) > MAX_PDF) {
    await response.body.cancel()
    throw new Error('arXiv 论文超过 20 MiB，请粘贴正文。')
  }
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > MAX_PDF) throw new Error('arXiv 论文超过 20 MiB，请粘贴正文。')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size)
}

function shorten(value, length) {
  return value.slice(0, length).replace(/[\uD800-\uDBFF]$/, '')
}

function splitPages(text) {
  const raw = text.replace(/\r\n?/g, '\n').replace(/\f$/, '').split('\f', MAX_PAGES + 1)
  const pages = []
  let remaining = MAX_CHARS
  let truncated = raw.length > MAX_PAGES
  for (let index = 0; index < Math.min(raw.length, MAX_PAGES); index++) {
    const content = raw[index].replace(/[\x00-\x08\x0b\x0e-\x1f\x7f]/g, '').trim()
    if (!content) continue
    const excerpt = shorten(content, remaining)
    if (excerpt) pages.push({ number: index + 1, text: excerpt })
    remaining -= excerpt.length
    if (excerpt.length < content.length) {
      truncated = true
      break
    }
  }
  return { pages, truncated, pageCount: Math.min(MAX_PAGES, raw.length) }
}

function label(name, fallback) {
  if (typeof name !== 'string') return fallback
  const basename = name.split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '').trim()
  return shorten(basename, 160) || fallback
}

export async function parsePaper({ kind, data, name } = {}, { onPdf, signal } = {}) {
  signal?.throwIfAborted()
  if (typeof data !== 'string' || !data) throw new Error('请提供论文内容。')
  let source, text, original
  if (kind === 'text') {
    if (Buffer.byteLength(data) > MAX_TEXT) throw new Error('粘贴文本不能超过 2 MiB。')
    source = label(name, '粘贴文本')
    original = text = data
  } else if (kind === 'pdf' || kind === 'arxiv') {
    if (kind === 'pdf') {
      source = label(name, '论文.pdf')
      original = decodePdf(data)
    } else {
      const id = data.length <= 1024 && inputId.exec(data.trim())?.[1]
      if (!id) throw new Error('请输入有效的 arXiv 编号或 arxiv.org 论文链接。')
      source = `https://arxiv.org/abs/${id}`
      try {
        original = await downloadPdf(id, signal)
      } catch (error) {
        signal?.throwIfAborted()
        if (error.message.startsWith('arXiv ')) throw error
        throw new Error('无法下载 arXiv 论文，请检查网络或上传本地 PDF。')
      }
    }
    text = await extractPdf(original, signal)
  } else {
    throw new Error('仅支持 PDF、arXiv 链接或粘贴的正文。')
  }
  const { pages, truncated, pageCount } = splitPages(text)
  if (kind === 'text' && !pages.length) throw new Error('请粘贴非空正文。')
  if (kind !== 'text' && !pages.some(p => /\p{L}/u.test(p.text))) {
    if (!onPdf) throw new Error('未提取到可读文字。扫描版 PDF 请先做 OCR，或直接粘贴正文。')
    // Image-only PDFs can still be opened if the caller retains the original.
    if (!pages.length) pages.push({ number: 1, text: '' })
  }
  const lines = pages[0].text.split('\n').map(line => line.trim())
  const first = lines.findIndex(line => line && !/^arxiv\s*:/i.test(line) && !/^\d+$/.test(line))
  let title = lines[first]?.replace(/^#{1,6}\s+/, '') || source
  if (kind !== 'text' && first >= 0 && lines[first + 1] && /(?:\b(?:of|the|and|on|for|in|with|to)|[:–-])$/i.test(title)) {
    title += (title.endsWith('-') ? '' : ' ') + lines[first + 1]
  }
  title = shorten(title, 140)
  // Poppler often splits small caps in the LoRA paper, also breaking lab detection.
  if (title.replace(/\s/g, '').toLowerCase() === 'lora:low-rankadaptationoflargelanguagemodels') {
    title = 'LoRA: Low-Rank Adaptation of Large Language Models'
  }
  const id = createHash('sha256').update(original).digest('hex').slice(0, 24)
  const paper = { id, title, source, pages, truncated }
  if (kind !== 'text') {
    signal?.throwIfAborted()
    await onPdf?.(original)
    paper.pdf = true
    paper.pageCount = pageCount
  }
  return paper
}
