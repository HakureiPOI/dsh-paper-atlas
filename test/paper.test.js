import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { findArxiv, parsePaper } from '../lib/paper.js'
import { renderPdfPage } from '../lib/pdf.js'

const hasPoppler = spawnSync('pdftotext', ['-v'], { timeout: 3000 }).status === 0
const requiresPoppler = { skip: hasPoppler ? false : '需要安装 Poppler（pdftotext）' }
const hasRaster = spawnSync('pdftoppm', ['-v'], { timeout: 3000 }).status === 0
const hasTsv = /-tsv\b/.test(spawnSync('pdftotext', ['-h'], { encoding: 'utf8', timeout: 3000 }).stderr)
const requiresLayout = { skip: hasRaster && hasTsv ? false : '需要 pdftoppm 和支持 -tsv 的 pdftotext' }

// A small ASCII PDF generated entirely in memory, including a valid cross-reference table.
function pdfFixture(lines) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' + lines.length + ' /Kids [' + lines.map((_, i) => (4 + i * 2) + ' 0 R').join(' ') + '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (const line of lines) {
    const content = line.content ?? (line ? 'BT /F1 12 Tf 30 80 Td (' + line + ') Tj ET\n' : '\n')
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 120] ' + (line.attrs || '') + ' /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (objects.length + 2) + ' 0 R >>')
    objects.push('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream')
  }
  let pdf = '%PDF-1.4\n'
  const offsets = ['0000000000 65535 f ']
  for (const [index, object] of objects.entries()) {
    offsets.push(String(pdf.length).padStart(10, '0') + ' 00000 n ')
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
  }
  const start = pdf.length
  pdf += 'xref\n0 ' + offsets.length + '\n' + offsets.join('\n') + '\n'
  pdf += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n'
  return Buffer.from(pdf, 'ascii')
}

test('findArxiv requires an explicit marker or known arXiv host', () => {
  assert.equal(findArxiv('一起阅读 arXiv:2402.12345v2。'), '2402.12345v2')
  assert.equal(findArxiv('编号arXiv： 1706.03762'), '1706.03762')
  assert.equal(findArxiv('[paper](https://arxiv.org/pdf/2402.12345v3.pdf#page=4)'), '2402.12345v3')
  assert.equal(findArxiv('arxiv.org/abs/hep-th/9901001'), 'hep-th/9901001')
  assert.equal(findArxiv('https://arxiv.org/html/2312.12345v1'), '2312.12345v1')
  for (const text of [undefined, '2402.12345', 'cost 2410.34567', 'arXiv:2313.56789',
    'arXiv:2401.234567', 'https://evil.arxiv.org/abs/2401.00001', 'notarXiv:2401.12345']) {
    assert.equal(findArxiv(text), null)
  }
})

test('text preserves source page numbers, sanitizes labels and uses stable document IDs', async () => {
  const data = '# 中文标题\r\n第一行。\f\f第二段。\x00'
  const paper = await parsePaper({ kind: 'text', data, name: 'folder\\topic.md' })
  assert.equal(paper.source, 'topic.md')
  assert.equal(paper.title, '中文标题')
  assert.equal(paper.pdf, undefined)
  assert.equal(paper.pageCount, undefined)
  assert.deepEqual(paper.pages, [{ number: 1, text: '# 中文标题\n第一行。' }, { number: 3, text: '第二段。' }])
  assert.equal(paper.truncated, false)
  assert.equal(paper.id, (await parsePaper({ kind: 'text', data })).id)
  assert.notEqual(paper.id, (await parsePaper({ kind: 'text', data: data + 'a' })).id)
})

test('limits cover all pages and do not split a surrogate pair', async () => {
  const data = 'a'.repeat(99_998)
  const exact = await parsePaper({ kind: 'text', data: data + '\f🙂' })
  assert.equal(exact.truncated, false)
  const paper = await parsePaper({ kind: 'text', data: data + '\f中🙂extra\fnext' })
  assert.equal(paper.truncated, true)
  assert.equal(paper.pages.length, 2)
  assert.equal(paper.pages[1].text, '中')
  const many = await parsePaper({ kind: 'text', data: 'a\f'.repeat(501) })
  assert.equal(many.pages.length, 500)
  assert.equal(many.truncated, true)
})

test('rejects malformed, empty and oversized inputs without fetching or opening paths', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected fetch'))
  for (const data of ['https://example.com/abs/2401.12345', 'http://arxiv.org.evil/pdf/2401.12345',
    'https://arxiv.org@evil.org/pdf/2401.12345', 'https://arxiv.org/pdf/../../test', '2412.01234/escape',
    'arXiv:2412.01234 and text', 'file:///home/paper.pdf']) {
    await assert.rejects(parsePaper({ kind: 'arxiv', data }), /arXiv 编号/)
  }
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(parsePaper({ kind: 'file', data: '/etc/hosts' }), /仅支持/)
  await assert.rejects(parsePaper({ kind: 'pdf', data: 'invalid base64' }), /格式/)
  await assert.rejects(parsePaper({ kind: 'pdf', data: 'YWJj' }), /有效 PDF/)
  await assert.rejects(parsePaper({ kind: 'text', data: '\f \t ' }), /非空/)
  await assert.rejects(parsePaper({ kind: 'text', data: 'a'.repeat(2 ** 21 + 1) }), /2 MiB/)
  await assert.rejects(parsePaper({ kind: 'pdf', data: 'a'.repeat(28_000_000) }), /20 MiB/)
})

test('extracts real PDF pages through Poppler from stdin, with no path arguments', requiresPoppler, async () => {
  const bytes = pdfFixture(['Attention test', '', 'Third page here', ''])
  const data = bytes.toString('base64')
  let saved
  const result = await parsePaper({ kind: 'pdf', name: '/unused/--help.pdf', data }, {
    onPdf: async pdf => { saved = pdf },
  })
  assert.deepEqual(saved, bytes)
  assert.equal(result.pageCount, 4)
  assert.equal(result.pdf, true)
  assert.equal(JSON.stringify(result).includes(data), false)
  assert.equal(result.source, '--help.pdf')
  assert.equal(result.title, 'Attention test')
  assert.deepEqual(result.pages, [{ number: 1, text: 'Attention test' }, { number: 3, text: 'Third page here' }])
  assert.equal(result.truncated, false)
})

test('preserves original page count after text truncation and caps the PDF at 500 pages', requiresPoppler, async () => {
  const line = '(' + 'Text'.repeat(16) + ') Tj 0 -16 Td '
  const many = Array(501).fill({ content: 'BT /F1 12 Tf 30 95 Td ' + line.repeat(5) + 'ET\n' })
  const paper = await parsePaper({ kind: 'pdf', data: pdfFixture(many).toString('base64') })
  assert.equal(paper.pageCount, 500)
  assert.equal(paper.truncated, true)
  assert.ok(paper.pages.length < paper.pageCount)
})

test('opens image-only PDF with an attached original and renders graphics on a page without text', {
  skip: !hasPoppler || !hasRaster,
}, async () => {
  const bytes = pdfFixture(['', { content: '0 0 1 rg 40 30 200 70 re f\n' }])
  const doc = await parsePaper({ kind: 'pdf', name: 'scan.pdf', data: bytes.toString('base64') }, {
    onPdf: pdf => assert.deepEqual(pdf, bytes),
  })
  assert.equal(doc.title, 'scan.pdf')
  assert.equal(doc.pageCount, 2)
  assert.deepEqual(doc.pages, [{ number: 1, text: '' }])
  const picture = await renderPdfPage(bytes, 2)
  assert.match(picture.image, /^data:image\/png;base64,iVBOR/)
  assert.deepEqual(picture.blocks, [])
  assert.notEqual((await renderPdfPage(bytes, 1)).image, picture.image)
  await assert.rejects(renderPdfPage(bytes, 3), /PDF/)
})

test('uses the rotated crop box, merges wrapped words and preserves punctuation in selectable blocks', requiresLayout, async () => {
  const content = 'BT /F1 12 Tf 60 75 Td (The inter-) Tj 0 -16 Td (active figure <1> & 2) Tj ET\n'
  const attrs = '/CropBox [30 10 330 110]'
  const pdf = pdfFixture(['Other page', { content, attrs }, { content, attrs: attrs + ' /Rotate 90' }])
  const original = await renderPdfPage(pdf, 2)
  const rotated = await renderPdfPage(pdf, 3)
  assert.equal(original.width, 1900)
  assert.equal(original.height, rotated.width)
  assert.equal(original.width, rotated.height)
  for (const { blocks } of [original, rotated]) {
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].text, 'The interactive figure <1> & 2')
    const { x, y, w, h } = blocks[0]
    assert.ok(x >= 0 && x + w <= 1 && y >= 0 && y + h <= 1)
  }
  const normal = original.blocks[0]
  const cw = rotated.blocks[0]
  assert.ok(Math.abs(normal.x - 0.1) < 0.002)
  assert.ok(Math.abs(cw.y - normal.x) < 0.002)
  assert.ok(Math.abs(cw.x - (1 - normal.y - normal.h)) < 0.002)
  assert.ok(Math.abs(cw.w - normal.h) < 0.002)
})

test('provides useful errors for image-only and invalid PDFs', requiresPoppler, async () => {
  await assert.rejects(parsePaper({ kind: 'pdf', data: pdfFixture(['', '2']).toString('base64') }), /OCR/)
  await assert.rejects(parsePaper({ kind: 'pdf', data: Buffer.from('%PDF-broken').toString('base64') }), /无法解析/)
})

test('arXiv fetch uses only a canonical HTTPS endpoint and a bounded timeout', requiresPoppler, async t => {
  const bytes = pdfFixture(['Paper from archive'])
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(bytes))
  for (const data of ['2402.12345v2', 'arXiv:2402.12345v2', 'http://arxiv.org/pdf/2402.12345v2.pdf?download=1']) {
    const result = await parsePaper({ kind: 'arxiv', data }, { onPdf: pdf => assert.deepEqual(pdf, bytes) })
    assert.equal(result.pdf, true)
    assert.equal(result.pageCount, 1)
    assert.equal(result.source, 'https://arxiv.org/abs/2402.12345v2')
    assert.equal(result.title, 'Paper from archive')
    const [url, options] = fetch.mock.calls.at(-1).arguments
    assert.equal(url, 'https://arxiv.org/pdf/2402.12345v2')
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal instanceof AbortSignal)
  }
})

test('arXiv rejects errors, oversize responses and invalid download content', async t => {
  const input = { kind: 'arxiv', data: '2402.12345' }
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  await assert.rejects(parsePaper(input), /404/)
  fetch.mock.mockImplementation(async () => new Response('not a pdf'))
  await assert.rejects(parsePaper(input), /有效 PDF/)
  fetch.mock.mockImplementation(async () => new Response('x', { headers: { 'content-length': '50000000' } }))
  await assert.rejects(parsePaper(input), /20 MiB/)
  fetch.mock.mockImplementation(async () => new Response(new ReadableStream({
    start(controller) {
      const block = new Uint8Array(1024 * 1024)
      for (let i = 0; i < 21; i++) controller.enqueue(block)
      controller.close()
    },
  })))
  await assert.rejects(parsePaper(input), /20 MiB/)
  fetch.mock.mockImplementation(async () => { throw new TypeError('failed to fetch') })
  await assert.rejects(parsePaper(input), /无法下载/)
})
