import assert from 'node:assert/strict'
import test from 'node:test'
import { detectTechnical, needsTechnicalPreview, technicalAnchor } from '../lib/technical.js'

const line = (x, y, text, width, h = 10) => ({ x, y, right: x + width, bottom: y + h, h, text })
const pageOf = (lines, split = null) => ({ width: 600, top: 24, end: 776, em: 10, lines, split })
const helpers = {
  mid: l => (l.y + l.bottom) / 2,
  side: (p, l) => !p.split ? 0 : l.right <= p.split ? -1 : l.x >= p.split ? 1 : 0,
  lane: (p, c) => ({ x: c === 1 ? p.split : 0, right: c === -1 ? p.split : p.width }),
  bounds: lines => ({
    x: Math.min(...lines.map(l => l.x)), y: Math.min(...lines.map(l => l.y)),
    right: Math.max(...lines.map(l => l.right)), bottom: Math.max(...lines.map(l => l.bottom)),
  }),
}

test('one fraction keeps limits, detached tag and denominator without including the surrounding prose', () => {
  const before = line(40, 86, 'Here is the weighted mean.', 138)
  const after = line(40, 163, 'The denominator must be positive.', 230)
  const page = pageOf([
    before, line(250, 100, 'n', 5, 6), line(239, 107, '∑ wᵢ xᵢ', 58), line(239, 117, 'i=1', 20, 6),
    line(155, 120, 'μ =', 24), line(510, 120, '(1)', 18),
    line(250, 132, 'n', 5, 6), line(239, 139, '∑ wᵢ', 45), line(239, 150, 'i=1', 20, 6), after,
  ])
  assert.ok(needsTechnicalPreview(page))
  detectTechnical(page, null, helpers)
  assert.equal(page.lines.length, 3)
  const [first, eq, last] = page.lines
  assert.equal(first, before)
  assert.equal(last, after)
  assert.equal(eq.kind, 'equation')
  assert.match(eq.text, /∑ wᵢ xᵢ.*μ = \(1\).*∑ wᵢ.*i=1/s)
  assert.ok(eq.x <= 155 && eq.right >= 528 && eq.y <= 100 && eq.bottom >= 156)
  assert.ok(eq.y >= before.bottom && eq.bottom <= after.y)
})

test('numbered pseudocode keeps nested indentation and ruling lines inside the correct column', () => {
  const neighbor = line(322, 110, 'This sentence runs down the other column.', 215)
  const page = pageOf([
    line(42, 80, 'The algorithm below describes the procedure.', 230),
    line(42, 105, 'Algorithm 1 Weighted mean', 194), line(64, 123, 'Input: X, W', 80),
    line(42, 137, '1:', 10), line(64, 137, 'for each x in X do', 110),
    line(42, 151, '2:', 10), line(82, 151, 'sum ← sum + w · x', 102),
    line(42, 165, '3:', 10), line(64, 165, 'end for', 42),
    neighbor, line(42, 188, 'The result is a positive value.', 183),
  ], 300)
  assert.ok(technicalAnchor(page.lines[1]))
  detectTechnical(page, {}, { ...helpers, ink: (p, band) => {
    assert.ok(band.y >= 90 && band.bottom <= 188 && band.right === 300)
    return { x: 38, y: 96, right: 287, bottom: 183 }
  } })
  const [algo] = page.lines.filter(l => l.kind)
  assert.equal(algo.kind, 'algorithm')
  assert.match(algo.text, /^Algorithm 1.*\n\s*Input: X, W\n1: for each x in X do\n2: {4}sum ←.*\n3: end for$/)
  assert.ok(algo.x <= 38 && algo.y <= 96 && algo.right >= 287 && algo.right < 300 && algo.bottom >= 183)
  assert.ok(page.lines.includes(neighbor))
  assert.equal(page.lines.length, 4)
})

test('a wrapped input between numbered statements stays with its label and surrounding steps', () => {
  const after = line(48, 196, 'The preceding example uses measurements in millimetres.', 271)
  const page = pageOf([
    line(48, 90, 'Algorithm 2 Rain gauge', 130),
    line(50, 108, '1: Input: a list of daily precipitation readings,', 240),
    line(68, 120, 'one for each location in the sample', 165),
    line(50, 132, '2: Output: total rainfall', 130),
    line(50, 144, '3: total ← sum(readings)', 161),
    line(50, 156, '4: return total', 86), after,
  ])
  detectTechnical(page, null, helpers)
  assert.equal(page.lines.length, 2)
  const [algo, body] = page.lines
  assert.equal(algo.kind, 'algorithm')
  assert.match(algo.text, /^Algorithm 2.*\n1: Input:.*\n +one for each.*\n2: Output:.*\n3: total.*\n4: return total$/)
  assert.equal(body, after)
})

test('a quantified expression that wraps within a prose paragraph remains inline', () => {
  const paragraph = [
    line(48, 180, 'Our observations cover several stations, with', 228),
    line(48, 192, '∀ d ∈ D : P(d); and dry days in a re-', 221),
    line(48, 204, 'gion are counted separately.', 148),
  ]
  for (const row of paragraph) Object.assign(row, { group: paragraph, prose: true })
  const page = pageOf([line(106, 147, '∀ d ∈ D : P(d)', 86), line(268, 147, '(4)', 15), ...paragraph], 300)
  detectTechnical(page, null, helpers)
  assert.equal(page.lines[0].kind, 'formal')
  assert.deepEqual(page.lines.slice(1), paragraph)
})

test('BNF productions, logical rules and Python keep distinct kinds and source line breaks', () => {
  const page = pageOf([
    line(60, 112, '<record> ::= <day> ("," <day>)*', 209),
    line(60, 128, '<day>', 40), line(121, 128, '::= "dry" | "rain" <amount>', 170),
    line(121, 143, '| "unknown"', 84),
    line(40, 173, 'Every valid record must satisfy the following condition.', 380),
    line(144, 201, '∀ x ∈ X : x ≥ 0 ∧ ∃ w ∈ W : w > 0', 240), line(516, 201, '(2)', 20),
    line(40, 228, 'The following procedure checks each record.', 278),
    line(60, 258, 'def valid(xs):', 81), line(72, 271, 'for x in xs:', 72),
    line(84, 284, 'if x < 0:', 68), line(96, 297, 'return False', 81), line(72, 310, 'return True', 86),
  ])
  detectTechnical(page, null, helpers)
  assert.deepEqual(page.lines.map(l => l.kind), ['formal', undefined, 'formal', undefined, 'code'])
  assert.match(page.lines[0].text, /<record> ::= .*\n<day> ::= "dry".*\n +\| "unknown"/)
  assert.match(page.lines[2].text, /^∀ .* ∧ ∃ .*\(2\)$/)
  assert.equal(page.lines[4].text, 'def valid(xs):\n  for x in xs:\n    if x < 0:\n      return False\n  return True')
})

test('full-width displays retain detached tags across a gutter and remain separate', () => {
  const page = pageOf([
    line(100, 130, 'x + y = 2', 260), line(512, 130, '(1)', 18),
    line(100, 147, 'x − y = 0', 260), line(512, 147, '(2)', 18),
  ], 300)
  detectTechnical(page, null, helpers)
  assert.deepEqual(page.lines.map(l => l.text), ['x + y = 2 (1)', 'x − y = 0 (2)'])
  assert.ok(page.lines.every(l => l.kind === 'equation' && l.right > 530))
})

test('titles, captions, inline expressions and semicolon-separated citations remain readable text', () => {
  const lines = [
    { ...line(110, 120, 'X + Y = Z', 380, 19), kind: 'title' },
    { ...line(40, 183, '1 An introduction to ∀ and ∃', 214), kind: 'heading' },
    line(40, 218, 'Algorithm 1 describes the sampling procedure in detail.', 364),
    line(40, 232, 'The assignment x ← y appears in the second step.', 320),
    line(40, 246, 'Production rules use ::= between expressions.', 310),
    line(40, 260, 'This condition applies for all x ∈ X.', 260),
    line(40, 274, 'A first example is given by Smith et al. (2019b);', 330),
    line(40, 288, 'another one appears in Jones et al. (2020);', 320),
    { ...line(76, 362, 'x = 3', 137), kind: 'figure' },
    { ...line(76, 388, 'Figure 2: x = 3', 137), kind: 'caption' },
  ]
  const page = pageOf(lines.slice())
  detectTechnical(page, null, helpers)
  assert.deepEqual(page.lines, lines)
  assert.equal(technicalAnchor(lines[2]), false)
  assert.equal(technicalAnchor(line(61, 200, 'r = 2', 30)), false)
})
