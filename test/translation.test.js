import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { paragraphs, sourceLanguage, translateArticle, translatePage } from '../lib/translation.js'

const paper = { title: '演示', source: 'private/path.pdf', pages: [{ number: 4, text: '这一页没有请求翻译' }] }
const translate = (ctx, segments, signal) => translatePage(ctx, 'current', paper, 3, segments, signal)

function host(reply, finish = 'stop') {
  const requests = []
  const ctx = {
    requests,
    agents: { get(id) {
      assert.equal(id, 'current')
      return { model: { current: () => ({ provider: 'test', model: 'chosen' }) } }
    } },
    llm: {
      async prepareCall(route, signal) {
        return {
          config: route,
          async *stream(options) {
            const input = JSON.parse(options.messages[0].content[0].text)
            requests.push({ input, options, route, signal })
            const value = reply(input.segments)
            const text = typeof value === 'string' ? value : JSON.stringify({ translations: value })
            yield { type: 'reasoning-delta', index: 0, text: 'omitted' }
            yield { type: 'text-delta', index: 1, text: 'initial' }
            yield { type: 'block-end', index: 1, block: { type: 'text', text } }
            yield { type: 'finish', reason: { kind: typeof finish === 'function' ? finish(input.segments) : finish } }
          },
        }
      },
    },
  }
  return ctx
}

test('paragraphs rejoin PDF wraps and separate titles, captions, lists, equations and Chinese prose', () => {
  assert.deepEqual(paragraphs(' \r\n '), [])
  const text = [
    'Abstract', 'We evaluate a low-', 'rank representa-', 'tion of multiple', 'weight matrices.',
    '2.1 Methods', 'The update is', 'ΔW = BA', 'Figure 2: The proposed', 'model.',
    '表 1：各模型表现', '方法', '这是一段', '硬换行的中文。', '下一段内容。', '• First', '• Second',
  ].join('\r\n')
  assert.deepEqual(paragraphs(text), [
    'Abstract', 'We evaluate a low-rank representation of multiple weight matrices.',
    '2.1 Methods', 'The update is', 'ΔW = BA', 'Figure 2: The proposed model.',
    '表 1：各模型表现', '方法', '这是一段硬换行的中文。', '下一段内容。', '• First', '• Second',
  ])
  assert.deepEqual(paragraphs('Inter\u00ad\nnational work\n\nFollow-up'), ['International work', 'Follow-up'])
  assert.deepEqual(paragraphs('Paper title\nAbstract: Our summary.'), ['Paper title', 'Abstract: Our summary.'])
})

test('source language ignores isolated variables and preserves an entire sentence at a split', () => {
  const lines = paragraphs(readFileSync(new URL('../scripts/fixture/lora.txt', import.meta.url), 'utf8'))
  assert.equal(lines.length, 9)
  assert.ok(lines.every(line => sourceLanguage(line) === 'zh'))
  assert.equal(sourceLanguage('The authors translate the word 所以 as therefore.'), 'en')
  assert.equal(sourceLanguage('LoRA 与 QLoRA 的关键区别'), 'zh')
  assert.equal(sourceLanguage('设 $\\mathrm{linear}(input, weights, bias)$。'), 'zh')
  const long = '这是一句说明。'.repeat(166)
  const parts = paragraphs(long)
  assert.ok(parts.length > 2)
  assert.ok(parts.every(s => s.length <= 320 && s.endsWith('。')))
  assert.equal(parts.join(''), long)
  const emoji = 'a'.repeat(839) + '📄' + 'b'.repeat(612)
  assert.ok(paragraphs(emoji).every(s => s.isWellFormed()))
  assert.equal(paragraphs(emoji).join(''), emoji)
})

test('keeps source text verbatim on both paths and sends only requested segments through the live model', async () => {
  const ctx = host(() => [{ id: 0, text: '一个示例。', en: 'rewritten' }, { id: 2, text: 'Second paragraph.' }])
  const parts = ['  An  example. ', 'W = BA', '第二段。']
  assert.deepEqual(await translate(ctx, parts), [
    { source: 'en', en: parts[0], zh: '一个示例。' },
    { source: 'en', en: 'W = BA', zh: 'W = BA' },
    { source: 'zh', zh: parts[2], en: 'Second paragraph.' },
  ])
  const [{ input, options, route, signal }] = ctx.requests
  assert.deepEqual(input, { title: '演示', page: 3, segments: [
    { id: 0, text: parts[0], target: 'zh' }, { id: 2, text: parts[2], target: 'en' },
  ] })
  assert.equal(route.model, 'chosen')
  assert.equal(options.signal, signal)
  assert.equal(options.sessionId, 'current')
  assert.equal(options.messages.length, 1)
  assert.equal(options.tools, undefined)
})

test('pure equations and table numbers stay unchanged without sending a request', async () => {
  const segments = ['ΔW = B × A', '4096 × 4096', '$$\\sum_i x_i$$', 'arXiv:2106.09685v2 [cs.CL]', 'https://arxiv.org']
  const pairs = await translate(null, segments)
  assert.equal(pairs.length, segments.length)
  for (let i = 0; i < pairs.length; i++) assert.equal(pairs[i].zh, pairs[i].en)
})

test('preserves Latin author credits while rejecting untranslated body paragraphs', async () => {
  const authors = 'Tao Lin, Emma Davis, Maria Garcia and Jake Stone'
  const ctx = host(rows => rows)
  const [result] = await translate(ctx, [authors])
  assert.equal(result.zh, authors)
  await assert.rejects(translate(ctx, ['Training takes longer for this model.']), /未逐段对齐/)
  await assert.rejects(translate(ctx, ['这里讨论 LoRA 微调。']), /未逐段对齐/)
})

test('rejects missing segments, reordering, duplicates, invalid rows and incomplete streams', async () => {
  const a = { id: 0, text: '第一段。' }
  const b = { id: 1, text: '第二段。' }
  for (const value of ['', '{}', 'not JSON', [a], [a, b, a], [a, a], [b, a], [a, null],
    [a, { id: 1, text: '  ' }], [a, { id: '1', text: '第二段。' }], [a, { id: 1, text: '段落'.repeat(1500) }]]) {
    await assert.rejects(translate(host(() => value), ['First.', 'Second.']), /未逐段对齐/)
  }
  await assert.rejects(translate(host(() => [a], 'max-tokens'), ['First.']), /未能完成翻译/)
  await assert.rejects(translate(host(() => [a]), ['第一段。']), /未逐段对齐/)
})

test('sequential batches keep page-wide IDs and reject the page if the last batch fails', async () => {
  const segments = [...Array(45).fill('Summary'), ...Array(5).fill('a'.repeat(800))]
  const ctx = host(rows => rows.map(({ id }) => ({ id, text: '段落' + id })))
  const pairs = await translate(ctx, segments)
  assert.ok(ctx.requests.length >= 3)
  for (const { input } of ctx.requests) {
    assert.ok(input.segments.length <= 32)
    assert.ok(input.segments.reduce((n, s) => n + s.text.length, 0) <= 3600)
  }
  assert.equal(pairs.length, segments.length)
  assert.ok(pairs.every((row, i) => row.zh === '段落' + i && row.en === segments[i]))
  const bad = host(rows => rows.map(({ id }) => ({ id, text: id === 49 ? '' : '摘要' })))
  await assert.rejects(translate(bad, segments), /未逐段对齐/)
})

test('rejects unsupported page sizes before dispatch and never exposes provider details', async () => {
  const ctx = host(() => [])
  await assert.rejects(translate(ctx, []), /没有可翻译/)
  await assert.rejects(translate(ctx, ['  ']), /没有可翻译/)
  await assert.rejects(translate(ctx, Array(201).fill('hello')), /文字过多/)
  await assert.rejects(translate(ctx, Array(20).fill('a'.repeat(801))), /文字过多/)
  assert.equal(ctx.requests.length, 0)
  await assert.rejects(translate(null, ['测试']), /没有可用模型/)
  ctx.llm.prepareCall = async () => { throw Error('private details') }
  await assert.rejects(translate(ctx, ['测试']), e => /未能完成翻译/.test(e.message) && !/private/.test(e.message))
})

test('cancelling a pending provider call releases the caller and skips subsequent batches', async () => {
  const ctx = host(() => [])
  const controller = new AbortController()
  let signal
  ctx.llm.prepareCall = (_, active) => { signal = active; return new Promise(() => {}) }
  const pending = translate(ctx, Array(45).fill('测试'), controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(signal.aborted)
  await assert.rejects(translate(ctx, ['测试'], AbortSignal.abort()), { name: 'AbortError' })
})

const article = (ctx, pages, options) => translateArticle(ctx, 'current', paper, pages, options)

test('approved terms survive repair, both directions, inline notation and a term-only row', async () => {
  const terms = [{ en: 'matrix', zh: '矩阵' }]
  const ctx = host(segments => segments.map(({ id, target }) => ({
    id, text: !id && ctx.requests.length === 1 ? '标记已丢失' :
      target === 'zh' ? '计算⟦PA1⟧与⟦PA0⟧。' : 'Use the ⟦PA0⟧.',
  })))
  const text = 'Compute the matrix and $matrix$.'
  const result = await article(ctx, [{ number: 1, rows: [{ text }, { text: '使用矩阵。' }, { text: 'Matrix' }] }], { terms })
  assert.equal(ctx.requests.length, 2)
  assert.deepEqual(ctx.requests[0].input.segments.map(t => t.text), ['Compute the ⟦PA1⟧ and ⟦PA0⟧.', '使用⟦PA0⟧。'])
  assert.deepEqual(ctx.requests[1].input.segments[0].locked, { '⟦PA1⟧': 'matrix' })
  assert.deepEqual(result[1][0], { source: 'en', en: text, zh: '计算矩阵与$matrix$。' })
  assert.equal(result[1][1].en, 'Use the matrix.')
  assert.equal(result[1][2].zh, '矩阵')
})

test('updating the glossary only translates cached conflicts and keeps untranslated rows pending', async () => {
  const terms = [{ en: 'rank', zh: '秩' }]
  const pages = [{ number: 1, rows: [{ text: 'Estimate rank.' }, { text: 'Use rank.' }, { text: 'Measure rank.' }] }]
  const translations = { 1: [{ source: 'en', en: 'Estimate rank.', zh: '估计排名。' }, { source: 'en', en: 'Use rank.', zh: '使用秩。' }, null] }
  const ctx = host(() => [{ id: 0, text: '估计⟦PA0⟧。' }])
  const result = await article(ctx, pages, { terms, translations, refreshTerms: true })
  assert.equal(ctx.requests[0].input.segments.length, 1)
  assert.deepEqual(result[1].map(pair => pair?.zh), ['估计秩。', '使用秩。', undefined])
  assert.equal(translations[1][0].zh, '估计排名。')
})

test('whole-term translations never need a provider', async () => {
  const rows = [{ text: 'Low-rank adaptation' }, { text: '低秩适配' }]
  const result = await article({}, [{ number: 8, rows }], { terms: [{ en: 'low-rank adaptation', zh: '低秩适配' }] })
  assert.equal(result[8][0].zh, '低秩适配')
  assert.equal(result[8][1].en, 'low-rank adaptation')
})
const translated = segments => segments.map(({ id, target }) => ({ id, text: target === 'zh' ? '中文译文 ' + id : 'English ' + id }))

test('a short article crosses page and chapter boundaries in one request, skipping metadata and diagrams', async () => {
  const ctx = host(translated)
  const progress = []
  const pages = [
    { number: 1, rows: [
      { text: 'The paper', kind: 'title' }, { text: 'Conference, 2026', kind: 'meta' },
      { text: '1 Introduction', kind: 'heading', level: 1 }, { text: 'A sentence that spans', kind: 'body' },
    ] },
    { number: 2, rows: [
      { text: 'two different pages.', kind: 'body' }, { text: 'Never translate the graph internals.', kind: 'figure' },
      { text: 'Figure 1. An example.', kind: 'caption' }, { text: 'r = 1', kind: 'body' }, { text: '' },
    ] },
    { number: 5, rows: [
      { text: '2 方法', kind: 'heading', level: 1 }, { text: '第二章内容。' },
    ] },
  ]
  const result = await article(ctx, pages, { onProgress: value => progress.push(value) })
  assert.equal(ctx.requests.length, 1)
  const [{ input }] = ctx.requests
  assert.equal(input.outline, '1 Introduction\n2 方法')
  assert.deepEqual(input.segments.map(row => row.text), ['The paper', '1 Introduction', 'A sentence that spans',
    'two different pages.', 'Figure 1. An example.', '2 方法', '第二章内容。'])
  assert.doesNotMatch(JSON.stringify(input), /Conference|graph internals|r = 1|private|这一页没有请求翻译/)
  assert.deepEqual(progress.map(({ done, total }) => [done, total]), [[0, 1], [1, 1]])
  assert.equal(progress[0].translations[1][0], null)
  assert.equal(result[1][1].zh, 'Conference, 2026')
  assert.equal(result[2][1].en, result[2][1].zh)
  assert.equal(result[1][3].zh, '中文译文 2')
  assert.equal(result[2][0].zh, '中文译文 3')
  assert.equal(result[5][1].en, 'English 6')
  assert.deepEqual(result, progress[1].translations)
})

function chapterPages() {
  const prose = 'We repeatedly apply rank updates to the matrix. '.repeat(72)
  return ['1 Introduction', '2 Results'].map((text, i) => ({
    number: i + 1,
    rows: [{ kind: 'heading', text, level: 1 }, { kind: 'body', text: prose + i },
      { kind: 'heading', text: (i + 1) + '.1 Example', level: 2 }, { kind: 'body', text: prose + i + '.' }],
  }))
}

function chapterHost(reply) {
  const ctx = host(reply ?? translated)
  ctx.llm.resolveModelInfo = async (provider, model) => {
    assert.equal(provider, 'test')
    assert.equal(model, 'chosen')
    return { context: { contextWindow: 16384 }, defaultMaxTokens: 5200 }
  }
  return ctx
}

test('large articles respect chapter boundaries, carry context and share grounded terms at no extra cost', async () => {
  const ctx = chapterHost(segments => JSON.stringify({
    translations: segments.map(({ id }) => ({ id, text: '矩阵译文 ' + id })),
    terms: [{ en: 'matrix', zh: '矩阵' }, { en: 'unused', zh: '不存在' }],
  }))
  const pages = chapterPages()
  const progress = []
  const result = await article(ctx, pages, { onProgress: value => progress.push(value) })
  assert.equal(ctx.requests.length, 2)
  assert.deepEqual(ctx.requests.map(r => r.input.section), ['1 Introduction', '2 Results'])
  assert.deepEqual(ctx.requests.map(r => r.input.segments.length), [4, 4])
  assert.ok(ctx.requests.every(r => r.route.maxTokens <= 5200))
  const { input } = ctx.requests[1]
  assert.deepEqual(input.terms, [{ en: 'matrix', zh: '矩阵' }])
  assert.equal(input.previous.at(-1).zh, result[1][3].zh)
  assert.ok(result[1][3].en.endsWith(input.previous.at(-1).en))
  assert.deepEqual(progress.map(s => [s.done, s.total]), [[0, 2], [1, 2], [2, 2]])
  assert.equal(progress[1].translations[2][0], null)
  assert.equal(result[2][0].zh, '矩阵译文 0')
})

test('resuming after cancellation reuses only identical rows, including preceding context', async () => {
  const controller = new AbortController()
  const pages = chapterPages()
  const ctx = chapterHost()
  let saved
  await assert.rejects(article(ctx, pages, {
    signal: controller.signal,
    onProgress: ({ done, translations }) => {
      saved = translations
      if (done === 1) controller.abort()
    },
  }), { name: 'AbortError' })
  assert.equal(ctx.requests.length, 1)
  assert.equal(saved[1][0].zh, '中文译文 0')
  assert.equal(saved[2][0], null)
  const next = chapterHost()
  const result = await article(next, pages, { translations: saved })
  assert.equal(next.requests.length, 1)
  assert.equal(next.requests[0].input.section, '2 Results')
  assert.equal(next.requests[0].input.previous.at(-1).zh, saved[1][3].zh)
  assert.equal(saved[2][0], null)
  assert.deepEqual(await article(null, pages, {
    translations: result, onProgress: ({ done, total }) => assert.deepEqual([done, total], [0, 0]),
  }), result)
  pages[1].rows[0].text = '2 Updated results'
  await article(next, pages, { translations: result })
  assert.deepEqual(next.requests[1].input.segments.map(row => row.text), ['2 Updated results'])
})

test('reordered IDs, partial checkpoints and resumption never reuse a duplicated or missing id', async () => {
  const pages = [{ number: 2, rows: [{ text: 'First.' }, { text: 'Second.' }] }]
  const ctx = host(() => [{ id: '1', text: '第二。' }, { id: '0', text: '第一。' }])
  assert.deepEqual((await article(ctx, pages))[2].map(row => row.zh), ['第一。', '第二。'])
  const broken = chapterHost(segments => broken.requests.length === 1 ? translated(segments) : [
    { id: 0, text: '冲突' }, { id: 0, text: '重复' }, { id: 1, text: '译文一' }, { id: 2, text: '译文二' }])
  const events = []
  await assert.rejects(article(broken, chapterPages(), { onProgress: value => events.push(value) }), /第 2 页.*2 段.*段号重复/)
  assert.deepEqual(events.map(value => value.done), [0, 1, 1])
  assert.ok(events.at(-1).partial)
  const saved = events.at(-1).translations
  assert.deepEqual(saved[2].map(s => s?.zh), [undefined, '译文一', '译文二', undefined])
  assert.equal(broken.requests.length, 3)
  assert.deepEqual(broken.requests.at(-1).input.segments.map(s => s.id), [0, 3])
  const resume = chapterHost()
  await article(resume, chapterPages(), { translations: saved })
  assert.deepEqual(resume.requests[0].input.segments.map(s => s.text), [0, 3].map(i => chapterPages()[1].rows[i].text))
})

test('small model windows split oversized paragraphs without changing their physical anchors', async () => {
  const ctx = host(translated)
  ctx.llm.resolveModelInfo = async () => ({ context: { contextWindow: 4096 } })
  const text = '重复实验。'.repeat(360)
  const result = await article(ctx, [{ number: 1, rows: [{ text }] }])
  assert.ok(ctx.requests.length > 1)
  assert.ok(ctx.requests.every(r => r.route.maxTokens <= 1230))
  assert.equal(ctx.requests[1].input.previous.at(-1).en, 'English 0')
  assert.equal(ctx.requests.flatMap(r => r.input.segments.map(s => s.text)).join(''), text)
  assert.equal(result[1].length, 1)
  assert.equal(result[1][0].zh, text)
  assert.equal(result[1][0].en.split('English').length - 1, ctx.requests.length)
})

test('cancellation also releases a stalled article capability lookup', async () => {
  const ctx = host(translated)
  ctx.llm.resolveModelInfo = () => new Promise(() => {})
  const controller = new AbortController()
  const pending = article(ctx, chapterPages(), { signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(ctx.requests.length, 0)
})

test('a dozen short pages do not fragment into one call per page or per 32 rows', async () => {
  const ctx = host(translated)
  const pages = Array.from({ length: 12 }, (_, i) => ({
    number: i + 1,
    rows: [
      { kind: 'heading', level: 1, text: (i + 1) + ' Experiments' },
      ...Array.from({ length: 6 }, () => ({ kind: 'body', text: 'We apply a common update to the matrix. '.repeat(7) })),
    ],
  }))
  const result = await article(ctx, pages)
  assert.equal(ctx.requests.length, 1)
  assert.equal(ctx.requests[0].input.segments.length, 84)
  assert.equal(result[12][6].zh, '中文译文 83')
})

test('article translation protects against invalid model limits and provider errors', async () => {
  const ctx = host(translated)
  ctx.llm.resolveModelInfo = async () => ({ defaultMaxTokens: NaN })
  await assert.rejects(article(ctx, chapterPages()), /容量过小/)
  ctx.llm.resolveModelInfo = async () => { throw new Error('private') }
  await assert.rejects(article(ctx, chapterPages()), e => /模型设置/.test(e.message) && !/private/.test(e.message))
  assert.equal(ctx.requests.length, 0)
  const errored = host(translated, 'error')
  await assert.rejects(article(errored, chapterPages()), /当前模型未能完成翻译/)
  assert.equal(errored.requests.length, 1)
})

function prosePages(count) {
  return [{ number: 7, rows: Array.from({ length: count }, (_, i) => ({ text: 'This is example sentence ' + i + '.' })) }]
}

test('accepts common JSON envelopes and retries all and only invalid ids together', async () => {
  const events = []
  const ctx = host(() => ctx.requests.length === 1
    ? '译文如下\n```json\n{"results":[{"id":"3","zh":"第四。"},{"id":0,"translation":"第一。"},{"id":1,"text":"Untranslated."}]}\n```'
    : '{"translations":{"2":"第三。","1":"第二。"}}')
  const result = await article(ctx, prosePages(4), { onProgress: event => events.push(event) })
  assert.deepEqual(ctx.requests.map(r => r.input.segments.map(s => s.id)), [[0, 1, 2, 3], [1, 2]])
  assert.equal(ctx.requests[1].input.previous.at(-1).zh, '第一。')
  assert.deepEqual(events.map(e => [e.done, e.total, !!e.partial]), [[0, 1, false], [0, 1, true], [1, 1, false]])
  assert.equal(events[1].translations[7][2], null)
  assert.deepEqual(result[7].map(r => r.zh), ['第一。', '第二。', '第三。', '第四。'])
})

test('truncation salvages complete records, handles escaped braces and splits just the unfinished tail', async () => {
  const first = { id: 0, text: '第一段含 "引号" 和 }{。' }
  const ctx = host(segments => ctx.requests.length === 1
    ? '{"translations":[' + JSON.stringify(first) + ',{"id":1,"text":"未完成'
    : translated(segments), () => ctx.requests.length === 1 ? 'max-tokens' : 'stop')
  const result = await article(ctx, prosePages(5))
  assert.deepEqual(ctx.requests.map(r => r.input.segments.map(s => s.id)), [[0, 1, 2, 3, 4], [1, 2], [3, 4]])
  assert.deepEqual(result[7].map(r => r.zh), [first.text, '中文译文 1', '中文译文 2', '中文译文 3', '中文译文 4'])
  const optional = host(() => '{"translations":[' + JSON.stringify(first) + '],"terms":[', 'max-tokens')
  assert.equal((await article(optional, prosePages(1)))[7][0].zh, first.text)
  assert.equal(optional.requests.length, 1)
})

test('a single truncated paragraph is split into two bounded calls with the same anchor', async () => {
  const text = 'This is a long paragraph. '.repeat(65)
  const ctx = host(() => ctx.requests.length === 1 ? '{"translations":[' : [{ id: 0, text: '译段' + ctx.requests.length }],
    () => ctx.requests.length === 1 ? 'max-tokens' : 'stop')
  const result = await article(ctx, [{ number: 3, rows: [{ text }] }])
  assert.equal(ctx.requests.length, 3)
  assert.equal(ctx.requests.slice(1).map(r => r.input.segments[0].text).join(' '), text)
  assert.deepEqual(result[3], [{ source: 'en', en: text, zh: '译段2译段3' }])
})

test('does not infer alignment from order, shifted ids or a duplicate dictionary key', async () => {
  for (const bad of ['["译文一","译文二"]', '{"0":"冲突","0":"覆盖","1":"译文二"}',
    '[{"id":1,"text":"译文一"},{"id":2,"text":"译文二"}]']) {
    const ctx = host(() => bad)
    const events = []
    await assert.rejects(article(ctx, prosePages(2), { onProgress: event => events.push(event) }), /2 段未完成/)
    assert.equal(ctx.requests.length, 2)
    assert.equal(events.length, 1)
  }
  const compact = host(s => compact.requests.length === 1 ? translated([s[0], s[2]]) : translated([s[0], s[1]])
    .map((row, id) => ({ ...row, id })))
  await assert.rejects(article(compact, prosePages(4)), /2 段未完成.*模型重排了段号/)
  assert.deepEqual(compact.requests[1].input.segments.map(r => r.id), [1, 3])
})

test('article budgets retries and honors cancellation during a partial checkpoint', async () => {
  const controller = new AbortController()
  const ctx = host(s => translated(s.slice(0, 1)))
  await assert.rejects(article(ctx, prosePages(4), {
    signal: controller.signal,
    onProgress: ({ partial, translations }) => {
      if (!partial) return
      assert.equal(translations[7][0].zh, '中文译文 0')
      controller.abort()
    },
  }), { name: 'AbortError' })
  assert.equal(ctx.requests.length, 1)
  const stuck = host(() => '{"translations":[', 'max-tokens')
  await assert.rejects(article(stuck, prosePages(12)), /12 段未完成.*输出达到长度上限/)
  assert.equal(stuck.requests.length, 3)
})

test('even repeatable coverage errors consume at most four extra calls per article', async () => {
  const pages = Array.from({ length: 5 }, (_, i) => ({ ...chapterPages()[0], number: i + 1 }))
  const ctx = chapterHost(s => translated(s.length === 1 ? s : s.slice(1)))
  const events = []
  await assert.rejects(article(ctx, pages, { onProgress: event => events.push(event) }), /第 5 页.*1 段未完成/)
  assert.deepEqual(ctx.requests.map(r => r.input.segments.length), [4, 1, 4, 1, 4, 1, 4, 1, 4])
  assert.ok(ctx.requests.every(r => r.route.maxTokens <= 5200))
  assert.ok(events.at(-1).partial)
  assert.equal(events.at(-1).translations[5][0], null)
  assert.equal(events.at(-1).translations[5][1].zh, '中文译文 1')
})

test('skips original crops and notation, preserves inline formulae and repairs changed markers', async () => {
  const rows = ['figure', 'meta', 'equation', 'formal', 'code', 'algorithm'].map(kind => ({ kind, text: 'Never send ' + kind }))
  rows.push({ kind: 'body', text: 'Never send the crop', crop: { top: 10 } }, { text: '$a(x) = b(x)$' })
  const source = 'Write $f(x)$, \\(g(y)\\), \\[z^2\\] and `array[k]` in order.'
  rows.push({ text: source }, { text: 'Now finish the test.' })
  const ctx = host(() => ctx.requests.length === 1
    ? [{ id: 0, text: '顺序错误 ⟦PA1⟧、⟦PA0⟧、⟦PA2⟧ 和 ⟦PA3⟧。' }, { id: 1, text: '完成测试。' }]
    : [{ id: 0, text: '依次写出 ⟦PA0⟧、⟦PA1⟧、⟦PA2⟧ 和 ⟦PA3⟧。' }])
  const result = await article(ctx, [{ number: 1, rows }])
  assert.deepEqual(ctx.requests.map(r => r.input.segments.map(s => s.id)), [[0, 1], [0]])
  assert.doesNotMatch(JSON.stringify(ctx.requests[0].input), /Never|array|g\(y\)/)
  assert.ok(result[1].slice(0, -2).every(r => r.zh === r.en))
  assert.equal(result[1].at(-2).en, source)
  assert.equal(result[1].at(-2).zh, '依次写出 $f(x)$、\\(g(y)\\)、\\[z^2\\] 和 `array[k]`。')
})

test('a short repair restarting sparse ids cannot checkpoint a shifted paragraph', async () => {
  const ctx = host(s => ctx.requests.length === 1 ? translated([s[0], s[2], s[4]]) :
    [{ id: 0, text: '错位甲' }, { id: 1, text: '错位乙' }])
  const events = []
  await assert.rejects(article(ctx, prosePages(6), { onProgress: e => events.push(e) }), /3 段未完成.*重排/)
  assert.deepEqual(ctx.requests[1].input.segments.map(s => s.id), [1, 3, 5])
  assert.equal(events.at(-1).translations[7][1], null)
})
