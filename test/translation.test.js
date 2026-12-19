import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { paragraphs, sourceLanguage, translatePage } from '../lib/translation.js'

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
            yield { type: 'finish', reason: { kind: finish } }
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
