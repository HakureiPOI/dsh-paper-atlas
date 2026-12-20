import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Notebook } from '../lib/notebook.js'
import { renderHtml, renderMarkdown } from '../lib/export.js'

function contents() {
  return {
    paper: { title: '保密论文', source: '内部来源', pages: [{ number: 1, text: '原始论文文字' }] },
    guide: { overview: '自动导读', sections: [], questions: [] },
    notes: [
      { title: '手写标题', body: '手写正文', origin: 'manual', kind: 'discussion', edited: true },
      { title: '早期笔记', body: '旧副本', edited: true },
      { title: '手工摘录', body: '截取正文', page: 1 },
      { title: '编辑过的自动笔记', body: '讨论结论', seq: 8, edited: true, origin: 'manual' },
      { title: '问答标题', body: '问答内容', fallback: true, question: '问答提问', answer: '问答回答' },
    ],
    annotations: [{ quote: '划词原文', comment: '手写评论</title><script>恶意内容</script>' }],
  }
}

for (const render of [renderHtml, renderMarkdown]) {
  test(render.name + ' keeps user-selected categories independent of automatic provenance', () => {
    const doc = contents()
    const text = render(doc, { scope: 'without-discussion', includeTranscript: true })
    for (const s of ['手写标题', '手写正文', '早期笔记', '截取正文', '手写评论', '自动导读']) assert.ok(text.includes(s), s)
    assert.doesNotMatch(text, /问答|编辑过的自动笔记|讨论结论/)
    assert.match(render(doc, { scope: 'full', includeTranscript: true }), /问答回答/)
    assert.match(render(doc), /问答内容/)
    assert.throws(() => render(doc, { scope: 'bad' }), /范围/)
  })

  test(render.name + ' shares only explicitly hand-written fields, even with conflicting image and transcript flags', () => {
    const doc = contents()
    const text = render(doc, { scope: 'handwritten', includeTranscript: true, pageImages: { 1: '图片' }, figureImages: { 1: '图片' } })
    for (const s of ['手写标题', '手写正文', '手写评论']) assert.ok(text.includes(s), s)
    assert.doesNotMatch(text, /保密论文|内部来源|原始论文|自动导读|早期笔记|旧副本|手工摘录|截取正文|自动笔记|讨论结论|问答|划词原文|图片|<script>/)
    assert.throws(() => render({ ...doc, notes: [], annotations: [] }, { scope: 'handwritten' }), /没有可导出/)
  })
}

test('only notes made from a blank editor acquire hand-written provenance and it survives editing', async t => {
  const home = mkdtempSync(join(tmpdir(), 'atlas-sharing-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const book = new Notebook({}, home, 'reader')
  await book.open({ kind: 'text', data: '文章标题\n测试内容', record: true })
  const paper = book.doc.paper.id
  const save = data => book.update({ action: 'save', paper, title: '个人标题', body: '独立观点', kind: 'personal', ...data })
  save({ origin: 'manual' })
  save({ id: book.doc.notes[0].id, body: '调整后的观点' })
  save({ page: 1, origin: 'manual' })
  save({ title: '旧版笔记' })
  save({ id: book.doc.notes[2].id, origin: 'manual' })
  book.capture({ turn: 1, seq: 1, question: '测试问题', answer: '讨论内容' })
  save({ id: book.doc.notes[3].id, origin: 'manual', title: '仍为讨论' })
  const saved = new Notebook({}, home, 'reader').doc
  assert.deepEqual(saved.notes.map(n => n.origin), ['manual', undefined, undefined, undefined])
  assert.match(renderMarkdown(saved, { scope: 'handwritten' }), /调整后的观点/)
  assert.doesNotMatch(renderMarkdown(saved, { scope: 'without-discussion' }), /仍为讨论/)
  assert.match(readFileSync(join(book.dir, paper, 'notes.md'), 'utf8'), /仍为讨论/)
})

test('the server verifies original row offsets and preserves the anchor after editing and reopening', async t => {
  const home = mkdtempSync(join(tmpdir(), 'atlas-anchored-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const book = new Notebook({}, home, 'reader')
  await book.open({ kind: 'text', data: '# Title\n\nThe text on line one.\n\nThe same phrase occurs here.' })
  const paper = book.doc.paper.id
  const save = data => book.update({ action: 'save', paper, page: 1, title: 'Excerpt', body: 'phrase', kind: 'personal', ...data })
  const anchor = { i: 2, quote: 'phrase', start: 9, offset: 0 }
  save({ anchor })
  save({ id: book.doc.notes[0].id, body: 'modified', anchor: { i: 1, quote: 'The', start: 0 } })
  save({ anchor: { ...anchor, start: 1 } })
  const [note, invalid] = new Notebook({}, home, 'reader').doc.notes
  assert.equal(note.anchor.i, 2)
  assert.equal(note.anchor.quote, 'phrase')
  assert.equal(note.anchor.offset, 'TitleThetextonlineone.Thesame'.length)
  assert.equal(note.body, 'modified')
  assert.equal(invalid.anchor, undefined)
})
