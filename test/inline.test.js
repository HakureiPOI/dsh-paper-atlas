import test from 'node:test'
import assert from 'node:assert/strict'
import { inlineScripts } from '../lib/inline.js'

function word(text, x, y, h = 10, w = 5) {
  return { text, x, right: x + w, y, bottom: y + h, h }
}

function row(...words) {
  return { words, text: words.map(w => w.text).join(' '),
    x: words[0].x, right: words.at(-1).right, y: words[0].y, bottom: words[0].bottom }
}

test('floating superscripts attach to the matching symbol and preserve the prose line extent', () => {
  const first = row(word('max', 19, 97, 7, 13))
  const second = row(word('2', 47, 97, 7))
  const body = row(word('Take', 0, 100), word('𝑥', 14, 102.5, 5), word('𝑘', 19, 106, 4),
    word('and', 34, 100), word('y', 42, 100), word('i', 47, 106, 7))
  const page = { em: 10, lines: [first, second, body] }
  inlineScripts(page)
  assert.deepEqual(page.lines, [body])
  assert.equal(body.text, 'Take \\(x_{k}^{\\mathrm{max}}\\) and \\(y_{i}^{2}\\)')
  assert.equal(body.words.length, 4)
  assert.equal(body.y, 97)
  assert.equal(body.bottom, 113)
})

test('headings, figures, full-sized characters, footnotes and detached distant marks stay intact', () => {
  const lines = [
    { kind: 'figure', text: '' },
    { kind: 'heading', ...row(word('Prior', 3, 30), word('𝑥', 18, 30), word('2', 23, 27, 7)) },
    row(word('Example', 3, 40), word('A', 24, 40), word('1', 29, 37, 7)),
    row(word('Method', 3, 50), word('𝑥', 24, 50), word('a', 29, 53)),
    row(word('i', 34, 55, 7)), row(word('i', 29, 66, 7)),
  ]
  const original = structuredClone(lines)
  inlineScripts({ em: 10, lines })
  assert.deepEqual(lines, original)
})

test('keeps mathematical alphabets distinct and leaves ambiguous scripts untouched', () => {
  const body = row(word('Let', 0, 50), word('𝔽', 12, 50), word('𝑖', 17, 56, 6), word('𝑥', 27, 50))
  const page = { em: 10, lines: [body, row(word('1', 32, 55, 7)), row(word('2', 32, 56, 7))] }
  inlineScripts(page)
  assert.equal(body.text, 'Let \\(𝔽_{i}\\) 𝑥')
  assert.equal(page.lines.length, 3)
})

test('the rest of an inline relation rejoins the baseline after its stacked scripts', () => {
  const body = row(word('Let', 0, 100), word('𝑥', 14, 102.5, 5), word('𝑘', 19, 106, 4))
  const relation = row(word('=', 36, 100), word('2', 43, 100))
  const page = { em: 10, lines: [row(word('max', 19, 97, 7, 13)), body, relation] }
  inlineScripts(page)
  assert.deepEqual(page.lines, [body])
  assert.equal(body.text, 'Let \\(x_{k}^{\\mathrm{max}}\\) = 2')
  assert.equal(body.right, 48)
})
