import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { pdfLinks } from '../lib/pdf-links.js'

const pdf = Buffer.from('%PDF-1.4 example')
const row = (text, x = .1, y = .1) => ({ text, kind: 'body', boxes: [{ x, y, w: .36, h: .01 }] })
const pages = [
  { number: 1, rows: [
    row('See Figure 1 and [1].'),
    row('See Figure 1 and [1].', .6),
    row('Other text', .1, .3),
    { ...row('Figure 1', .1, .4), crop: {} },
  ] },
  { number: 2, rows: [row('A & B (2026)')] },
  { number: 3, rows: [] },
]

function mockXML(t, lines) {
  const mock = t.mock.method(childProcess, 'execFile', (_command, _args, _options, done) => {
    const stdin = new PassThrough()
    stdin.once('finish', () => {
      if (lines) done(null, lines.join('\n'), '')
      else done(Object.assign(new Error(), { code: 'ENOENT' }), '', '')
    })
    return { stdin }
  })
  syncBuiltinESMExports()
  t.after(() => { mock.mock.restore(); syncBuiltinESMExports() })
  return mock
}

const page = n => '<page number="' + n + '" position="absolute" top="0" left="0" height="1000" width="800">'
const text = (value, top = 100, left = 80, width = 180) =>
  '<text top="' + top + '" left="' + left + '" width="' + width + '" height="10" font="0">' + value + '</text>'

test('matches internal destinations to the correct column, original row and exact UTF-16 range', async t => {
  const mock = mockXML(t, [
    page(1),
    text('See <a href="-.html#2"><i>Figure 1</i> </a>and [', 100, 480, 130),
    text('<a href="-.html#3">1</a>].', 100, 610),
    '</page>',
    page(2),
    text('<a href="-.html#1">A &amp; B (2026)</a>'),
    '</page>',
  ])
  assert.deepEqual(await pdfLinks(pdf, pages), [
    { from: '1-1', start: 4, end: 12, label: 'Figure 1', page: 2 },
    { from: '1-1', start: 18, end: 19, label: '1', page: 3 },
    { from: '2-0', start: 0, end: 12, label: 'A & B (2026)', page: 1 },
  ])
  const [, args, options] = mock.mock.calls[0].arguments
  assert.ok(['-i', '-xml', '-stdout'].every(flag => args.includes(flag)))
  assert.deepEqual(args.slice(-2), ['-', '-'])
  assert.ok(options.maxBuffer <= 8 * 1024 * 1024)
})

test('ignores external and out-of-bounds links, clipped labels and ambiguous source text', async t => {
  mockXML(t, [
    page(1),
    ...['https://example.org/-.html#2', 'other.pdf#2', '#2', '-.html#0', '-.html#500'].map(href =>
      text('<a href="' + href + '">Figure 1</a>')),
    text('<a href="-.html#2">Missing</a>'),
    text('<a href="-.html#2">Figure 1</a>', 300),
    text('<a href="-.html#2">Figure 1</a>', 400),
    text('<a href="-.html#2">1</a>'),
    text('<a href="-.html#2">Figure 1</a>', 100, 80, 680),
    '</page>',
  ])
  assert.deepEqual(await pdfLinks(pdf, pages), [])
})

test('an absent converter allows text-only matching while aborted work remains cancelled', async t => {
  const mock = mockXML(t)
  assert.deepEqual(await pdfLinks(pdf, pages), [])
  assert.deepEqual(await pdfLinks(null, pages), [])
  await assert.rejects(pdfLinks(pdf, pages, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(mock.mock.callCount(), 1)
})
