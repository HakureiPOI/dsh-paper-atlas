import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { parsePaper } from '../lib/paper.js'
import { renderPdfPage } from '../lib/pdf.js'

const bytes = Buffer.from('%PDF-1.4 test')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const row = (level, line, left, top, width, height, text) =>
  [level, 1, 0, 0, line, 0, left, top, width, height, 100, text].join('\t')

function mockPoppler(t, tsv, raster = png) {
  const mock = t.mock.method(childProcess, 'execFile', (_command, args, options, done) => {
    const stdin = new PassThrough()
    stdin.once('finish', () => {
      const result = args.includes('-png') ? raster : tsv
      if (result instanceof Error) done(result, '', 'internal error')
      else done(null, result, '')
    })
    return { stdin }
  })
  syncBuiltinESMExports()
  t.after(() => {
    mock.mock.restore()
    syncBuiltinESMExports()
  })
  return mock
}

test('rejects invalid or cancelled requests before Poppler or fetch can run', async t => {
  const mock = mockPoppler(t, '')
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('should not download'))
  for (const n of [undefined, 0, -1, 1.2, 501, '2', NaN]) await assert.rejects(renderPdfPage(bytes, n), /页码/)
  await assert.rejects(renderPdfPage('file.pdf', 1), /有效 PDF/)
  await assert.rejects(renderPdfPage(Buffer.concat([bytes, Buffer.alloc(20 * 1024 * 1024)]), 1), /20 MiB/)
  await assert.rejects(renderPdfPage(bytes, 1, AbortSignal.abort()), { name: 'AbortError' })
  await assert.rejects(parsePaper({ kind: 'arxiv', data: '2106.09685' }, { signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(mock.mock.callCount(), 0)
})

test('makes a read-only page when Poppler lacks coordinates, with optional hidden link annotations', async t => {
  const mock = mockPoppler(t, new Error('old version'))
  const expected = { image: 'data:image/png;base64,' + png.toString('base64'), width: 1, height: 1, blocks: [] }
  assert.deepEqual(await renderPdfPage(bytes, 4), expected)
  assert.deepEqual(await renderPdfPage(bytes, 4, undefined, { hideAnnotations: true }), expected)
  const raster = mock.mock.calls.map(c => c.arguments[1]).filter(args => args.includes('-png'))
  assert.equal(raster.length, 2)
  assert.ok(!raster[0].includes('-hide-annotations'))
  assert.ok(raster[1].includes('-hide-annotations'))
})

test('ignores malformed image data instead of exposing it to a browser', async t => {
  mockPoppler(t, '', Buffer.from('<not a PNG>'))
  await assert.rejects(renderPdfPage(bytes, 1), /生成 PDF 页面/)
})

test('a caption beside a paragraph is not inserted into its sentences', async t => {
  mockPoppler(t, [
    row(1, 0, 0, 0, 400, 400, '###PAGE###'),
    row(3, 0, 10, 10, 280, 28, '###FLOW###'),
    row(5, 0, 10, 10, 100, 10, 'Sentence'),
    row(5, 0, 120, 10, 50, 10, 'Figure'),
    row(5, 0, 175, 10, 25, 10, '1:'),
    row(5, 0, 210, 10, 80, 10, 'A'),
    row(5, 1, 10, 28, 100, 10, 'continues.'),
    row(5, 1, 120, 28, 170, 10, 'diagram.'),
  ].join('\n'))
  const { blocks } = await renderPdfPage(bytes, 1)
  assert.deepEqual(blocks.map(b => b.text), ['Sentence continues.', 'Figure 1: A diagram.'])
  assert.ok(blocks[0].x + blocks[0].w < blocks[1].x)
})

test('rejoins small caps and Chinese punctuation while preserving lexical hyphens', async t => {
  mockPoppler(t, [
    row(1, 0, 0, 0, 400, 400, '###PAGE###'),
    row(3, 0, 10, 10, 60, 10, '###FLOW###'),
    row(5, 0, 10, 10, 10, 10, 'A'),
    row(5, 0, 20.5, 10, 50, 9, 'BSTRACT'),
    row(3, 0, 10, 30, 90, 26, '###FLOW###'),
    row(5, 0, 10, 30, 50, 10, 'Low-'),
    row(5, 1, 10, 46, 90, 10, 'rank'),
    row(3, 0, 10, 66, 90, 30, '###FLOW###'),
    row(5, 0, 10, 66, 40, 10, '低秩'),
    row(5, 1, 10, 81, 40, 10, '矩阵'),
    row(5, 1, 60, 81, 10, 10, '。'),
  ].join('\n'))
  const { blocks } = await renderPdfPage(bytes, 1)
  assert.deepEqual(blocks.map(b => b.text), ['ABSTRACT', 'Low-rank', '低秩矩阵。'])
})
