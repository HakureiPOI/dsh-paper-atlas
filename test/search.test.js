import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
let api
runInNewContext(readFileSync(new URL('../client/client.search.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(mod) { api = mod.factory(() => ({})) } } },
})
const book = api.index([
  { id: '1-0', row: { source: 'en', text: '1 Rain', kind: 'heading' } },
  { id: '1-1', row: { source: 'en', text: '⛰️ Rain at the ofﬁce, rain again.', kind: 'body' }, pair: { zh: '办公室的降雨' } },
  { id: '2-0', row: { source: 'zh', text: '表 1：降雨', kind: 'caption' }, pair: { en: 'Table 1: Rain' } },
  { id: '2-1', row: { text: 'rain = r + t', kind: 'equation' } },
])
const search = (s, scope = 'all', kind = 'all') => api.scan(book, s, scope, kind)
test('structured source and PDF text share a single hit with independent offsets', () => {
  const book = api.index([{ id: '1-1', row: { source: 'en', kind: 'figure', text: '87 mm',
    structured: { text: 'North\t120\t87 mm' } } }])
  const results = api.scan(book, '87 mm', 'source', 'technical')
  assert.equal(results.size, 1)
  assert.deepEqual(Array.from(results.get('1-1').parts, p => [p.field, ...p.marks[0]]),
    [['source', 0, 5], ['structure', 10, 15]])
  assert.equal(api.scan(book, '87 mm', 'translation', 'all').size, 0)
})
test('mixed-language search keeps original and translation in a single result per row', () => {
  assert.equal(search('rain').size, 4)
  assert.equal(search('rain', 'translation').size, 1)
  assert.equal(search('降雨', 'source').size, 1)
  assert.equal(search('RAIN', 'all', 'technical').size, 1)
  assert.equal(search('Rain', 'all', 'caption').get('2-0').heading, '1 Rain')
  assert.equal(search('    ').size, 0)
})
test('search spans refer to actual source text after ligatures and space removal', () => {
  function strings(query, id) {
    const { text, marks } = search(query).get(id).parts[0]
    return Array.from(marks, ([a, b]) => text.slice(a, b))
  }
  assert.deepEqual(strings('at the office', '1-1'), ['at the ofﬁce'])
  assert.deepEqual(strings('rain', '1-1'), ['Rain', 'rain'])
  assert.deepEqual(strings('ＲＡＩＮ = r+t', '2-1'), ['rain = r + t'])
  assert.equal(search('r.*n').size, 0)
})
test('duplicate matches are bounded within dense text', () => {
  const rows = api.index([{ id: '2-4', row: { text: 'A'.repeat(5000) } }])
  assert.equal(api.scan(rows, 'A', 'all', 'all').get('2-4').parts[0].marks.length, 100)
})
