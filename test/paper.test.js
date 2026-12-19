import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { findArxiv, parsePaper } from '../lib/paper.js'

const hasPoppler = spawnSync('pdftotext', ['-v'], { timeout: 3000 }).status === 0
const requiresPoppler = { skip: hasPoppler ? false : '需要安装 Poppler（pdftotext）' }

// A small ASCII PDF generated entirely in memory, including a valid cross-reference table.
function pdfFixture(lines) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count ' + lines.length + ' /Kids [' + lines.map((_, i) => (4 + i * 2) + ' 0 R').join(' ') + '] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (const line of lines) {
    const content = line ? 'BT /F1 12 Tf 30 80 Td (' + line + ') Tj ET\n' : '\n'
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 120] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (objects.length + 2) + ' 0 R >>')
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
  const data = pdfFixture(['Attention test', '', 'Third page here']).toString('base64')
  const result = await parsePaper({ kind: 'pdf', name: '/unused/--help.pdf', data })
  assert.equal(result.source, '--help.pdf')
  assert.equal(result.title, 'Attention test')
  assert.deepEqual(result.pages, [{ number: 1, text: 'Attention test' }, { number: 3, text: 'Third page here' }])
  assert.equal(result.truncated, false)
})

test('provides useful errors for image-only and invalid PDFs', requiresPoppler, async () => {
  await assert.rejects(parsePaper({ kind: 'pdf', data: pdfFixture(['', '2']).toString('base64') }), /OCR/)
  await assert.rejects(parsePaper({ kind: 'pdf', data: Buffer.from('%PDF-broken').toString('base64') }), /无法解析/)
})

test('arXiv fetch uses only a canonical HTTPS endpoint and a bounded timeout', requiresPoppler, async t => {
  const bytes = pdfFixture(['Paper from archive'])
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(bytes))
  for (const data of ['2402.12345v2', 'arXiv:2402.12345v2', 'http://arxiv.org/pdf/2402.12345v2.pdf?download=1']) {
    const result = await parsePaper({ kind: 'arxiv', data })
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
