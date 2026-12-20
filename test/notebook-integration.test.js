import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Notebook } from '../lib/notebook.js'
import { editLayout } from '../lib/layout-editor.js'
import { renderHtml } from '../lib/export.js'

const poppler = { skip: !spawnSync('pdftotext', ['-h'], { encoding: 'utf8' }).stderr?.includes('-tsv') ||
  spawnSync('pdftoppm', ['-v']).status !== 0 }
const fixture = file => readFileSync(new URL('../scripts/fixture/' + file, import.meta.url), 'base64')

function session(t) {
  const home = mkdtempSync(join(tmpdir(), 'atlas-notebook-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  return () => new Notebook({}, home, 'reader')
}

function edit(book, page, index, operation, fields) {
  return editLayout(book, { paper: book.doc.paper.id, page, index, operation,
    revision: book.doc.layout.edit?.revision ?? null, action: 'layout-edit', ...fields })
}

test('layout edits move annotations, recalculate chapter and glossary progress and preserve newer comments', poppler, async t => {
  const create = session(t)
  const book = create()
  await book.open({ kind: 'pdf', data: fixture('lora.pdf') })
  const { paper: { id: paper }, layout: { pages: [{ rows }] } } = book.doc
  const mark = async (i, quote) => {
    const start = rows[i].text.indexOf(quote)
    await book.annotate({ paper, page: 1, source: 'text', i, quote, start, end: start + quote.length,
      color: 'blue', comment: '' })
  }
  book.doc.translations = { 1: rows.map(row => ({ source: 'en', en: row.text, zh: '译文' })) }
  book.update({ action: 'save-term', paper, en: 'scaling factor', zh: '缩放因子' })
  await mark(4, 'BA. The original')
  await mark(4, 'original matrix')
  await mark(6, 'Calculation')
  const original = book.doc.annotations
  assert.equal(book.view().glossary.conflicts, 1)
  await edit(book, 1, 4, 'split', { at: rows[4].text.indexOf('The original') })
  const state = book.view()
  assert.equal(state.glossary.conflicts, 0)
  assert.equal(state.chapters.find(c => c.title === 'Method').done, 1)
  const [crossing, moved, later] = state.doc.annotations
  assert.equal(crossing.textStart, undefined)
  assert.deepEqual([moved.i, moved.start, moved.textStart, later.i], [5, 4, 4, 7])
  assert.match(renderHtml(state.doc), /The <mark [^>]*>original matrix<\/mark>/)
  await book.annotate({ ...crossing, paper, comment: '保留修改' })
  await book.annotate({ ...later, paper, remove: true })
  await edit(book, 1, 4, 'merge')
  assert.deepEqual(book.doc.annotations[1], original[1])
  const reopened = create()
  await edit(reopened, 1, 4, 'undo')
  await edit(reopened, 1, 4, 'undo')
  assert.deepEqual(reopened.doc.annotations, [{ ...original[0], comment: '保留修改', revision: 2 }, original[1]])
  assert.equal(reopened.view().glossary.conflicts, 1)
  assert.ok(reopened.view().chapters.every(c => c.done === c.total))
})

test('manual roles survive repeated structured imports and undo cannot reintroduce removed source data', poppler, async t => {
  const book = session(t)()
  const input = { kind: 'pdf', data: fixture('technical.pdf') }
  const companion = { format: 'HTML', data: fixture('technical-source.html') }
  await book.open({ ...input, companion })
  const row = () => book.doc.layout.pages[1].rows[0]
  assert.equal(row().level, 2)
  await edit(book, 2, 0, 'role', { kind: 'heading', level: 3 })
  assert.equal(book.doc.layout.structure.counts.heading, 4)
  await book.open({ ...input, companion })
  assert.equal(row().level, 3)
  assert.equal(book.doc.layout.structure.counts.heading, 4)
  await edit(book, 2, 0, 'undo')
  assert.equal(row().level, 2)
  assert.equal(book.doc.layout.structure.counts.heading, 5)
  await edit(book, 2, 9, 'crop', { rect: { x: .2, y: .5, w: .5, h: .25 } })
  await book.open(input)
  await edit(book, 2, 9, 'undo')
  assert.equal(book.doc.layout.structure, undefined)
  assert.equal(book.doc.layout.pages[1].rows[9].structured, undefined)
  assert.doesNotMatch(renderHtml(book.doc), /<table><tbody>/)
})
