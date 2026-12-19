import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { readFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { pdfLayout } from '../lib/layout.js'
import { linkBoxes } from '../lib/link-boxes.js'
import { references } from '../lib/references.js'

const bytes = Buffer.from('%PDF-1.4 test')
const page = { number: 3, rows: [{
  text: 'Figure 1 and Figure 1.', source: 'en', boxes: [
    { x: .1, y: .3, w: .4, h: .02 }, { x: .1, y: .33, w: .4, h: .02 },
  ],
}] }

function mock(t, words) {
  const call = t.mock.method(childProcess, 'execFile', (_, args, options, done) => {
    const stdin = new PassThrough()
    stdin.once('finish', () => {
      if (!words) return done(new Error('missing tool'), '', '')
      const tsv = [[0, 0, 1000, 1000, 'page'], ...words].map(([x, y, w, h, text], i) =>
        [i ? 5 : 1, 3, 0, 0, 0, i, x, y, w, h, 100, text].join('\t'))
      done(null, tsv.join('\n'), '')
    })
    return { stdin }
  })
  syncBuiltinESMExports()
  t.after(() => { call.mock.restore(); syncBuiltinESMExports() })
  return call
}

test('one layout request identifies a repeated reference split across lines without including the next column', async t => {
  const call = mock(t, [
    [100, 300, 60, 20, 'Figure'], [165, 300, 10, 20, '1'], [190, 300, 30, 20, 'and'],
    [230, 300, 40, 20, 'Fig-'], [700, 300, 80, 20, 'Figure 1'],
    [100, 330, 30, 20, 'ure'], [135, 330, 20, 20, '1.'],
  ])
  const links = { '3-0': { en: [{ start: 0, end: 8 }, { start: 13, end: 21 }], zh: [{ start: 2, end: 4 }] } }
  const result = await linkBoxes(bytes, page, links)
  assert.equal(call.mock.callCount(), 1)
  assert.deepEqual(call.mock.calls[0].arguments[1].slice(-6), ['-f', '3', '-l', '3', '-', '-'])
  assert.deepEqual(result.map(({ i, start, end }) => [i, start, end]), [[0, 0, 8], [0, 13, 21]])
  const spans = result.flatMap(r => r.boxes.map(b => [b.x, b.y, b.w, b.h].map(n => Math.round(n * 1000))))
  assert.deepEqual(spans, [[100, 300, 75, 20], [230, 300, 40, 20], [100, 330, 45, 20]])
})

test('ambiguous origins or missing coordinates never create a full-row target', async t => {
  mock(t, [[100, 300, 80, 20, 'Figure 1']])
  assert.deepEqual(await linkBoxes(bytes, page, { '3-0': { en: [{ start: 13, end: 21 }] } }), [])
})

test('skips translation-only links, preserves cancellation and degrades gracefully if Poppler fails', async t => {
  const call = mock(t)
  const links = { '3-0': { en: [{ start: 0, end: 8 }] } }
  assert.deepEqual(await linkBoxes(bytes, page, { '3-0': { zh: [{ start: 0, end: 2 }] } }), [])
  await assert.rejects(linkBoxes(bytes, page, links, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(call.mock.callCount(), 0)
  assert.deepEqual(await linkBoxes(bytes, page, links), [])
  assert.equal(call.mock.callCount(), 1)
})

test('the four-page example maps every cross-reference to a compact PDF text region', {
  skip: !/-tsv\b/.test(childProcess.spawnSync('pdftotext', ['-h'], { encoding: 'utf8' }).stderr) ||
    childProcess.spawnSync('pdftoppm', ['-v']).status !== 0,
}, async () => {
  const data = readFileSync(new URL('../scripts/fixture/references.pdf', import.meta.url))
  const pages = await pdfLayout(data, 4)
  const { links } = references({ layout: { pages } })
  const found = []
  for (const p of pages) {
    for (const { i, start, end, boxes } of await linkBoxes(data, p, links)) {
      found.push(p.rows[i].text.slice(start, end))
      assert.ok(boxes.every(b => b.w > 0 && b.w < .15 && b.h > 0 && b.h < .025))
    }
  }
  assert.deepEqual(found, ['Figure 1', 'Section 2', '[1]', 'Table 1', 'Eq. (1)', 'Algorithm 1', '[1, 2]',
    'Section 3', 'Table 1', 'Figure 1', 'Algorithm 1'])
})
