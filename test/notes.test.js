import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

function drafts(storage = new Map()) {
  let api
  const listeners = new Map()
  runInNewContext(readFileSync(new URL('../client/client.notes.js', import.meta.url), 'utf8'), {
    window: {
      __ModuleLoader__: { load(module) { api = module.factory(() => ({})) } },
      addEventListener(name, fn) { listeners.set(name, fn) },
      removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name) },
    },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  })
  return { ...api, listeners }
}

test('unsaved edits survive returning to the same paper without caching the original conversation', () => {
  const storage = new Map()
  const a = drafts(storage)
  const key = a.draftKey('s1', 'paper1')
  const draft = { id: 'note', kind: 'idea', title: '提问', body: '还在写', page: 3 }
  assert.equal(a.readDraft(key), null)
  assert.ok(a.writeDraft(key, { ...draft, answer: '原始答复', question: '未编辑的原始提问', extra: '其他元数据' }))
  assert.deepEqual(JSON.parse(storage.get(key)), draft)
  const b = drafts(storage)
  assert.equal(b.readDraft(b.draftKey('s1', 'paper2')), null)
  assert.equal(b.readDraft(b.draftKey('s2', 'paper1')), null)
  assert.deepEqual(JSON.parse(JSON.stringify(b.readDraft(key))), draft)
  assert.ok(b.listeners.has('beforeunload'))
  b.clearDraft(key)
  assert.ok(!b.listeners.has('beforeunload'))
  assert.equal(storage.size, 0)
  assert.equal(b.readDraft(key), null)
})

test('full browser storage keeps edits in memory and protects any remaining draft', () => {
  const storage = new Map([['bad', '{oops']])
  storage.set = () => { throw new Error('full') }
  const a = drafts(storage)
  assert.equal(a.readDraft('bad'), null)
  for (const key of ['a', 'b']) {
    assert.equal(a.writeDraft(key, { title: key, body: '未保存', kind: 'personal' }), false)
    assert.equal(a.readDraft(key).title, key)
  }
  a.clearDraft('a')
  assert.equal(a.readDraft('a'), null)
  assert.ok(a.listeners.has('beforeunload'))
  a.clearDraft('b')
  assert.ok(!a.listeners.has('beforeunload'))
})

test('share controls exclude automatic notes by default and count provenance regardless of manual edits', () => {
  const { defaults, counts } = drafts()
  assert.equal(defaults.scope, 'without-discussion')
  assert.equal(defaults.includeTranscript, false)
  const values = counts({
    notes: [{ origin: 'manual' }, { edited: true, fallback: true }, { origin: 'manual', turn: 0 }, { question: '讨论' }, {}],
    annotations: [{ comment: '手写' }, { comment: '' }],
  })
  assert.deepEqual({ ...values }, { automatic: 3, extracts: 1, personal: 1, comments: 1 })
})

test('excerpt jumps prefer original offsets after row splits and reject ambiguous fallback matches', () => {
  const { resolve, anchor } = drafts()
  const rows = [{ text: 'First paragraph.' }, { text: 'A second sentence. A second sentence.' }]
  const pick = anchor(1, rows[1], 'second sentence.', rows[1].text.lastIndexOf('second'))
  assert.equal(pick.start, 21)
  const saved = { ...pick, offset: 'Firstparagraph.Asecondsentence.A'.length }
  const direct = resolve(rows, saved)
  assert.equal(direct.i, 1)
  assert.deepEqual([...direct.excerpt.marks[0]], [21, 37])
  const split = [rows[0], { text: 'A second sentence.' }, { text: 'A second' }, { text: 'sentence.' }]
  const start = resolve(split, saved)
  assert.equal(start.i, 2)
  assert.deepEqual([...start.excerpt.marks[0]], [2, 8])
  assert.equal(resolve([{ text: 'new text' }, ...split], saved), null)
  assert.equal(resolve([], saved), null)
  assert.equal(resolve([{ text: 'now only one second sentence.' }], saved).i, 0)
})

test('table values and captions preserve different source offsets', () => {
  const { resolve, anchor } = drafts()
  const table = { text: 'Table 1', structured: { text: 'Station\tMaximum\nNorth\t87 mm' } }
  const pick = anchor(3, table, '87 mm')
  assert.ok(pick.structure)
  assert.equal(pick.start, table.structured.text.indexOf('87 mm'))
  assert.equal(anchor(3, table, 'Table 1').structure, false)
  const relocated = resolve([{ text: '87 mm' }, table], pick)
  assert.equal(relocated.i, 1)
  assert.equal(relocated.excerpt.marks[0][0], pick.start)
  const crop = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 }
  assert.equal(resolve([table, { crop }], { i: 0, crop }).i, 1)
})
