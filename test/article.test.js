import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareArticle } from '../lib/article.js'
import { articleMath, mathHtml, mathParts } from '../lib/math.js'

async function prepare(...lines) {
  const doc = { paper: { title: 'Rainfall', pages: [{ number: 1, text: lines.join('\n') }] } }
  await prepareArticle(doc)
  return doc
}

test('pasted Markdown preserves notation, code indentation and heading boundaries', async () => {
  const doc = await prepare('# Rainfall', '## Measures', 'We calculate $x_i$ using the given weights.',
    '$$', '\\frac{a}{b}', '$$', '~~~pseudocode', 'Input: x', '  if x', '', '    return x', '~~~',
    '\x60\x60\x60js', '# Not a heading', '  let y = x;', '\x60\x60\x60', '~~~math', 'a^2+b^2', '~~~',
    '<days> ::= <day>', '  | <day> <days>', '', '### Rain', '\\[x^2\\]')
  const rows = doc.layout.pages[0].rows
  assert.deepEqual(rows.map(r => r.kind), ['title', 'heading', 'body', 'equation', 'algorithm', 'code', 'equation', 'formal', 'heading', 'equation'])
  assert.equal(rows[4].text, 'Input: x\n  if x\n\n    return x')
  assert.equal(rows[5].text, '# Not a heading\n  let y = x;')
  assert.equal(rows[7].text, '<days> ::= <day>\n  | <day> <days>')
  assert.equal(rows[8].level, 2)
  assert.equal(doc.layout.characters, [0, 1, 2, 8].map(i => rows[i].text).join('\n').length)
  doc.translations = { 1: [null, null, { zh: '通过权重计算 $x_i$。' }] }
  const math = articleMath(doc)
  assert.match(math[rows[2].text][1].html, /<msub>/)
  assert.match(math[doc.translations[1][2].zh][1].html, /<msub>/)
  assert.match(math[rows[3].text][0].html, /<mfrac>/)
  assert.match(math[rows[6].text][0].html, /<msup>/)
  assert.match(math[rows[9].text][0].html, /display="block"/)
  assert.equal(math[rows[5].text], undefined)
})

test('unsupported math remains text and arbitrary markup is never treated as MathML', () => {
  for (const value of ['x^{', '\\unknown{2}', '\\href{https://example.org}{x}', '\\color{red}{x}',
    '\\htmlClass{x}{y}', '\\newcommand{a}{b}', '2'.repeat(4097)]) assert.equal(mathHtml(value), null)
  for (const value of ['Costs $5 or $10', 'abc \\$5 and \\$7', 'A $\\unknown{2}$', '<div>demo</div>']) {
    assert.deepEqual(mathParts(value), [{ text: value }])
  }
  assert.doesNotMatch(mathHtml('\\text{<img src=x>}') || '', /<img/)
  assert.doesNotMatch(mathHtml('\\text{</math><script>hello</script>}') || '', /<script/)
})

test('old page anchors are preserved if stored PDF bytes are temporarily missing', async () => {
  const doc = { paper: { pdf: true, pages: [], pageCount: 1 }, layout: { schema: 1, geometry: true, pages: [] }, translated: true }
  const prior = structuredClone(doc)
  await prepareArticle(doc)
  assert.deepEqual(doc, prior)
})
