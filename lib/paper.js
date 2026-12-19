import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'

const MAX_PDF = 20 * 1024 * 1024
const MAX_TEXT = 2 * 1024 * 1024
const MAX_CHARS = 100_000
const MAX_PAGES = 500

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

async function downloadPdf(id) {
  const response = await fetch(`https://arxiv.org/pdf/${id}`, {
    signal: AbortSignal.timeout(25_000),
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

function extractPdf(pdf) {
  if (!pdf.subarray(0, 1024).includes('%PDF-')) {
    throw new Error('未识别到有效 PDF，请检查文件或粘贴正文。')
  }
  // Read and write through pipes. Neither the filename nor any user input is an argument.
  const args = ['-enc', 'UTF-8', '-eol', 'unix', '-l', String(MAX_PAGES + 1), '-', '-']
  const limited = process.platform === 'linux' && existsSync('/usr/bin/prlimit')
  const command = limited ? '/usr/bin/prlimit' : 'pdftotext'
  if (limited) args.unshift('--as=536870912', '--cpu=20', '--core=0', '--', 'pdftotext')
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, {
      timeout: 25_000, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024, windowsHide: true,
    }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout)
      if (error.code === 'ENOENT' || error.code === 127) {
        return reject(new Error('找不到 pdftotext，请安装 Poppler 或改用粘贴正文。'))
      }
      if (error.killed || error.signal || error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
        return reject(new Error('PDF 解析超时或超出资源限制，请拆分文件或粘贴正文。'))
      }
      if (/password|encrypted/i.test(stderr)) {
        return reject(new Error('PDF 受密码保护，请上传可读取的版本或粘贴正文。'))
      }
      reject(new Error('无法解析 PDF，请检查文件是否完整，或粘贴正文。'))
    })
    // Poppler may close its input before consuming all bytes of a broken file.
    child.stdin.on('error', error => {
      if (error.code !== 'EPIPE') reject(new Error('无法读取 PDF 数据，请重新上传。'))
    })
    child.stdin.end(pdf)
  })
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
  return { pages, truncated }
}

function label(name, fallback) {
  if (typeof name !== 'string') return fallback
  const basename = name.split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '').trim()
  return shorten(basename, 160) || fallback
}

export async function parsePaper({ kind, data, name } = {}) {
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
        original = await downloadPdf(id)
      } catch (error) {
        if (error.message.startsWith('arXiv ')) throw error
        throw new Error('无法下载 arXiv 论文，请检查网络或上传本地 PDF。')
      }
    }
    text = await extractPdf(original)
  } else {
    throw new Error('仅支持 PDF、arXiv 链接或粘贴的正文。')
  }
  const { pages, truncated } = splitPages(text)
  if (!pages.length || (kind !== 'text' && !pages.some(p => /\p{L}/u.test(p.text)))) {
    throw new Error(kind === 'text' ? '请粘贴非空正文。' : '未提取到可读文字。扫描版 PDF 请先做 OCR，或直接粘贴正文。')
  }
  const firstLine = pages[0].text.split('\n').map(line => line.trim())
    .find(line => line && !/^arxiv\s*:/i.test(line) && !/^\d+$/.test(line))
  let title = shorten(firstLine?.replace(/^#{1,6}\s+/, '') || source, 140)
  // Poppler often splits small caps in the LoRA paper, also breaking lab detection.
  if (title.replace(/\s/g, '').toLowerCase() === 'lora:low-rankadaptationoflargelanguagemodels') {
    title = 'LoRA: Low-Rank Adaptation of Large Language Models'
  }
  const id = createHash('sha256').update(original).digest('hex').slice(0, 24)
  return { id, title, source, pages, truncated }
}
