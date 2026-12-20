// One job per worker. Terminating it also releases the PDFium linear memory.
import { parentPort, workerData } from 'node:worker_threads'
import { PDFiumLibrary } from '../vendor/pdfium/index.js'
import { render } from './render.js'
import { pageLinks } from './links.js'
import { pageTsv } from './text.js'

async function processPages(doc, { op, first = 1, last, ...options }) {
  const binary = op === 'preview' || op === 'render'
  const limit = (binary ? 16 : 8) * 1024 * 1024
  const count = doc.getPageCount()
  if (!count || first > count) throw Error('page')
  const results = []
  let size = 0
  for (let number = first; number <= Math.min(last, count); number++) {
    const page = doc.getPage(number - 1)
    try {
      let data
      if (op === 'text') {
        if (page.module._FPDFText_CountChars(page.loadTextPage()) > 80000) throw Error('size')
        data = page.getText().replace(/\f/g, ' ').replace(/\ufffe/g, '').replace(/\u00ad/g, '-') + '\f'
      } else if (op === 'layout') data = pageTsv(page)
      else if (op === 'links') data = pageLinks(page)
      else if (binary) data = render(page, { op, ...options })
      else throw Error('operation')
      size += Buffer.byteLength(data)
      if (size > limit) throw Error('size')
      results.push(data)
    } finally {
      page.close()
    }
  }
  return binary ? Buffer.concat(results) : results.join('')
}

async function run({ wasm, bytes, job }) {
  const lib = await PDFiumLibrary.init({
    instantiateWasm(imports, receive) { receive(new WebAssembly.Instance(wasm, imports), wasm) },
  })
  try {
    const doc = await lib.loadDocument(bytes)
    try { return await processPages(doc, job) } finally { doc.destroy() }
  } finally {
    lib.destroy()
  }
}

try {
  const data = await run(workerData)
  parentPort.postMessage({ data })
} catch (error) {
  const reason = /password|security scheme/i.test(error.message) ? 'password' :
    /size|memory/i.test(error.message) ? 'limit' : 'invalid'
  parentPort.postMessage({ reason })
}
