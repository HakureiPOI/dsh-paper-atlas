import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { prepareArticle } from '../lib/article.js'
import { references } from '../lib/references.js'

const row = (kind, text = '', extra) => ({ kind, text, ...extra })
const body = text => row('body', text)
const doc = (...pages) => ({ layout: { pages: pages.map((rows, index) => ({ number: index + 1, rows })) } })
const marks = (text, links) => links.map(link => [text.slice(link.start, link.end), ...link.targets])

test('bilingual references use separate UTF-16 offsets and keep self labels unlinked', () => {
  const en = '🌧️ Compare Fig. 1, Table II, Equation (2), Algorithm 4 and §3.1.'
  const zh = '第 3.1 节的算法 4，见表 II、式（2）及图一。'
  const paper = doc([body(en)], [
    row('figure'), row('caption', 'Figure 1. See Table II.'),
    row('caption', 'Table II: Results'), row('figure'),
    row('formal', '∀ d ∈ D : P(d) (2)'), row('algorithm', 'Algorithm 4: Rainfall\n1: read'),
    row('heading', '3.1 Measurements'),
  ])
  paper.translations = { 1: [{ source: 'en', en, zh }] }
  const { targets, links } = references(paper)
  assert.deepEqual(targets['2-0'], { kind: 'figure', caption: '2-1', label: 'Figure 1' })
  assert.deepEqual(targets['2-3'], { kind: 'table', caption: '2-2', label: 'Table II' })
  assert.deepEqual(marks(en, links['1-0'].en), [
    ['Fig. 1', '2-0'], ['Table II', '2-3'], ['Equation (2)', '2-4'], ['Algorithm 4', '2-5'], ['§3.1', '2-6'],
  ])
  assert.deepEqual(marks(zh, links['1-0'].zh), [
    ['第 3.1 节', '2-6'], ['算法 4', '2-5'], ['表 II', '2-3'], ['式（2）', '2-4'], ['图一', '2-0'],
  ])
  assert.deepEqual(marks('Figure 1. See Table II.', links['2-1'].en), [['Table II', '2-3']])
  assert.deepEqual(Object.keys(links), ['1-0', '2-1'])
})

test('all citation numbers must resolve and ranges are bounded and deduplicated', () => {
  const text = 'See [1, 3–5, 4], [3-4], ［1，2］, [2, 8], [1–9999], [5–1], [1-2-3].'
  const { links } = references(doc([body(text)], [row('heading', '参考文献'), body('[1] First'), body('[2] Second')],
    [body('[3] Third'), body('[4] Fourth'), body('[5] Fifth')]))
  assert.deepEqual(marks(text, links['1-0'].en), [
    ['[1, 3–5, 4]', '2-1', '3-0', '3-1', '3-2'], ['[3-4]', '3-0', '3-1'], ['［1，2］', '2-1', '2-2'],
  ])
  assert.deepEqual(Object.keys(links), ['1-0'])
})

test('native PDF destinations disambiguate repeated numbers using occurrence offsets', () => {
  const text = 'See Figure 1, Figure 1 and Figure 1.'
  const paper = doc([body(text)], [row('caption', 'Figure 1: Mean')], [row('caption', 'Figure 1: Median')])
  assert.deepEqual(references(paper).links, {})
  paper.layout.pdfLinks = [
    { from: '1-0', label: '1', start: 11, end: 12, page: 3 },
    { from: '1-0', label: 'Figure 1', start: 14, end: 22, page: 2 },
    { from: '1-0', label: 'Figure 1', start: 27, end: 35, page: 42 },
  ]
  assert.deepEqual(marks(text, references(paper).links['1-0'].en), [['Figure 1', '3-0'], ['Figure 1', '2-0']])
})

test('every unnumbered visual remains navigable and adjacent caption crops pair only once', () => {
  const fig = y => row('figure', '', { crop: { x: .1, y, w: .8, h: .12 } })
  const caption = (text, y) => row('caption', text, { boxes: [{ x: .1, y, w: .8, h: .04 }] })
  const { targets } = references(doc([
    fig(.1), caption('Figure 1: North', .25), fig(.30), caption('Table 2: South', .43), fig(.49), caption('Fig. 3: East', .64),
    row('code', 'print(x)'), row('formal', '<day> ::= dry'), row('equation', 'a+b'), row('algorithm', 'if x then'), fig(.75),
  ]))
  assert.deepEqual(Object.keys(targets), ['1-0', '1-2', '1-4', '1-6', '1-7', '1-8', '1-9', '1-10'])
  assert.deepEqual(Object.values(targets).slice(0, 3).map(t => t.caption), ['1-1', '1-3', '1-5'])
  assert.deepEqual(Object.values(targets).slice(3).map(t => t.kind), ['code', 'formal', 'equation', 'algorithm', 'figure'])
})

test('literal code, math, URLs, missing targets and unrelated words stay plain', () => {
  const text = 'config 1 $Figure 1$ \x60Fig. 1\x60 https://example.org/fig1 Table 404 \\(Figure 1\\) Figure 12a.'
  const { links } = references(doc([body(text), row('code', 'Figure 1'), row('caption', 'Figure 1: Rain')]))
  assert.deepEqual(links, {})
  assert.deepEqual(references(null), { targets: {}, links: {} })
})

test('pasted Markdown with no PDF geometry maps section, equation, listing, caption and bibliography', async () => {
  const paper = { paper: { title: 'Notes', pages: [{ number: 1, text: [
    '# Notes', 'Read Section 2, Eq. (3), Listing 4, Figure 6 and [1].', '## 2 Measurements',
    '$$x+y\\tag{3}$$', '~~~python', 'Listing 4: Data', '~~~', 'Figure 6: Daily readings',
    '## References', '[1] A field guide.',
  ].join('\n') }] } }
  await prepareArticle(paper)
  const { targets, links } = references(paper)
  assert.equal(targets['1-5'].caption, undefined)
  assert.deepEqual(links['1-1'].en.map(hit => hit.targets), [['1-2'], ['1-3'], ['1-4'], ['1-5'], ['1-7']])
})

test('reference PDF includes working figure, section, table, equation, algorithm and bibliography targets', {
  skip: !spawnSync('pdftotext', ['-h'], { encoding: 'utf8' }).stderr?.includes('-tsv') ||
    spawnSync('pdftoppm', ['-v']).status !== 0,
}, async () => {
  const paper = { paper: { pdf: true, pageCount: 4, pages: [] } }
  await prepareArticle(paper, readFileSync(new URL('../scripts/fixture/references.pdf', import.meta.url)))
  const { targets, links } = references(paper)
  assert.equal(targets['2-2'].caption, '2-3')
  assert.equal(targets['2-6'].caption, '2-5')
  assert.deepEqual(links['1-3'].en.map(hit => hit.targets), [['2-2'], ['2-0'], ['4-7']])
  assert.deepEqual(links['1-4'].en.map(hit => hit.targets), [['2-6'], ['3-2'], ['3-4']])
  assert.deepEqual(links['1-5'].en.map(hit => hit.targets), [['4-7', '4-8']])
})

test('plural references share one prefix, while repeated labels stay independent', () => {
  const en = 'Tables 3–5, Figures 1 and 2. See also Figures 1–12.'
  const zh = '图 1 和图 2 以及表 3 至 5。'
  const paper = doc([body(en), body(zh)], ['图 1', '图 2', '表 3', '表 4', '表 5'].map(s => row('caption', s + '：降水量')))
  const { links } = references(paper)
  assert.deepEqual(marks(en, links['1-0'].en), [['Tables 3–5', '2-2', '2-3', '2-4'], ['Figures 1 and 2', '2-0', '2-1']])
  assert.deepEqual(marks(zh, links['1-1'].zh), [['图 1', '2-0'], ['图 2', '2-1'], ['表 3 至 5', '2-2', '2-3', '2-4']])
})

test('conflicting native destinations stay unresolved and translated links ignore bare numbers', () => {
  const text = 'See Figure 1 and [1].'
  const paper = doc([body(text)], [row('caption', 'Figure 1: Wind')], [body('Something else')])
  paper.layout.pdfLinks = [{ from: '1-0', label: '1', start: 11, end: 12, page: 3 }]
  assert.deepEqual(references(paper).links, {})
  paper.layout.pages[2].rows.push(row('caption', 'Figure 1: Sun'))
  paper.layout.pdfLinks[0].start = 18
  paper.layout.pdfLinks[0].end = 19
  paper.translations = { 1: [{ source: 'en', en: text, zh: '如图 1 所示，见[1]。' }] }
  assert.deepEqual(references(paper).links, {})
})
