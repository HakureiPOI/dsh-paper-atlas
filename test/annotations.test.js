import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { changeAnnotations } from '../lib/annotations.js'
import { renderHtml, renderMarkdown } from '../lib/export.js'
import { wordsOf } from '../lib/link-boxes.js'
import { Notebook } from '../lib/notebook.js'

const tsv = [
  '1\t1\t0\t0\t0\t0\t0\t0\t1000\t500\t-1\t###PAGE###',
  '4\t1\t1\t0\t0\t0\t100\t300\t60\t20\t-1\t###LINE###',
  '5\t1\t1\t0\t0\t0\t100\t300\t60\t20\t100\tleft',
  '5\t1\t1\t0\t0\t1\t165\t300\t40\t20\t100\tbank',
  '4\t1\t2\t0\t0\t0\t280\t100\t60\t20\t-1\t###LINE###',
  '5\t1\t2\t0\t0\t0\t280\t100\t60\t20\t100\tright',
  '5\t1\t2\t0\t0\t1\t345\t100\t40\t20\t100\tbank',
  '5\t1\t2\t0\t0\t2\t-1\t100\t1\t20\t100\tbeyond',
].join('\n')
const words = wordsOf(tsv, { width: 500, height: 1000 })
const base = { page: 1, color: 'mint', comment: '  观察记录  ' }
const row = { kind: 'body', text: 'left bank right bank', boxes: [{ x: .1, y: .3, w: .4, h: .03 }] }
const layout = { pages: [{ number: 1, rows: [row] }] }

test('word ranges preserve Poppler reading order, clip to the rotated raster, and ignore supplied boxes', () => {
  assert.deepEqual(words.map(w => w.text), ['left', 'bank', 'right', 'bank'])
  const span = { ...base, source: 'pdf', start: 0, end: 3, quote: 'left bank right', boxes: [{ x: 8 }] }
  const [saved] = changeAnnotations({ layout }, span, words)
  assert.equal(saved.comment, '观察记录')
  assert.equal(saved.textStart, 0)
  assert.equal(saved.boxes.length, 2)
  assert.deepEqual(saved.boxes.map(({ x, y, w, h }) => [x, y, w, h].map(n => Math.round(n * 1000))),
    [[200, 300, 210, 20], [560, 100, 120, 20]])
  const [ambiguous] = changeAnnotations({ layout }, { ...span, start: 1, end: 2, quote: 'bank' }, words)
  assert.equal(ambiguous.textStart, undefined)
  for (const invalid of [{ start: -1 }, { end: 1.5 }, { end: 5 }, { start: 3 }, { quote: 'right bank' },
    { color: 'red' }, { page: 2 }, { comment: 'x'.repeat(4001) }, { source: 'translation' }, { remove: true }]) {
    assert.throws(() => changeAnnotations({ layout }, { ...span, ...invalid }, words))
  }
  assert.throws(() => changeAnnotations({ layout }, span, []))
})

test('repeated text uses exact offsets, immutable anchors and revision-checked updates', () => {
  const span = { ...base, source: 'text', i: 0, start: 16, end: 20, quote: 'bank' }
  const annotations = changeAnnotations({ layout }, span)
  const [a] = annotations
  assert.equal(a.textStart, 16)
  const edited = changeAnnotations({ layout, annotations }, { ...a, quote: 'other', start: 0, color: 'pink', comment: '' })
  assert.deepEqual(edited[0], { ...a, revision: 2, comment: '', color: 'pink' })
  assert.throws(() => changeAnnotations({ layout, annotations: edited }, { ...a, remove: true }), /已变化/)
  assert.deepEqual(changeAnnotations({ layout, annotations: edited }, { ...edited[0], remove: true }), [])
  for (const invalid of [{ i: -1 }, { end: 21 }, { i: .5 }, { quote: 'Bank' }, { quote: '' }]) {
    assert.throws(() => changeAnnotations({ layout }, { ...span, ...invalid }))
  }
})

test('exports safely cite annotations, keep transcript private and never guess a stale match', () => {
  const payload = '</mark><script>bad()</script> [x](https://bad.example)'
  const doc = { paper: { title: 'Example', pages: [{ number: 1, text: row.text }] }, layout,
    guide: { sections: [], questions: [] }, notes: [{ question: '原始对话', body: '手记' }],
    annotations: [{ ...base, i: 0, textStart: 16, quote: 'bank', comment: payload }] }
  for (const render of [renderMarkdown, renderHtml]) {
    const text = render(doc)
    assert.match(text, /划词批注/)
    assert.match(text, /绿色高亮/)
    assert.match(text, /第 1 页/)
    assert.match(text, /&lt;script&gt;bad/)
    assert.doesNotMatch(text, /<script>bad|原始对话/)
  }
  assert.match(renderHtml(doc), /left bank right <mark [^>]+>bank<\/mark>/)
  assert.doesNotMatch(renderMarkdown(doc), /\[x\]\(|https:\/\//)
  doc.annotations[0].textStart = 1
  assert.ok(renderHtml(doc).includes('left bank right bank'))
})

function book(t) {
  const home = mkdtempSync(join(tmpdir(), 'paper-atlas-annotations-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  return session => new Notebook({}, home, session)
}

test('pasted text annotations persist across restarts and paper switches, scoped to this session', async t => {
  const create = book(t)
  const b = create('reader')
  const article = { kind: 'text', data: 'Notes\n\nleft bank right bank', record: false, ai: false }
  await b.open(article)
  const paper = b.doc.paper.id
  const span = { ...base, paper, source: 'text', i: 1, start: 16, end: 20, quote: 'bank' }
  await b.annotate(span)
  const restored = create('reader')
  assert.equal(restored.doc.annotations[0].quote, 'bank')
  for (const name of ['notes.md', 'notes.html']) assert.match(readFileSync(join(b.dir, paper, name), 'utf8'), /观察记录/)
  await restored.open({ ...article, data: 'A new document' })
  assert.equal(restored.doc.annotations, undefined)
  await assert.rejects(restored.annotate(span), /切换/)
  await restored.open(article)
  assert.deepEqual(restored.doc.annotations, b.doc.annotations)
  const other = create('other')
  await other.open(article)
  assert.equal(other.doc.annotations, undefined)
})

test('saving a real PDF annotation uses the cached raster, preserves links and keeps the PDF unchanged', {
  skip: !/-tsv\b/.test(spawnSync('pdftotext', ['-h'], { encoding: 'utf8' }).stderr) ||
    spawnSync('pdftoppm', ['-v']).status !== 0,
}, async t => {
  const create = book(t)
  const b = create('pdf')
  const bytes = readFileSync(new URL('../scripts/fixture/references.pdf', import.meta.url))
  await b.open({ kind: 'pdf', name: 'paper.pdf', data: bytes.toString('base64'), ai: false })
  const paper = b.doc.paper.id
  const { words, anchors } = await b.reading.image({ paper, page: 1 })
  assert.ok(anchors.length > 1)
  const start = words.findIndex(w => w.text === 'monthly')
  await b.annotate({ ...base, paper, source: 'pdf', start, end: start + 6, quote: 'monthly rainfall recorded at both stations.' })
  const reloaded = create('pdf')
  assert.equal(reloaded.doc.annotations[0].boxes.length, 2)
  assert.deepEqual(await reloaded.reading.pdf({ paper, page: 1 }), bytes)
  assert.equal(JSON.stringify(reloaded.doc).includes('"words":'), false)
})

test('a split reference retains both overlapping highlights and paints only its own text run', () => {
  let helpers
  const react = { createElement: (tag, props, text) => ({ tag, props, text }) }
  runInNewContext(readFileSync(new URL('../client/client.annotations.js', import.meta.url), 'utf8'), {
    window: { __ModuleLoader__: { load(m) { helpers = m.factory(() => react) } } },
  })
  const marks = [
    { id: 'first', textStart: 0, quote: 'See Figure', color: 'blue' },
    { id: 'last', textStart: 4, quote: 'Figure 1', color: 'pink' },
  ]
  const nodes = helpers.paint('Figure 1', 4, marks, 'first', s => s)
  assert.equal(nodes.map(n => n.text).join(''), 'Figure 1')
  assert.equal(nodes[0].text, 'Figure')
  assert.match(nodes[0].props.className, /is-target/)
  assert.doesNotMatch(nodes[1].props.className, /is-target/)
  assert.notEqual(nodes[0].props.style.background, nodes[1].props.style.background)
  assert.equal(helpers.paint('.', 12, marks, 'first', s => s), '.')
})
