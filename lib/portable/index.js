import { readFile } from 'node:fs/promises'
import { Worker } from 'node:worker_threads'

const errors = {
  limit: 'PDF 解析超时或超出资源限制，请拆分文件或粘贴正文。',
  password: 'PDF 受密码保护，请上传可读取的版本或粘贴正文。',
  invalid: '无法解析 PDF，请检查文件是否完整，或粘贴正文。',
  runtime: '内置 PDF 引擎启动失败，请检查插件安装是否完整，或粘贴正文。',
}

let compiled
function engine() {
  // Share only compiled code. Document data and WASM memory stay job-local.
  compiled ??= readFile(new URL('../vendor/pdfium/pdfium.wasm', import.meta.url))
    .then(bytes => WebAssembly.compile(bytes))
    .catch(() => { compiled = undefined; throw new Error(errors.runtime) })
  return compiled
}

async function execute(bytes, job, signal) {
  const wasm = await engine()
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./worker.js', import.meta.url), {
    workerData: { bytes, job, wasm }, execArgv: [], env: {},
    resourceLimits: { maxOldGenerationSizeMb: 160 },
  })
  let timer, stop
  try {
    return await new Promise((resolve, reject) => {
      stop = () => reject(signal.reason)
      signal?.addEventListener('abort', stop, { once: true })
      timer = setTimeout(() => reject(new Error(errors.limit)), 25000)
      worker.once('error', () => reject(new Error(errors.runtime)))
      worker.once('exit', () => reject(new Error(errors.runtime)))
      worker.once('message', ({ data, reason }) => {
        if (reason) reject(new Error(errors[reason]))
        else resolve(typeof data === 'string' ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength))
      })
    })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
    await worker.terminate()
  }
}

// Limit simultaneous PDF copies and WASM instances, including during fast scrolling.
let active = 0
const waiting = new Set()
export async function portablePdf(bytes, job, signal) {
  signal?.throwIfAborted()
  if (active < 2) active++
  else await new Promise((resolve, reject) => {
    const cancel = () => { waiting.delete(start); reject(signal.reason) }
    const start = () => {
      waiting.delete(start)
      signal?.removeEventListener('abort', cancel)
      resolve()
    }
    waiting.add(start)
    signal?.addEventListener('abort', cancel, { once: true })
  })
  try {
    signal?.throwIfAborted()
    return await execute(bytes, job, signal)
  } finally {
    if (waiting.size) waiting.values().next().value()
    else active--
  }
}
