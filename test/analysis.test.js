import { test } from 'node:test'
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
  for (const ctx of [host(wrongPage), host({ ...guide, questions: [{}] }), host('bad JSON'), host('a'.repeat(35000)),
    host(guide, 'error'), host(guide, 'max-tokens'), host(guide, null), null]) {
    const result = await analyzePaper(ctx, 'live', paper)
    assert.equal(result.fallback, true)
    assert.ok(result.reason)
    assert.equal(result.overview, '测试数据分两组。')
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
