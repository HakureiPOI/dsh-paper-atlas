import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { Notebook } from '../lib/notebook.js'
import { renderHtml } from '../lib/export.js'
import { align, anchors } from '../lib/structure/align.js'
import { parseHtml } from '../lib/structure/html.js'
import { sourceDocument, parseLatex } from '../lib/structure/latex.js'
import { readStructure, sourceId } from '../lib/structure/index.js'

const tsv = spawnSync('pdftotext', ['-h'], { encoding: 'utf8', timeout: 3000 })
const raster = spawnSync('pdftoppm', ['-v'], { timeout: 3000 })
const layout = { skip: raster.status === 0 && /-tsv\b/.test(tsv.stderr) ? false : '需要 Poppler 和 TSV' }
const fixture = file => readFileSync(new URL('../scripts/fixture/' + file, import.meta.url))
const pdf = fixture('technical.pdf')
const html = fixture('technical-source.html').toString()
const tex = fixture('technical-source.tex').toString()
const input = { kind: 'arxiv', data: 'https://arxiv.org/abs/2402.12345v2?query=ignored', ai: false }
const id = '2402.12345v2'
const counts = { heading: 5, equation: 2, table: 1, algorithm: 1 }
const row = (doc, p, i) => doc.layout.pages[p - 1].rows[i]
const local = { kind: 'pdf', name: 'local.pdf', data: pdf.toString('base64') }
const companion = text => ({ format: 'HTML', data: Buffer.from(text).toString('base64') })

function notebook(t) {
  const home = mkdtempSync(join(tmpdir(), 'paper-atlas-source-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  return new Notebook({}, home, 'test')
}

function tar(files) {
  const chunks = []
  for (const [name, text, type = '0'] of files) {
    const data = Buffer.from(text), header = Buffer.alloc(512)
    header.write(name)
    header.write(data.length.toString(8).padStart(11, '0'), 124)
    header.fill(32, 148, 156)
    header.write(type, 156)
    header.write('ustar', 257)
    header.write(header.reduce((a, b) => a + b).toString(8).padStart(6, '0') + '\0 ', 148)
    chunks.push(header, data, Buffer.alloc((512 - data.length % 512) % 512))
  }
  return Buffer.concat([...chunks, Buffer.alloc(1024)])
}

test('only an explicit PDF stamp can pin an unversioned arXiv request', () => {
  const check = (source, text) => sourceId({ source: 'https://arxiv.org/abs/' + source, pages: [{ text }] })
  assert.equal(check('2402.12345', 'Title\narXiv:2402.12345v2 [cs.CL] 23 Feb 2024'), id)
  assert.equal(check(id, 'arXiv:2402.12345v3 [cs.CL]'), undefined)
  assert.equal(check(id, 'We discuss arXiv:2402.12345v3 [cs.CL].'), id)
  assert.equal(check('hep-th/9901001', ''), 'hep-th/9901001')
})

test('HTML extraction handles LaTeXML alttext, annotation, nested lists and omits active content', () => {
  const source = parseHtml(html.replace(/<pre>[\s\S]*?<\/pre>/,
    '<ol><li>for each x<ol><li>add x &amp; y</li></ol></li></ol><script>never()</script>'))
  assert.equal(source.title, 'A small language for observing rainfall')
  assert.match(source.blocks.find(b => b.num === '1').text, /\\frac/)
  assert.match(source.blocks.find(b => b.num === '2').text, /w>0/)
  assert.equal(source.blocks.find(b => b.kind === 'algorithm').text, 'for each x\n  add x & y')
  assert.ok(!JSON.stringify(source).includes('never'))
  assert.throws(() => parseHtml('<div>'.repeat(200)))
})

test('LaTeX supports plain, gzip and tar inputs and only resolves regular archive members', async () => {
  const main = String.raw`\documentclass{article}
\title{Rainfall in the field}
\begin{document}
\input{sections/observations}
\input{../private}
\input{loop}
\input{link}
\end{document}`
  const source = tar([
    ['paper/main.tex', main],
    ['paper/sections/observations.tex', '\\section{Observations}\n% \\section{Ignore}\n\\[x=a+b\\]'],
    ['paper/../private.tex', '\\section{Secret}'],
    ['paper/loop.tex', '\\input{loop}'],
    ['paper/link.tex', '\\section{Link}', '2'],
    ['image.pdf', '%PDF-1.7 fake'],
  ])
  for (const bytes of [source, gzipSync(source)]) {
    const parsed = parseLatex(await sourceDocument(bytes))
    assert.deepEqual(parsed.blocks.map(b => b.text), ['Observations', 'x=a+b'])
  }
  for (const bytes of [Buffer.from(tex), gzipSync(tex)]) {
    const parsed = parseLatex(await sourceDocument(bytes))
    assert.equal(parsed.blocks.find(b => b.kind === 'table').cells[2][2], '63 mm')
    assert.match(parsed.blocks.find(b => b.kind === 'algorithm').text, /\\Return/)
  }
  const damaged = Buffer.from(source)
  damaged[200] = 99
  for (const bytes of [damaged, source.subarray(0, 520), Buffer.alloc(2 * 1024 * 1024 + 1, 65),
    tar([['a.tex', main], ['b.tex', main]]), tar([['a.tex', main], ['a.tex', main]])]) {
    await assert.rejects(sourceDocument(bytes))
  }
})

const synthetic = {
  paper: { title: 'Rainfall in the field' },
  layout: { geometry: true, pages: [{ number: 1, rows: [
    { kind: 'body', text: '1 Observations' },
    { kind: 'equation', text: 'd = R − V (1)' },
    { kind: 'heading', text: 'Repeated heading' },
    { kind: 'heading', text: 'Repeated heading' },
    { kind: 'caption', text: 'Table 1: Recorded values.' },
    { kind: 'figure', text: '' },
  ] }] },
}

test('never matches by number or position alone, including duplicate, invalid, and mismatched blocks', () => {
  const pdf = anchors(synthetic)
  const match = (...blocks) => align({ title: synthetic.paper.title, blocks }, pdf, 'HTML')
  const equation = { kind: 'equation', text: 'd=R-V', num: '1' }
  assert.equal(match(equation).get('1-1').text, 'd=R-V')
  assert.equal(match(equation, equation).size, 0)
  assert.equal(match({ ...equation, text: 'd=V-R' }).size, 0)
  assert.equal(match({ ...equation, text: '\\href{a}{b}' }).size, 0)
  assert.equal(match({ ...equation, num: '2' }).size, 0)
  assert.equal(match({ kind: 'heading', text: 'Repeated heading', level: 2 }).size, 0)
  assert.equal(match({ kind: 'heading', text: 'Observations', level: 2 }).get('1-0').level, 2)
  assert.equal(match({ kind: 'table', label: 'Table 1: Recorded values.', cells: [['a', 'b'], ['x']] }).size, 0)
  assert.equal(match({ kind: 'table', label: 'Table 1: Different title.', cells: [['a', 'b'], ['x', 'y']] }).size, 0)
  assert.equal(align({ title: 'Different paper', blocks: [equation] }, pdf, 'HTML'), undefined)
})

test('failure, version mismatch, over-limit streaming and cancellation do not attach stale source', async t => {
  const wrong = '<meta name="citation_arxiv_id" content="2402.12345v3"><h1>Rainfall in the field</h1><h2>Observations</h2>'
  let cancelled = false
  const fetch = t.mock.method(globalThis, 'fetch', async url => url.includes('/html/') ? new Response(wrong) :
    new Response(new ReadableStream({
      pull(controller) { controller.enqueue(Buffer.alloc(1024 * 1024)) },
      cancel() { cancelled = true },
    })))
  const controller = new AbortController()
  const read = () => readStructure(synthetic, { ...input, smart: true }, id, controller.signal)
  const result = await read()
  assert.equal(result.matches.size, 0)
  assert.match(result.info.notes.join(' '), /版本不一致/)
  assert.ok(cancelled)
  fetch.mock.mockImplementation(async () => { throw Error('mocked timeout') })
  assert.equal((await read()).info.notes.length, 2)
  fetch.mock.mockImplementation(async () => { controller.abort(); throw Error() })
  await assert.rejects(read(), { name: 'AbortError' })
  assert.equal(fetch.mock.callCount(), 5)
})

test('missing layout, invalid IDs and disabled smart parsing skip all supplemental requests', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected network'))
  for (const [doc, value, smart] of [[{ layout: {} }, id, true], [synthetic, id + '/extra', true],
    [synthetic, undefined, true], [synthetic, id, false]]) {
    const result = await readStructure(doc, { ...input, smart }, value, new AbortController().signal)
    assert.equal(result.matches.size, 0)
    assert.equal(result.info.notes.length, 1)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('source with a changed value, procedure or formula retains the corresponding PDF crops', layout, async t => {
  const book = notebook(t)
  const sample = html.replace('87 mm', '98765 mm').replace(/<pre>[\s\S]*?<\/pre>/, '<pre>print new message</pre>')
    .replace('w_i x_i', 'w_i y_i')
  await book.open({ ...local, companion: companion(sample) })
  assert.deepEqual(book.doc.layout.structure.counts, { ...counts, equation: 1, table: 0, algorithm: 0 })
  for (const [page, i] of [[1, 4], [1, 6], [2, 9]]) {
    assert.equal(row(book.doc, page, i).structured, undefined)
    assert.ok(row(book.doc, page, i).crop)
  }
})

test('arXiv uses the official HTML first, preserves PDF positions, notes, and translation keys across reloads', layout, async t => {
  const book = notebook(t)
  const mock = t.mock.method(globalThis, 'fetch', async url => new Response(url.includes('/pdf/') ? pdf : html))
  await book.open(local)
  const before = book.view().doc
  const paper = before.paper.id
  before.translations = { 1: [null, null, { en: row(before, 1, 2).text, zh: '逐日比较', source: 'en' }] }
  book.update({ action: 'save', paper, title: '记录', body: '应核查原图', kind: 'personal', page: 2, rank: 8 })
  await book.open(input)
  assert.deepEqual(mock.mock.calls.map(c => c.arguments[0]), ['https://arxiv.org/pdf/' + id, 'https://arxiv.org/html/' + id])
  const options = mock.mock.calls[1].arguments[1]
  assert.equal(options.redirect, 'error')
  assert.equal(options.credentials, 'omit')
  assert.ok(options.signal instanceof AbortSignal)
  const { doc, math } = book.view()
  assert.deepEqual(doc.layout.structure.counts, counts)
  assert.deepEqual(doc.layout.structure.formats, ['HTML'])
  assert.equal(row(doc, 2, 0).level, 2)
  assert.equal(row(doc, 2, 9).structured.cells[1][2], '87 mm')
  assert.match(math[row(doc, 1, 4).structured.text][0].html, /<mfrac>/)
  assert.deepEqual(doc.translations, before.translations)
  assert.deepEqual(doc.notes, before.notes)
  assert.deepEqual(doc.paper.pages, before.paper.pages)
  const positions = d => d.layout.pages.map(p => p.rows.map(({ text, boxes, crop }) => ({ text, boxes, crop })))
  assert.deepEqual(positions(doc), positions(before))
  assert.deepEqual(readFileSync(join(book.dir, paper, 'source.pdf')), pdf)
  const restored = book.load(paper)
  assert.deepEqual(restored.layout.structure, doc.layout.structure)
  assert.equal(mock.mock.callCount(), 2)
  await book.open({ ...input, smart: false })
  assert.equal(mock.mock.callCount(), 3)
  assert.equal(row(book.doc, 2, 0).level, 1)
  assert.equal(row(book.doc, 2, 9).structured, undefined)
  assert.deepEqual(book.doc.layout.structure.formats, [])
  assert.equal(book.smart, false)
})

test('arXiv falls through to compressed LaTeX and then to PDF without interrupting the import', layout, async t => {
  const book = notebook(t)
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/pdf/')) return new Response(pdf)
    if (url.includes('/html/')) return new Response(null, { status: 404 })
    return new Response(gzipSync(tar([['main.tex', tex]])))
  })
  await book.open(input)
  assert.equal(mock.mock.calls[2].arguments[0], 'https://arxiv.org/src/' + id)
  assert.deepEqual(book.doc.layout.structure.formats, ['LaTeX'])
  assert.deepEqual(book.doc.layout.structure.counts, counts)
  assert.match(row(book.doc, 1, 6).structured.text, /\\Return/)
  mock.mock.mockImplementation(async url => url.includes('/pdf/') ? new Response(pdf)
    : new Response('too large', { headers: { 'content-length': '40000000' } }))
  await book.open(input)
  assert.deepEqual(book.doc.layout.structure.formats, [])
  assert.equal(book.doc.layout.structure.notes.length, 2)
  assert.ok(row(book.doc, 1, 6).crop)
  assert.equal(row(book.doc, 1, 6).structured, undefined)
})

test('local HTML and LaTeX are opt-in, escaped on export, and never start remote requests', layout, async t => {
  const book = notebook(t)
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected network'))
  const sample = html.replace('North', '&lt;img src=x onerror=never()&gt;').replace('<body>', '<body><script>bad()</script>')
  await book.open({ ...local, companion: companion(sample) })
  const offline = renderHtml(book.doc)
  assert.match(offline, /&lt;img src=x onerror=never\(\)&gt;/)
  assert.doesNotMatch(offline, /<img src=x|bad\(\)/)
  assert.match(offline, /<mfrac>/)
  assert.match(offline, /<table><tbody>/)
  assert.match(offline, /8: return sum \/ total/)
  await book.open({ ...local, companion: { format: 'LaTeX', data: Buffer.from(tex).toString('base64') } })
  assert.deepEqual(book.doc.layout.structure.counts, counts)
  await book.open({ ...local, companion: companion('<h1>Other paper</h1>') })
  assert.deepEqual(book.doc.layout.structure.formats, [])
  await book.open(local)
  assert.equal(book.doc.layout.structure, undefined)
  assert.equal(fetch.mock.callCount(), 0)
})
