import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { mockPdfTool } from './mock-pdf-tool.js'
import { pdfLayout } from '../lib/layout.js'
import { pdfLinks } from '../lib/pdf-links.js'
import { extractPdf, extractLayoutText, renderPdfPage } from '../lib/pdf.js'
import { portablePdf } from '../lib/portable/index.js'

const bytes = readFileSync(new URL('../scripts/fixture/references.pdf', import.meta.url))

function simulateTool(t, callback) {
  return mockPdfTool(t, (_cmd, _args, _opts, done) => {
    queueMicrotask(() => callback(done))
    return { stdin: null } // missing executable on Windows
  })
}

test('no installed tools: text, diagrams, internal jumps and exported crops stay local', async t => {
  simulateTool(t, done => done({ code: 'ENOENT' }))
  t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network access'))
  assert.match(await extractPdf(bytes), /Figure 1/)
  const pages = await pdfLayout(bytes, 4)
  assert.equal((await pdfLinks(bytes, pages)).length, 12)
  const page = pages[1]
  assert.ok(page.rows.some(row => row.kind === 'figure'))
  const full = await renderPdfPage(bytes, 2)
  assert.ok(full.blocks.some(block => block.text.includes('Figure 1')))
  const part = await renderPdfPage(bytes, 2, undefined, {
    crop: { x: .2, y: .3, w: .4, h: .5 }, aspect: page.aspect, hideAnnotations: true,
  })
  assert.equal(part.width, Math.ceil(.4 * full.width))
  assert.equal(part.height, Math.ceil(.5 * full.height))
  assert.deepEqual(part.blocks, [])
  assert.match(part.image, /^data:image\/png;base64,iVBOR/)
})

test('unsupported TSV falls back but password, timeout and corrupt input do not retry', async t => {
  const replies = [
    [{ code: 99 }, '', 'Usage: pdftotext'],
    [{ code: 1 }, '', 'Incorrect password'],
    [{ killed: true }, '', ''],
    [{ code: 1 }, '', 'Invalid file'],
  ]
  const mock = simulateTool(t, done => done(...replies.shift()))
  assert.match(await extractLayoutText(bytes, 2, 2), /^1\t2\t/)
  await assert.rejects(extractPdf(bytes), /密码/)
  await assert.rejects(extractPdf(bytes), /超时/)
  await assert.rejects(extractPdf(bytes), /无法解析/)
  assert.equal(mock.mock.callCount(), 4)
})

test('cancelling active and queued PDFium work releases capacity for the next document', async () => {
  const abort = new AbortController()
  const pending = Array.from({ length: 3 }, () => portablePdf(bytes,
    { op: 'render', first: 1, last: 1, edge: 1900 }, abort.signal))
  const cancelled = pending.map(p => assert.rejects(p, { name: 'AbortError' }))
  const next = portablePdf(bytes, { op: 'text', last: 1 })
  await new Promise(resolve => setImmediate(resolve))
  abort.abort()
  await Promise.all(cancelled)
  assert.match(await next, /Figure 1/)
  await assert.rejects(portablePdf(Buffer.from('%PDF-broken'), { op: 'text', last: 1 }), /无法解析/)
})
