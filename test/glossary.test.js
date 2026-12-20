import assert from 'node:assert/strict'
import test from 'node:test'
import { editTerm, termMatcher } from '../lib/glossary.js'
import { glossaryFor } from '../lib/translation.js'

test('approved pairs are reversible and duplicates, markers and stale edits are rejected', () => {
  const doc = {}
  editTerm(doc, { en: ' LoRA ', zh: '低秩适配' })
  const [{ id, revision }] = doc.terms
  assert.throws(() => editTerm(doc, { en: 'lora', zh: '示例' }))
  assert.throws(() => editTerm(doc, { en: 'another', zh: '低秩适配' }))
  assert.throws(() => editTerm(doc, { en: 'a⟦PA0⟧', zh: '示例' }))
  assert.throws(() => editTerm(doc, { en: 'a'.repeat(81), zh: '示例' }))
  editTerm(doc, { id, revision, en: 'LoRA', zh: 'LoRA' })
  assert.equal(doc.terms[0].zh, 'LoRA')
  assert.throws(() => editTerm(doc, { id, revision, en: 'LoRA', zh: '过期' }))
  assert.throws(() => editTerm(doc, { id, revision, action: 'remove-term' }))
  editTerm(doc, { id, revision: doc.terms[0].revision, action: 'remove-term' })
  assert.throws(() => editTerm(doc, { id, en: 'LoRA', zh: '新版' }))
  assert.deepEqual(doc.terms, [])
})

test('longest terms win, escaped symbols, case, word boundaries and opaque markers survive', () => {
  const match = termMatcher([
    { en: 'matrix', zh: '矩阵' }, { en: 'Matrix product', zh: '矩阵乘积' },
    { en: 'US', zh: '美国' }, { en: 'C++', zh: '语言' }, { en: 'PA0', zh: '编号' },
  ])
  assert.deepEqual(match('us US C++ matrixes Matrix Product ⟦PA0⟧', 'en').map(t => t.term.zh), ['美国', '语言', '矩阵乘积'])
  assert.deepEqual(match('计算矩阵乘积和矩阵', 'zh').map(t => t.term.en), ['Matrix product', 'matrix'])
})

test('article candidates come from visible prose and verified pairs, never diagrams or formulas', () => {
  const rows = [
    { text: 'Low-Rank Adaptation (LoRA). LoRA uses $IGNORE + IGNORE$.' },
    { text: 'GPU GPU', kind: 'figure' }, { text: '代码（CODE）', kind: 'code' },
    { text: '低秩适配（LoRA）' }, { text: 'We learn the weights.' },
    { text: 'We train a matrix.', kind: 'body' },
  ]
  const pair = { en: rows[4].text, source: 'en', zh: '我们学习权重。' }
  const doc = {
    layout: { pages: [{ number: 3, rows }] }, translations: { 3: { 4: pair } },
    learnedTerms: [{ en: 'weights', zh: '权重' }, { en: 'train', zh: '学习' }],
  }
  const { suggestions } = glossaryFor(doc)
  assert.deepEqual(suggestions.map(t => t.en), ['LoRA', 'weights'])
  assert.equal(suggestions[0].expansion, 'Low-Rank Adaptation')
  assert.equal(suggestions[0].zh, '低秩适配')
  assert.equal(suggestions[0].page, 3)
  assert.equal(suggestions[1].learned, true)
})

test('ordinary recurring noun phrases can be selected before translation', () => {
  const rows = ['We use gradient descent.', 'Gradient descent works.', 'Apply gradient descent.'].map(text => ({ text }))
  const { suggestions } = glossaryFor({ layout: { pages: [{ number: 1, rows }] } })
  assert.deepEqual(suggestions.map(t => [t.en, t.count]), [['gradient descent', 3]])
})

test('part of a longer expression cannot satisfy an independent term in the same sentence', () => {
  const text = 'matrix product and matrix.'
  const doc = {
    layout: { pages: [{ number: 1, rows: [{ text }] }] },
    translations: { 1: [{ source: 'en', en: text, zh: '矩阵乘积和数组。' }] },
  }
  editTerm(doc, { en: 'matrix', zh: '矩阵' })
  editTerm(doc, { en: 'matrix product', zh: '矩阵乘积' })
  assert.deepEqual(glossaryFor(doc).approved.map(t => t.missing), [1, 0])
  doc.translations[1][0].zh = '矩阵乘积和矩阵。'
  assert.equal(glossaryFor(doc).conflicts, 0)
})
