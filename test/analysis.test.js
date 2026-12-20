import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { parsePaper } from '../lib/paper.js'
import { prepareArticle } from '../lib/article.js'
import { applyStructure, readStructure } from '../lib/structure/index.js'
import assert from 'node:assert/strict'
import { analyzePaper, analyzeTurn, extractPaper, extractTurn, requestCompletion, requestCompletionResult } from '../lib/analysis.js'

const paper = {
  title: '示例论文',
  source: '/local/private/never-send.pdf',
  pages: [{ number: 2, text: '摘要\n测试数据分两组。' }, { number: 7, text: '实验结果\n均值为  5。' }],
}
const section = { title: '实验设计', body: '作者比较了两组数据。', page: 2, quote: '测试数据分两组。', steps: ['分组', '比较'] }
const item = { question: '数据如何处理？', choices: ['分两组', '不分组', '分五组'], answer: 0, explanation: '摘要说明样本分两组。', page: 2 }
const guide = { overview: '比较两组数据。', sections: [section], questions: ['分组有何依据？'], quiz: [item] }
const turn = { page: 7, question: '均值多少？', answer: '均值为 5。' }

function host(output, finish = 'stop') {
  const ctx = {
    agents: { get: id => id === 'live' ? { model: { current: () => ({ provider: 'custom', model: 'selected' }) } } : undefined },
    llm: {
      async prepareCall(config, signal, configure) {
        ctx.route = config
        ctx.signal = signal
        return {
          config: configure(config, { reasoning: { efforts: [{ id: 'off' }] } }),
          async *stream(options) {
            ctx.options = options
            yield { type: 'reasoning-delta', index: 0, text: 'ignored' }
            const text = typeof output === 'string' ? output : JSON.stringify(output)
            yield { type: 'text-delta', index: 1, text: 'partial' }
            yield { type: 'block-end', index: 1, block: { type: 'text', text: text.slice(0, 12) } }
            yield { type: 'text-delta', index: 2, text: text.slice(12) }
            yield { type: 'usage', usage: { inputTokens: 60, outputTokens: 20 } }
            if (finish) yield { type: 'finish', reason: { kind: finish } }
          },
        }
      },
    },
  }
  return ctx
}

function input(ctx) {
  return JSON.parse(ctx.options.messages[0].content[0].text)
}

test('uses the active route and one isolated prompt, with authoritative final blocks and delta-only blocks', async () => {
  const ctx = host('```json\n' + JSON.stringify(guide) + '\n```')
  assert.deepEqual(await analyzePaper(ctx, 'live', paper), guide)
  assert.equal(ctx.route.provider, 'custom')
  assert.equal(ctx.route.model, 'selected')
  assert.ok(ctx.route.maxTokens > 0)
  assert.equal(ctx.options.sessionId, 'live')
  assert.equal(ctx.options.signal, ctx.signal)
  assert.equal(ctx.options.reasoningEffort, 'off')
  assert.equal(ctx.options.messages.length, 1)
  assert.equal(ctx.options.tools, undefined)
  assert.equal(input(ctx).source, undefined)
  assert.deepEqual(input(ctx).pages.map(p => p.number), [2, 7])
})

test('bounds large papers and samples through the last page', async () => {
  const ctx = host(guide)
  const pages = Array.from({ length: 150 }, (_, i) => ({ number: i + 1, text: '论文正文'.repeat(5000) }))
  await analyzePaper(ctx, 'live', { ...paper, pages })
  assert.ok(ctx.options.messages[0].content[0].text.length < 40000)
  assert.equal(input(ctx).pages.at(-1).number, 150)
})

test('only the opt-in translation API can salvage an explicitly length-limited stream', async () => {
  const text = '{"translations":[{"id":0,"text":"第一。"},'
  const run = (complete, finish) => complete(host(text, finish), 'live', { maxTokens: 512 }, '', {}, AbortSignal.timeout(1000))
  assert.deepEqual(await run(requestCompletionResult, 'max-tokens'), { text, truncated: true })
  assert.equal(await run(requestCompletion, 'stop'), text)
  await assert.rejects(run(requestCompletion, 'max-tokens'), /incomplete stream/)
  await assert.rejects(run(requestCompletionResult, null), /missing finish/)
  await assert.rejects(run(requestCompletionResult, 'error'), /incomplete stream/)
})

test('drops fabricated quotes, invalid steps and invalid quiz items, caps valid exercises', async () => {
  const bad = [{ answer: -1 }, { answer: 3 }, { answer: '0' }, { choices: ['a', ' A ', 'b'] }, { page: 6 }, { explanation: '' }]
  const valid = [1, 2, 3, 4].map(n => ({ ...item, question: item.question + n }))
  const ctx = host({ ...guide, sections: [{ ...section, quote: '原文没有这句话', steps: ['一句', 2] }],
    quiz: [...bad.map(change => ({ ...item, ...change })), valid[0], ...valid] })
  const result = await analyzePaper(ctx, 'live', paper)
  assert.deepEqual(result.quiz, valid.slice(0, 3))
  assert.equal(result.sections[0].quote, undefined)
  assert.equal(result.sections[0].steps, undefined)
})

test('falls back to real text when output is malformed, too large, incomplete or cites an absent page', async () => {
  const wrongPage = { ...guide, sections: [{ ...section, page: 1 }] }
  for (const ctx of [host(wrongPage), host({ ...guide, sections: [{}] }), host('bad JSON'), host('a'.repeat(35000)),
    host(guide, 'error'), host(guide, 'max-tokens'), host(guide, null), null]) {
    const result = await analyzePaper(ctx, 'live', paper)
    assert.equal(result.fallback, true)
    assert.ok(result.reason)
    assert.equal(result.sections[0].body, '测试数据分两组。')
    assert.notEqual(result.overview, result.sections[0].body)
    assert.equal(result.sections[1].page, 7)
    assert.equal(result.quiz, undefined)
  }
})

test('offline excerpts need no service and a cold session triggers no dispatch', async () => {
  const ctx = host(guide)
  const result = await analyzePaper(ctx, 'cold', paper)
  assert.deepEqual(result.sections, extractPaper(paper).sections)
  assert.deepEqual(extractPaper({ pages: [] }).sections, [])
  assert.equal(ctx.options, undefined)
  const note = extractTurn(paper, { question: '为什么？' })
  assert.equal(note.kind, 'question')
  assert.equal(note.page, null)
  assert.match(extractTurn(paper, turn).body, /均值为 5/)
})

test('local excerpts separate headings within a pasted paper and retain their physical page', () => {
  const result = extractPaper({ pages: [{ number: 6, text: 'Title\nAbstract\nSummary.\n## 1. Methods\nSetup.\nResults: Test.' }] })
  assert.deepEqual(result.sections.map(s => [s.title, s.body, s.page]), [
    ['Abstract', 'Summary.', 6], ['Methods', 'Setup.', 6], ['Results', 'Test.', 6],
  ])
})

test('sends only the linked page for a discussion and validates its note', async () => {
  const note = { title: '测试结果', kind: 'discussion', body: '均值为 5。', page: 7, quote: '均值为 5。' }
  const ctx = host(note)
  const tagged = { ...turn, question: '[PaperAtlas:0123456789abcdef01234567:p7:r2] ' + turn.question }
  assert.equal(extractTurn(paper, tagged).title, turn.question)
  assert.deepEqual(await analyzeTurn(ctx, 'live', paper, tagged), note)
  assert.equal(input(ctx).question, turn.question)
  assert.deepEqual(input(ctx).pages.map(p => p.number), [7])
  assert.equal(input(ctx).answer, turn.answer)
  for (const bad of [{ ...note, kind: 'unknown' }, { ...note, page: 2 }]) {
    assert.equal((await analyzeTurn(host(bad), 'live', paper, turn)).fallback, true)
  }
  const unlinked = { ...note, kind: 'idea', page: null }
  delete unlinked.quote
  assert.deepEqual(await analyzeTurn(host(unlinked), 'live', paper, { ...turn, page: undefined }), unlinked)
})

test('provider errors stay private and caller cancellation is propagated', async () => {
  const ctx = host(guide)
  ctx.llm.prepareCall = async () => { throw new Error('private provider details') }
  const local = await analyzeTurn(ctx, 'live', paper, turn)
  assert.equal(local.fallback, true)
  assert.doesNotMatch(local.reason, /private/)
  await assert.rejects(analyzePaper(ctx, 'live', paper, AbortSignal.abort()), { name: 'AbortError' })
  const controller = new AbortController()
  ctx.llm.prepareCall = async () => {
    controller.abort()
    return {}
  }
  await assert.rejects(analyzeTurn(ctx, 'live', paper, turn, controller.signal), { name: 'AbortError' })
})

test('a long attached passage cannot displace the actual follow-up question', async () => {
  const passage = '选中的句子。'.repeat(380)
  const paper = { title: '示例论文', pages: [{ number: 1, text: '开头'.repeat(2000) + passage }] }
  const question = '前面的草稿\n论文《示例论文》 第 1 页 [PaperAtlas:0123456789abcdef01234567:p1]\n原文节选\n「' + passage + '」\n这段是什么意思？'
  const turn = { question, answer: '需要结合语境。', page: 1 }
  const ctx = host({ title: '语境', body: turn.answer, kind: 'discussion', page: 1, quote: '选中的句子。' })
  assert.equal(extractTurn(paper, turn).title, '前面的草稿 这段是什么意思？')
  assert.equal((await analyzeTurn(ctx, 'live', paper, turn)).quote, '选中的句子。')
  assert.equal(input(ctx).question, '前面的草稿 这段是什么意思？')
  assert.ok(input(ctx).pages[0].text.includes(passage))
})

test('aborting releases the caller even when the model provider does not respond', async () => {
  const ctx = host(guide)
  const controller = new AbortController()
  ctx.llm.prepareCall = () => new Promise(() => {})
  const pending = analyzePaper(ctx, 'live', paper, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})

test('explicit authorization pins the model and usage is reported once per stream', async () => {
  const ctx = host(guide)
  let calls = 0
  const usage = []
  const options = {
    route: { provider: 'approved', model: 'approved-model' },
    onStream() { calls++; return u => usage.push(u) },
  }
  await analyzePaper(ctx, 'live', paper, undefined, options)
  await analyzeTurn(ctx, 'live', paper, turn, undefined, options)
  assert.equal(calls, 2)
  assert.deepEqual(usage, Array(2).fill({ inputTokens: 60, outputTokens: 20 }))
  assert.equal(ctx.route.provider, 'approved')
  assert.equal(ctx.route.model, 'approved-model')
  assert.equal((await analyzePaper(ctx, 'live', paper, undefined, { previous: guide, ...options })).fallback, true)
  assert.equal(calls, 2, 'asking to repair an intact guide must not incur any calls')
})

test('one invalid page or malformed question does not destroy the supported explanation', async () => {
  const good = { ...section, example: '将六项观测分成两组，每组三项。', inference: '各组规模仍需核实。' }
  const output = { ...guide, sections: [{ title: '样本', body: '人数没有给出。', page: 12 }, good],
    questions: [{ question: '错误章节？', section: 1 }, { question: '分组有何依据？', section: 2 }] }
  const guide2 = await analyzePaper(host(output), 'live', paper)
  assert.deepEqual(guide2.sections, [good])
  assert.deepEqual(guide2.quiz, guide.quiz)
  assert.deepEqual(guide2.questions, guide.questions)
  assert.deepEqual(guide2.questionSources, [{ page: 2, quote: section.quote }])
  assert.deepEqual(guide2.repair, [{ title: '样本' }])
  assert.ok(guide2.warnings.length)
  const badQuestions = await analyzePaper(host({ ...guide, questions: [{}] }), 'live', paper)
  assert.deepEqual(badQuestions.sections, [section])
  assert.ok(badQuestions.questions.length)
  assert.equal(badQuestions.questionSources[0].quote, section.quote)
})

test('empty praise does not pass the section check even with an invented quotation', async () => {
  const ctx = host({ overview: '重要。', sections: [{ title: '结果', body: '方法好。', page: 2, quote: '不存在' }], questions: ['为什么？'] })
  const result = await analyzePaper(ctx, 'live', paper)
  assert.equal(result.fallback, true)
  assert.ok(result.sections[0].body.includes('测试数据'))
})

test('manual repair is limited to known target pages and cannot overwrite accepted work', async () => {
  const initial = { ...guide, sections: [
    { ...section, quote: '错误引文' }, { title: '记录', body: '重要。', page: 2 },
    { title: '实验', page: 7, body: '论文报告均值为 5。', quote: '均值为 5。' },
  ] }
  const previous = await analyzePaper(host(initial), 'live', paper)
  const original = structuredClone(previous)
  assert.equal(previous.repair.length, 2)
  assert.equal(previous.sections[0].evidenceMissing, true)
  const ctx = host({ overview: '无效', questions: ['错误'], sections: [
    { id: 1, page: 2, quote: section.quote, body: '尝试改写。' },
    { id: 2, page: 2, title: '记录', body: '摘要说明样本被分为两组。', quote: section.quote },
    { id: 3, page: 7, title: '非法追加', body: '原文没有给出这个说法。' },
  ] })
  let calls = 0
  const result = await analyzePaper(ctx, 'live', paper, undefined, { previous, onStream() { calls++ } })
  assert.equal(calls, 1)
  assert.deepEqual(input(ctx).pages.map(p => p.number), [2])
  assert.equal(input(ctx).targets[0].body, section.body)
  assert.equal(JSON.stringify(input(ctx)).includes(initial.sections[2].body), false)
  assert.deepEqual(previous, original)
  assert.deepEqual(result.sections.slice(0, 2), [section, previous.sections[1]])
  assert.equal(result.sections[2].title, '记录')
  assert.equal(result.sections.length, 3)
  assert.equal(result.repair, undefined)
  assert.equal(result.warnings, undefined)
  for (const key of ['overview', 'questions', 'quiz']) assert.deepEqual(result[key], previous[key])

  const bad = host({ sections: [{ id: 1, page: 2, quote: '编造' }, { id: 2, page: 7, quote: section.quote }] })
  assert.equal((await analyzePaper(bad, 'live', paper, undefined, { previous })).fallback, true)
  const some = host({ sections: [{ id: 1, page: 2, quote: section.quote }] })
  const partial = await analyzePaper(some, 'live', paper, undefined, { previous })
  assert.equal(partial.repair.length, 1)
  assert.deepEqual(partial.sections[0], section)
  assert.deepEqual(previous, original)
})

test('an unlinked guide excerpt remains available to the note but is not evidence from the paper', async () => {
  const question = '论文《示例论文》 [PaperAtlas:0123456789abcdef01234567:p0]\n导读节选\n「示例导读内容」\n原文支持吗？'
  const ctx = host({ title: '出处', kind: 'question', body: '尚需核实。', page: null, quote: '示例导读内容' })
  const result = await analyzeTurn(ctx, 'live', paper, { question, answer: '尚需核实。' })
  assert.deepEqual(input(ctx).pages, [])
  assert.equal(input(ctx).question, '原文支持吗？')
  assert.equal(input(ctx).guideExcerpt, '示例导读内容')
  assert.equal(result.quote, undefined)
})

test('sample key sections, retain page endings and stay within the 36,000 character budget', async () => {
  const pages = Array.from({ length: 12 }, (_, i) => ({
    number: i + 1, text: 'a'.repeat(3250) + ' Important conclusion ' + i + '.',
  }))
  const ctx = host(guide)
  const result = await analyzePaper(ctx, 'live', { ...paper, pages })
  assert.equal(result.coverage.partial, true)
  assert.ok(input(ctx).pages.every((p, i) => p.text.includes('Important conclusion ' + i + '.')))
  assert.ok(result.coverage.characters <= 36000)
  const many = Array.from({ length: 120 }, (_, i) => ({ number: i + 1, text: 'Background notes.' }))
  many[43].text = '5. Results\nThe key difference is 78 percent.'
  many[86].text = 'Threats to validity\nNot tested in cold weather.'
  await analyzePaper(ctx, 'live', { ...paper, pages: many })
  const titles = input(ctx).pages.map(p => p.number)
  assert.equal(titles.length, 40)
  assert.ok(titles.includes(44))
  assert.ok(titles.includes(87))
})

test('local reading follows headings and ends the excerpt at a sentence, not inside a word', () => {
  const long = 'The mean is a useful statistic. '.repeat(30)
  const local = extractPaper({ pages: [{ number: 1, text: 'Title\nAbstract\n' + long + '\nMethods\nRead daily.' }] })
  assert.equal(local.overview, 'Abstract · Methods')
  assert.match(local.sections[0].body, /statistic\.$/)
  assert.ok(local.sections[0].body.length <= 480)
  assert.equal(local.sections[1].body, 'Read daily.')
})

test('technical blocks retain cells, formulae and algorithm order without unaligned or hidden text', async () => {
  const rows = [
    { kind: 'meta', text: 'never-send author name' },
    { kind: 'equation', text: 'flattened fraction', structured: { kind: 'equation', text: '\\frac{a}{b}' } },
    { kind: 'algorithm', text: 'Algorithm 1\nflattened code', structured: { kind: 'algorithm', text: 'for i\n  add value' } },
    { kind: 'figure', text: 'image noise' },
    { kind: 'caption', text: 'Table 1: Rain.' },
    { kind: 'figure', text: '', structured: { kind: 'table', text: 'Station\tCount\tMaximum\nNorth\t120\t87 mm' } },
  ]
  const layout = { geometry: true, pages: [{ number: 2, rows }, { number: 8, rows: [{ kind: 'body', text: 'out of range' }] }] }
  const ctx = host({ ...guide, sections: [{ ...section, quote: 'North 120 87 mm' }] })
  const result = await analyzePaper(ctx, 'live', paper, undefined, { layout })
  const first = input(ctx).pages[0].text
  assert.match(first, /Station\tCount\tMaximum\nNorth\t120\t87 mm/)
  assert.match(first, /\\frac\{a\}\{b\}/)
  assert.match(first, /Algorithm 1\nfor i\n  add value/)
  assert.doesNotMatch(JSON.stringify(input(ctx)), /never-send|flattened|image noise|out of range/)
  assert.equal(result.sections[0].quote, 'North 120 87 mm')
  assert.equal(result.coverage.structured, 3)
  assert.equal(result.coverage.images, 1)
  rows.unshift({ kind: 'body', text: 'long text '.repeat(400) })
  const question = '论文《示例论文》 第 2 页 [PaperAtlas:0123456789abcdef01234567:p2]\n原文节选\n「North 120 87 mm」\n说明什么？'
  await analyzeTurn(ctx, 'live', paper, { page: 2, question, answer: '见表。' }, undefined, { layout })
  assert.match(input(ctx).pages[0].text, /Station\tCount\tMaximum\nNorth\t120\t87 mm/)
  assert.ok(input(ctx).pages[0].text.length <= 3200)
  assert.equal(input(ctx).pages.length, 1)
})

test('aligned technical PDF passes the same two equations, procedure and table to the guide and note', async t => {
  const help = spawnSync('pdftotext', ['-h'], { encoding: 'utf8', timeout: 3000 })
  if (help.status !== 0 || !/-tsv\b/.test(help.stderr)) return t.skip('需要带 TSV 支持的 Poppler')
  const fixture = file => readFileSync(new URL('../scripts/fixture/' + file, import.meta.url))
  const pdf = fixture('technical.pdf')
  const signal = AbortSignal.timeout(15000)
  const doc = { paper: await parsePaper({ kind: 'pdf', data: pdf.toString('base64') }, { onPdf() {}, signal }) }
  const rawPages = doc.paper.pages
  await prepareArticle(doc, pdf, signal)
  const companion = { format: 'LaTeX', data: fixture('technical-source.tex').toString('base64') }
  applyStructure(doc, await readStructure(doc, { kind: 'pdf', companion }, null, signal, rawPages))
  const options = { layout: doc.layout }
  const ctx = host({ ...guide, sections: [{ ...section, quote: 'North 120 87 mm' }] })
  const result = await analyzePaper(ctx, 'live', doc.paper, signal, options)
  assert.deepEqual(result.coverage.pages, [1, 2])
  assert.equal(result.coverage.structured, 4)
  const [p1, p2] = input(ctx).pages
  assert.match(p1.text, /\\frac\{\\sum/)
  assert.match(p1.text, /\\Return/)
  assert.match(p2.text, /\\forall/)
  assert.match(p2.text, /North\t120\t87 mm\nSouth\t116\t63 mm/)
  assert.doesNotMatch(p1.text, /\\documentclass|\\begin\{document\}/)
  assert.equal(result.sections[0].quote, 'North 120 87 mm')
  const notes = host({ title: '降水读数', kind: 'discussion', body: '北站最大值为 87 mm。', page: 2, quote: 'North 120 87 mm' })
  const note = await analyzeTurn(notes, 'live', doc.paper, { page: 2, question: '读数如何？', answer: '见表。' }, signal, options)
  assert.deepEqual(input(notes).pages, [p2])
  assert.equal(note.quote, 'North 120 87 mm')
})

test('a cell beyond the discussion budget is sent with its table header and no unrelated pages', async () => {
  const text = 'Station\tMaximum\n' + 'A station\t20 mm\n'.repeat(240) + 'North\t87 mm'
  const rows = [{ kind: 'figure', text: '', structured: { kind: 'table', text } }]
  const layout = { pages: [{ number: 2, rows }] }
  const question = '论文《示例论文》 第 2 页 [PaperAtlas:0123456789abcdef01234567:p2]\n原文节选\n「87 mm」\n这个值是什么意思？'
  const ctx = host({ title: '最大值', kind: 'discussion', body: '北站的最大值。', page: 2, quote: '87 mm' })
  await analyzeTurn(ctx, 'live', paper, { page: 2, question, answer: '见表。' }, undefined, { layout })
  assert.deepEqual(input(ctx).pages, [{ number: 2, text: 'Station\tMaximum\n[…]\nNorth\t87 mm' }])
})

test('bibliographies do not displace appendix evidence, but can still be explicitly discussed', async () => {
  const pages = [
    { number: 2, text: '摘要\n测试数据分两组。\nReferences\n[1] Unrelated result.' },
    { number: 3, text: '[2] A title which is not a finding.' },
    { number: 4, text: '## Appendix A\nMore measurements.' },
  ]
  const ctx = host(guide)
  const g = await analyzePaper(ctx, 'live', { pages })
  assert.equal(g.coverage.partial, true)
  assert.deepEqual(g.coverage.pages, [2, 4])
  assert.doesNotMatch(JSON.stringify(input(ctx)), /Unrelated result|not a finding/)
  assert.match(input(ctx).pages[1].text, /More measurements/)
  assert.doesNotMatch(JSON.stringify(extractPaper({ pages })), /not a finding/)
  await analyzeTurn(ctx, 'live', { pages }, { page: 3, question: 'Which paper?' })
  assert.match(input(ctx).pages[0].text, /not a finding/)
})

test('analysis honors the selected output limit and ignores a completed reasoning prefix', async () => {
  const ctx = host('<think>not an answer</think>\n' + JSON.stringify(guide))
  const route = { provider: 'test', model: 'chosen', maxTokens: 1536 }
  assert.deepEqual(await analyzePaper(ctx, 'live', paper, null, { route }), guide)
  assert.equal(ctx.route.maxTokens, 1536)
  const broken = host('<think>unterminated' + JSON.stringify(guide))
  assert.equal((await analyzePaper(broken, 'live', paper)).fallback, true)
})
