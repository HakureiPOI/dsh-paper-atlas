import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { Notebook } from '../lib/notebook.js'
import { editLayout } from '../lib/layout-editor.js'
import { extractRegion, rectangle, splitRegions } from '../lib/layout-selection.js'

const poppler = { skip: !spawnSync('pdftotext', ['-h'], { encoding: 'utf8' }).stderr?.includes('-tsv') ||
  spawnSync('pdftoppm', ['-v']).status !== 0 }
const file = readFileSync(new URL('../scripts/fixture/lora.pdf', import.meta.url))
const pdf = { kind: 'pdf', data: file.toString('base64') }
const rect = { x: .04, y: .34, w: .88, h: .031 }

async function open(t) {
  const home = mkdtempSync(join(tmpdir(), 'atlas-layout-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const book = new Notebook({}, home, 'editor')
  await book.open(pdf)
  book.doc.translated = true
  book.doc.translations = { 1: book.doc.layout.pages[0].rows.map((row, i) => ({
    source: 'en', en: row.text, zh: row.crop ? row.text : '译文' + i,
  })) }
  book.commit()
  return { home, book, dir: join(book.dir, book.doc.paper.id) }
}

function edit(book, operation, index, fields = {}) {
  return editLayout(book, { action: 'layout-edit', paper: book.doc.paper.id, page: 1,
    revision: book.doc.layout.edit?.revision ?? null, operation, index, ...fields })
}

test('rectangle bounds and selection use word centres from the physical page', () => {
  for (const invalid of [null, {}, { ...rect, x: -1 }, { ...rect, w: 1 }, { ...rect, h: 0 },
    { ...rect, y: '0' }, { ...rect, w: NaN }, { ...rect, x: Infinity }]) {
    assert.throws(() => rectangle(invalid), /框选/)
  }
  const tsv = [
    [1, 0, 0, 0, 100, 100, 'page'], [3, 0, 0, 0, 100, 100, 'flow'],
    [5, 1, 0, 10, 30, 5, 'over-'], [5, 2, 0, 20, 30, 5, 'lap'], [5, 3, 60, 20, 30, 5, 'column'],
  ].map(([type, line, x, y, w, h, text]) => [type, 1, 0, 1, line, 0, x, y, w, h, 100, text].join('\t')).join('\n')
  const row = extractRegion(tsv, { x: 0, y: 0, w: .5, h: .3 })
  assert.equal(row.text, 'overlap')
  assert.equal(row.boxes.length, 2)
  const [a, b] = splitRegions(tsv, row, 4)
  assert.deepEqual([...a, ...b], row.boxes)
  assert.throws(() => extractRegion(tsv, rect), /OCR/)
  assert.throws(() => splitRegions(tsv, { ...row, text: 'mismatch' }, 3), /无法对齐/)
})

test('split and merge shift the exact pairs and internal anchors, then undo across reopens', poppler, async t => {
  const { book, home, dir } = await open(t)
  const row = book.doc.layout.pages[0].rows[4]
  const at = row.text.indexOf('The original')
  const start = row.text.indexOf('original')
  book.doc.layout.pdfLinks = [
    { from: '1-4', start, end: start + 8, label: 'original', page: 1 },
    { from: '1-6', start: 0, end: 11, label: 'Calculation', page: 1 },
  ]
  const old = structuredClone(book.doc)
  const links = book.links(book.doc)
  await book.reading.image({ paper: old.paper.id, page: 1 })
  assert.ok(book.reading.images.size)
  await edit(book, 'split', 4, { at })
  assert.ok(!book.reading.images.size)
  assert.notEqual(book.links(book.doc), links)
  assert.equal(book.doc.translated, undefined)
  assert.deepEqual(book.doc.translations[1].slice(4, 6), [null, null])
  assert.deepEqual(book.doc.translations[1].slice(6), old.translations[1].slice(5))
  assert.deepEqual(book.doc.layout.pdfLinks.map(l => [l.from, l.start]), [['1-5', 4], ['1-7', 0]])
  const [a, b] = book.doc.layout.pages[0].rows.slice(4, 6)
  assert.equal(a.text + ' ' + b.text, row.text)
  assert.equal(a.boxes.length, 1)
  assert.equal(b.boxes.length, 3)
  assert.ok(a.boxes[0].x + a.boxes[0].w < b.boxes[0].x)
  assert.equal(book.view().doc.layoutHistory, undefined)
  assert.match(book.doc.paper.pages[0].text, /BA\.\n\nThe original/)
  await edit(book, 'merge', 4)
  assert.equal(book.doc.layout.pages[0].rows[4].text, row.text)
  assert.deepEqual(book.doc.layout.pdfLinks, old.layout.pdfLinks)
  await edit(book, 'undo', 4)
  assert.equal(book.doc.layout.pages[0].rows[5].text, b.text)
  book.update({ action: 'save', paper: old.paper.id, title: '后来写的', body: '独立笔记', page: 1 })
  book.doc.translations[1][7].zh = '新译文'
  book.commit()
  writeFileSync(join(dir, 'notes.md'), '外部编辑')
  const again = new Notebook({}, home, 'editor')
  await edit(again, 'undo', 4)
  assert.equal(again.doc.notes[0].body, '独立笔记')
  assert.equal(again.doc.translated, true)
  assert.deepEqual(again.doc.layout.pages, old.layout.pages)
  assert.equal(again.doc.translations[1][6].zh, '新译文')
  assert.deepEqual(again.doc.translations[1][4], old.translations[1][4])
  assert.equal(readFileSync(join(dir, 'notes.md'), 'utf8'), '外部编辑')
  assert.deepEqual(readFileSync(join(dir, 'source.pdf')), file)
  await assert.rejects(edit(again, 'undo', 4), /没有可撤销/)
})

test('selection preview is read-only and cannot substitute client text, stale rows or forged boxes', poppler, async t => {
  const { book } = await open(t)
  const old = structuredClone(book.doc)
  const preview = await edit(book, 'replace', 4, { rect, action: 'layout-preview' })
  assert.match(preview.text, /^Ignoring the scaling .* W0$/)
  assert.equal(preview.boxes.length, 1)
  await assert.rejects(edit(book, 'replace', 4, { rect, preview: '随意修改' }), /重新预览/)
  await assert.rejects(edit(book, 'replace', 4, { rect: { ...rect, y: .005, h: .003 } }), /没有可提取/)
  assert.deepEqual(book.doc, old)
  await edit(book, 'replace', 4, { rect, preview: preview.text, boxes: [], source: 'zh' })
  assert.equal(book.doc.layout.pages[0].rows[4].source, 'en')
  assert.deepEqual(book.doc.layout.pages[0].rows[4].boxes, preview.boxes)
  assert.ok(!book.doc.paper.pages[0].text.includes('For rank r'))
  assert.ok(book.doc.layout.characters < old.layout.characters)
  assert.equal(book.doc.translations[1][4], null)
  await assert.rejects(edit(book, 'undo', 4, { revision: null }), /已变化/)
  await edit(book, 'undo', 4)
  assert.deepEqual(book.doc.paper, old.paper)
  assert.deepEqual(book.doc.translations, old.translations)
})

test('roles, outline and figure edits persist by paper and reuse matching translations', poppler, async t => {
  const { book, dir } = await open(t)
  const old = structuredClone(book.doc)
  await edit(book, 'role', 3, { kind: 'heading', level: 3 })
  assert.match(readFileSync(join(dir, 'notes.html'), 'utf8'), /href="#part-1-3" data-level="3"/)
  assert.equal(book.doc.translated, true)
  assert.deepEqual(book.doc.translations, old.translations)
  await edit(book, 'role', 3, { kind: 'meta' })
  assert.equal(book.doc.layout.pages[0].rows[3].level, undefined)
  assert.equal(book.doc.translations[1][3], null)
  await edit(book, 'undo', 3)
  const crop = { x: .2, y: .46, w: .5, h: .18 }
  await edit(book, 'crop', 5, { rect: crop })
  const figures = await book.reading.figures({ paper: book.doc.paper.id })
  const png = Buffer.from(figures['1:5'].split(',')[1], 'base64')
  assert.ok(Math.abs(png.readUInt32BE(16) - 704) < 2)
  await book.open({ kind: 'text', data: '另一篇论文\n正文' })
  await assert.rejects(edit(book, 'undo', 5), /需要已识别/)
  assert.equal(book.doc.layout.edit, undefined)
  await book.open(pdf)
  assert.deepEqual(book.doc.layout.pages[0].rows[5].boxes, [crop])
  assert.equal(book.doc.layout.pages[0].rows[3].level, 3)
  await edit(book, 'undo', 5)
  await edit(book, 'undo', 3)
  assert.deepEqual(book.doc.layout.pages, old.layout.pages)
})

test('reject malformed edits, competing translation and layout changes during a PDF read', poppler, async t => {
  const { book } = await open(t)
  const prior = structuredClone(book.doc)
  await assert.rejects(edit(book, 'merge', 4), /相邻/)
  await assert.rejects(edit(book, 'role', 1, { kind: 'heading', level: 4 }), /层级/)
  await assert.rejects(edit(book, 'role', 1, { kind: 'figure' }), /层级/)
  await assert.rejects(edit(book, 'role', 1.5, { kind: 'body' }), /选择段落/)
  await assert.rejects(edit(book, 'crop', 3, { rect }), /原图/)
  await assert.rejects(edit(book, 'crop', 5, { rect: { ...rect, x: .8 } }), /框选/)
  await assert.rejects(edit(book, 'split', 3, { at: 0 }), /中间/)
  await assert.rejects(edit(book, 'merge', 1, { paper: 'other' }), /切换/)
  const read = book.reading.pdf.bind(book.reading)
  const wait = Promise.withResolvers()
  book.reading.pdf = async input => { await wait.promise; return read(input) }
  const split = edit(book, 'split', 4, { at: 9 })
  await assert.rejects(edit(book, 'merge', 1), /上一次/)
  book.reading.article = new AbortController()
  wait.resolve()
  await assert.rejects(split, /暂停翻译/)
  await assert.rejects(edit(book, 'merge', 1), /暂停翻译/)
  assert.deepEqual(book.doc, prior)
  book.reading.stopTranslation()
  await edit(book, 'merge', 1)
  assert.equal(book.reading.progress, null)
})

test('browser positions after a split or merge continue to identify unaffected rows', () => {
  let module
  runInNewContext(readFileSync(new URL('../client/client.layout.js', import.meta.url), 'utf8'), {
    window: { __ModuleLoader__: { load(chunk) { module = chunk.factory(() => ({})) } } },
  })
  const edit = { page: 1, index: 2, removed: 1, added: 2 }
  const mark = { number: 1, i: 3, mode: 'pair' }
  const next = module.reposition(edit, mark)
  assert.equal(next.i, 4)
  assert.equal(next.mode, 'pair')
  assert.equal(module.reposition({ ...edit, removed: 2, added: 1 }, next).i, 3)
  assert.equal(module.reposition({ ...edit, removed: 2, added: 1 }, mark).i, 2)
  assert.equal(module.reposition({ ...edit, page: 2 }, mark), mark)
})

test('the undo log is bounded and a refused commit keeps the prior in-memory layout', poppler, async t => {
  const { book } = await open(t)
  const before = book.doc
  const fail = t.mock.method(book, 'commit', () => { throw new Error('无法写入状态') })
  await assert.rejects(edit(book, 'role', 1, { kind: 'body' }), /无法写入状态/)
  assert.equal(book.doc, before)
  assert.equal(book.doc.layout.edit, undefined)
  fail.mock.restore()
  for (let i = 0; i < 42; i++) {
    await edit(book, 'role', 1, { kind: 'heading', level: 2 + i % 2 })
  }
  assert.equal(book.doc.layoutHistory.length, 40)
  assert.equal(book.doc.layoutHistory[0].before[0].level, 3)
  assert.equal(book.view().doc.layoutHistory, undefined)
})
