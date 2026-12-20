import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import fs, { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { apply } from '../index.js'
import { Notebook } from '../lib/notebook.js'

const article = { kind: 'text', data: '样本分析\n摘要\n比较两种方法。\f实验结果\n差异为 5。', record: true }
const owner = { principal: { kind: 'owner' } }

// Exercise the registered route and session listeners without a network server or profile.
function mount(t) {
  const home = mkdtempSync(join(tmpdir(), 'paper-atlas-host-'))
  const listeners = new Map()
  const sessions = new Map(['alpha', 'beta'].map(id => [id, { id, header: {} }]))
  const disposers = []
  let route
  const ctx = {
    sessions,
    agents: { get: () => ({ model: { current: () => ({ provider: 'mock', model: 'test' }) } }) },
    llm: { prepareCall: t.mock.fn(async () => { throw new Error('unexpected model call') }) },
    on(name, listener) { listeners.set(name, listener) },
    effect(start) { disposers.push(start()) },
    webServer: { register(value) { route = value; return () => { route = undefined } } },
  }
  t.after(() => {
    for (const dispose of disposers.reverse()) dispose()
    rmSync(home, { recursive: true, force: true })
  })
  const previous = process.env.DSH_HOME
  try {
    process.env.DSH_HOME = home
    apply(ctx)
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
  assert.equal(route.path, '/paper-atlas/v1')
  assert.equal(route.auth, 'required')

  async function api(action, fields = {}, code = 200, peer = owner) {
    const bytes = Buffer.from(JSON.stringify({ action, session: 'alpha', ...fields }))
    const req = Readable.from([bytes.subarray(0, 9), bytes.subarray(9)])
    req.method = 'POST'
    req.headers = { 'content-type': 'application/json; charset=utf-8', 'content-length': String(bytes.length) }
    let status, result
    await route.handler(req, {
      writeHead(n) { status = n },
      end(data) { result = JSON.parse(data) },
    }, peer)
    assert.equal(status, code, result?.error ?? action)
    return result
  }

  api.confirmed = async (task, fields, code = 200) => {
    const { consent } = await api('model-plan', { ...fields, task })
    return api(task, { maxRepairs: 4, ...fields, consent }, code)
  }

  function beginTurn(n, question, answer, { session = 'alpha', reason = 'completed', interrupted, source = 'user', target = sessions.get(session) } = {}) {
    let seq = n * 10
    const emit = (type, data) => listeners.get('session/event')(target, { type, data, seq: ++seq, time: 100000 + seq })
    const text = value => ({ type: 'text', text: value })
    emit('turn/start', { turn: n })
    emit('user/message', { role: 'user', source: { kind: 'runtime-context' }, content: [text('背景注入')] })
    emit('user/message', { role: 'user', source: { kind: source }, content: [text(question)] })
    return () => {
      emit('tool/result', { content: [text('工具输出')] })
      emit('assistant/message', {
        turn: n, step: 1, interrupted,
        message: { role: 'assistant', content: [{ type: 'reasoning', text: '隐藏内容' }, text(answer)] },
      })
      emit('turn/end', { turn: n, reason: { kind: reason } })
    }
  }

  function reopen() {
    listeners.get('session/disposed')(sessions.get('alpha'))
    sessions.set('alpha', { id: 'alpha', header: {} })
  }
  const emit = (type, data, seq) => listeners.get('session/event')(sessions.get('alpha'), { type, data, seq, time: 100000 + seq })
  const turn = (...args) => beginTurn(...args)()
  return { home, ctx, api, turn, beginTurn, reopen, emit }
}

test('reuses a legacy session in place and understands old and new citation markers', async t => {
  const { home, api, turn, reopen } = mount(t)
  const { doc } = await api('open', article)
  const id = doc.paper.id
  turn(1, '改名前的讨论', '旧笔记')
  reopen()
  const atlas = join(home, 'paper-atlas')
  const legacy = join(home, 'paperlens')
  renameSync(atlas, legacy)
  const md = join(legacy, readdirSync(legacy)[0], id, 'notes.md')
  writeFileSync(md, '我校订的旧笔记')
  turn(2, '[PaperLens:' + id + ':p2:r16] 旧链接', '旧定位')
  turn(3, '[PaperAtlas:' + id + ':p1:r8] 新链接', '新定位')
  reopen()
  const notes = (await api('state')).doc.notes
  assert.deepEqual(notes.map(n => n.title), ['改名前的讨论', '旧链接', '新链接'])
  assert.deepEqual(notes.slice(1).map(n => [n.page, n.snapshot.rank]), [[2, 16], [1, 8]])
  assert.equal(readFileSync(md, 'utf8'), '我校订的旧笔记')
  assert.equal(existsSync(atlas), false)
  await api('open', { ...article, session: 'beta' })
  assert.equal(readdirSync(atlas).length, 1)
})

test('switching paper or starting recording mid-answer cannot capture an earlier question', async t => {
  const { api, emit } = mount(t)
  for (const turn of [1, 2]) {
    emit('turn/start', { turn }, turn * 10)
    emit('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: '先前的问题' }] }, turn * 10 + 1)
    await api('open', { ...article, data: '新论文' + turn })
    emit('assistant/message', { message: { content: [{ type: 'text', text: '先前的答复' }] } }, turn * 10 + 2)
    emit('turn/end', { turn, reason: { kind: 'completed' } }, turn * 10 + 3)
    assert.deepEqual((await api('state')).doc.notes, [])
  }
})

test('an opt-in before the first arXiv link captures the initiating turn only after import', async t => {
  const { api, turn } = mount(t)
  const finish = deferredPaper(t)
  await api('settings', { auto: true, record: true, ai: false })
  turn(1, '还没选论文', '略过')
  turn(2, '一起读 arXiv:1706.03762', '第一条讨论')
  await finish()
  const current = await api('state')
  assert.equal(current.autoOpened, '1706.03762')
  assert.deepEqual(current.doc.notes.map(n => n.answer), ['第一条讨论'])
  const { id } = current.doc.paper
  turn(3, '[PaperAtlas:' + id + ':p1] 引用 arXiv:2402.12345，是什么意思？', '这是文内引用')
  assert.equal((await api('state')).doc.notes.at(-1).answer, '这是文内引用')
})

test('unbound conversations only suggest arXiv, without network, disk or model requests', async t => {
  const { home, ctx, api, turn } = mount(t)
  const fetch = t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected download'))
  await api('state', {}, 403, { principal: { kind: 'guest' } })
  await api('state', { session: 'missing' }, 404)
  turn(1, '请解读 arXiv:1706.03762', '答复')
  const result = await api('state')
  assert.equal(result.candidate, '1706.03762')
  assert.equal(result.doc, null)
  assert.equal(result.record, false)
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
  assert.deepEqual(readdirSync(home), [])
})

test('records only completed, visible human turns once, with paper, session and page boundaries', async t => {
  const { ctx, api, turn } = mount(t)
  const { doc, version } = await api('open', article)
  const tag = '[PaperAtlas:' + doc.paper.id + ':p2:r16]'
  assert.equal((await api('state', { since: version })).doc, undefined)
  assert.equal((await api('state', { summary: true })).doc, undefined)
  turn(1, tag + ' 差异是多少？', '数值是 5。')
  turn(1, tag + ' 差异是多少？', '重复事件')
  turn(2, '中止的问题', '不完整', { reason: 'aborted', interrupted: true })
  turn(3, '失败的问题', '错误', { reason: 'error' })
  turn(4, '自动消息', '非人工对话', { source: 'runtime-context' })
  turn(5, '[PaperAtlas:000000000000000000000000:p2] 旧论文', '另一篇文章')
  turn(6, '另一会话', '另一答复', { session: 'beta' })
  ctx.sessions.set('child', { id: 'child', header: { origin: 'subagent' } })
  await api('open', { ...article, session: 'child' })
  turn(7, '子任务', '子任务输出', { session: 'child' })
  const state = await api('state', { since: version })
  assert.equal(state.doc.notes.length, 1)
  const [note] = state.doc.notes
  assert.equal(note.page, 2)
  assert.deepEqual(note.snapshot, { rank: 16 })
  assert.equal(note.title, '差异是多少？')
  assert.equal(note.answer, '数值是 5。')
  assert.doesNotMatch(JSON.stringify(note), /背景注入|工具输出|隐藏内容/)
  assert.equal((await api('state', { session: 'beta' })).active, false)
  assert.deepEqual((await api('state', { session: 'child' })).doc.notes, [])
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
})

test('pause, resume, duplicate handling and personal edits survive session disposal and paper switching', async t => {
  const { api, turn, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  await api('settings', { record: false, auto: false, ai: false })
  reopen()
  turn(1, '暂停期间', '跳过')
  assert.equal((await api('state')).record, false)
  await api('settings', { record: true })
  turn(2, '继续记录', '此处保留')
  reopen()
  turn(2, '重放', '不重复')
  const { doc } = await api('state')
  assert.deepEqual(doc.notes.map(n => n.question), ['继续记录'])
  const { id } = doc.notes[0]
  await api('save', { paper, id, kind: 'idea', title: '实验想法', body: '再做一轮对照' })
  await api('open', { ...article, data: '第二篇论文' })
  await api('remove', { paper, id }, 400)
  await api('export', { paper }, 400)
  assert.deepEqual((await api('state')).doc.notes, [])
  const restored = (await api('open', article)).doc.notes[0]
  assert.equal(restored.body, '再做一轮对照')
  assert.equal(restored.edited, true)
  await api('remove', { paper, id })
  reopen()
  assert.deepEqual((await api('state')).doc.notes, [])
})

test('an opted-in arXiv download failure leaves the previous paper and notes intact', async t => {
  const { api, turn } = mount(t)
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  const { doc } = await api('open', article)
  turn(1, '当前论文', '讨论内容')
  await api('settings', { auto: true, record: true })
  turn(2, '读 arXiv:1706.03762', '另一篇论文的讨论')
  await setImmediate()
  const state = await api('state')
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(fetch.mock.calls[0].arguments[0], 'https://arxiv.org/pdf/1706.03762')
  assert.match(state.error, /arXiv/)
  assert.equal(state.importing, false)
  assert.equal(state.doc.paper.id, doc.paper.id)
  assert.deepEqual(state.doc.notes.map(n => n.question), ['当前论文'])
})

// Delay the network response until the desired turns/settings have been observed.
// Mock only the PDF conversion process, so these queue tests also run without Poppler.
function deferredPaper(t) {
  const response = Promise.withResolvers()
  const fetch = t.mock.method(globalThis, 'fetch', () => response.promise)
  const convert = t.mock.method(childProcess, 'execFile', (_command, _args, _options, done) => {
    const stdin = new PassThrough()
    stdin.once('finish', () => done(null, '新论文\n新的摘要。', ''))
    return { stdin }
  })
  syncBuiltinESMExports()
  t.after(() => {
    convert.mock.restore()
    syncBuiltinESMExports()
  })
  return async () => {
    assert.equal(fetch.mock.callCount(), 1)
    response.resolve(new Response('%PDF-1.4 mocked'))
    await setImmediate()
  }
}

test('automatic import preserves ordered turns and untagged follow-ups, excluding replays and other papers', async t => {
  const { api, turn, reopen } = mount(t)
  const finish = deferredPaper(t)
  await api('open', { ...article, auto: true })
  turn(1, '读 arXiv:1706.03762', '最初的问题')
  assert.equal((await api('state')).importing, true)
  turn(2, '它的主要方法呢？', '无编号追问')
  turn(2, '它的主要方法呢？', '重复事件')
  turn(3, 'arXiv:1706.03762 有哪些限制？', '带编号追问')
  turn(4, 'arXiv:2402.12345 有哪些限制？', '另一篇论文')
  await finish()
  const state = await api('state')
  assert.equal(state.importing, false)
  assert.equal(state.doc.paper.source, 'https://arxiv.org/abs/1706.03762')
  assert.deepEqual(state.doc.notes.map(n => n.answer), ['最初的问题', '无编号追问', '带编号追问'])
  reopen()
  assert.deepEqual((await api('state')).doc.notes, state.doc.notes)
})

test('turning off automatic import while downloading wins even when recording and AI stay enabled', async t => {
  const { ctx, api, turn, reopen } = mount(t)
  const finish = deferredPaper(t)
  const { doc } = await api('open', article)
  await api('settings', { auto: true, record: true })
  await api.confirmed('enable-notes', { paper: doc.paper.id, limit: 5 })
  turn(1, '读 arXiv:1706.03762', '已取消的导入')
  assert.equal((await api('state')).importing, true)
  await api('settings', { auto: false })
  await finish()
  const state = await api('state')
  assert.equal(state.importing, false)
  assert.equal(state.error, '')
  assert.equal(state.auto, false)
  assert.equal(state.record, true)
  assert.equal(state.noteAI, true)
  assert.deepEqual(state.doc, doc)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
  reopen()
  const restored = await api('state')
  assert.equal(restored.auto, false)
  assert.deepEqual(restored.doc, doc)
})

test('persisted exports match the owner API and a manual Markdown edit is preserved', async t => {
  const { home, api, turn, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  turn(1, '这一点怎么理解？', '原始回答文本')
  const { id } = (await api('state')).doc.notes[0]
  await api('save', { id, paper, title: '我的记录', body: '精简观点', kind: 'discussion' })
  const root = join(home, 'paper-atlas')
  const dir = join(root, readdirSync(root)[0], paper)
  const read = file => readFileSync(join(dir, file), 'utf8')
  for (const format of ['md', 'html']) {
    const { content } = await api('export', { paper, format })
    assert.equal(read('notes.' + format), content)
    assert.match(content, /精简观点/)
    assert.doesNotMatch(content, /原始回答文本/)
    assert.match((await api('export', { paper, format, includeTranscript: true })).content, /原始回答文本/)
  }
  writeFileSync(join(dir, 'notes.md'), '外部编辑内容')
  await api('save', { paper, page: 1, title: '独立想法', body: '手动笔记', kind: 'personal' })
  reopen()
  const { doc } = await api('state')
  assert.equal(doc.externalEdit, true)
  assert.equal(read('notes.md'), '外部编辑内容')
  assert.match(read('notes.generated.md'), /手动笔记/)
  assert.deepEqual(JSON.parse(read('state.json')), doc)
})

test('model results do not overwrite manual edits and pausing cancels queued work', async t => {
  const { ctx, api, turn } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const blocked = Promise.withResolvers()
  let pendingSignal
  ctx.llm.prepareCall.mock.mockImplementation(async (config, signal) => {
    pendingSignal = signal
    return {
      config,
      async *stream() {
        await blocked.promise
        const text = JSON.stringify({ kind: 'discussion', title: '模型标题', body: '模型结论', page: null })
        yield { type: 'text-delta', index: 0, text }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
  })
  await api.confirmed('enable-notes', { paper, limit: 5 })
  turn(1, '提问一', '回答一')
  const pending = await api('state')
  assert.equal(pending.busy, 1)
  await api('save', { paper, id: pending.doc.notes[0].id, title: '人工标题', body: '人工判断' })
  blocked.resolve()
  await setImmediate()
  assert.equal((await api('state')).doc.notes[0].body, '人工判断')
  turn(2, '提问二', '回答二')
  await setImmediate()
  assert.equal((await api('state')).doc.notes[1].body, '模型结论')
  ctx.llm.prepareCall.mock.mockImplementation(async (_, signal) => {
    pendingSignal = signal
    return new Promise(() => {})
  })
  turn(3, '提问三', '回答三')
  turn(4, '提问四', '回答四')
  await setImmediate()
  assert.equal(pendingSignal.aborted, false)
  const paused = await api('settings', { record: false })
  assert.equal(pendingSignal.aborted, true)
  assert.equal(paused.busy, 0)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 3)
  assert.match(paused.doc.notes.at(-1).body, /回答四/)
})

test('guide generation and retrying a local note use the active session and survive reopening', async t => {
  const { ctx, api, turn, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  turn(1, '样本是多少？', '数量未知。')
  const [note] = (await api('state')).doc.notes
  assert.equal(note.fallback, true)
  await api('analyze', { paper }, 400)
  const guide = {
    overview: '对比两种方法',
    sections: [{ title: '实验效果', body: '差异为 5。', page: 2, quote: '差异为 5。', steps: ['比较两组数据'] }],
    questions: ['适用条件是什么？'],
    quiz: [{ question: '实验差异是多少？', choices: ['3', '5', '8'], answer: 1, explanation: '原文给出差值。', page: 2 }],
  }
  const modelNote = { title: '样本数', kind: 'question', body: '需要核对样本数。', page: null }
  const requests = []
  ctx.llm.prepareCall.mock.mockImplementation(async config => ({
    config,
    async *stream(options) {
      requests.push(options.sessionId)
      const output = requests.length === 1 ? guide : modelNote
      yield { type: 'text-delta', index: 0, text: JSON.stringify(output) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }))
  await api.confirmed('analyze', { paper })
  await api.confirmed('retry', { paper, id: note.id })
  await setImmediate()
  assert.deepEqual(requests, ['alpha', 'alpha'])
  reopen()
  const { doc } = await api('state')
  assert.deepEqual(doc.guide, guide)
  assert.equal(doc.notes[0].id, note.id)
  assert.equal(doc.notes[0].body, modelNote.body)
  assert.equal(doc.notes[0].fallback, false)
  assert.match((await api('export', { paper, format: 'html' })).content, /实验差异是多少？/)
  ctx.llm.prepareCall.mock.mockImplementation(async () => { throw Error('offline') })
  await api.confirmed('retry', { paper, id: note.id })
  await setImmediate()
  const failed = await api('state')
  assert.match(failed.error, /已保留上一次笔记/)
  assert.deepEqual(failed.doc.notes, doc.notes)
})

test('repairing a guide requires a fresh, single-use grant and preserves the verified sections', async t => {
  const { ctx, api } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const section = { title: '实验效果', body: '差异为 5。', page: 2, quote: '差异为 5。' }
  let count = 0
  ctx.llm.prepareCall.mock.mockImplementation(async config => ({
    config,
    async *stream() {
      const output = count++ === 0 ? {
        overview: '实验对比', sections: [section, { title: '研究目标', body: '作者比较两种方法。', page: 1 }],
      } : { sections: [{ id: 1, quote: '比较两种方法。', page: 1 }] }
      yield { type: 'text-delta', index: 0, text: JSON.stringify(output) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }))
  await api('model-plan', { paper, task: 'supplement' }, 400)
  await api.confirmed('analyze', { paper })
  await setImmediate()
  assert.equal((await api('state')).doc.guide.repair.length, 1)
  await api('supplement', { paper }, 400)
  const grant = await api('model-plan', { paper, task: 'supplement' })
  const stale = await api('model-plan', { paper, task: 'supplement' })
  assert.equal(count, 1)
  await api('supplement', { paper, consent: grant.consent })
  await setImmediate()
  await api('supplement', { paper, consent: grant.consent }, 400)
  await api('supplement', { paper, consent: stale.consent }, 400)
  assert.equal(count, 2)
  const { doc, usage } = await api('state')
  assert.equal(usage.guide.calls, 2)
  assert.deepEqual(doc.guide.sections[0], section)
  assert.equal(doc.guide.sections[1].quote, '比较两种方法。')
  assert.equal(doc.guide.repair, undefined)
})

const bilingualArticle = { kind: 'text', data: 'The sample was small.\n\n结果仍不确定。\fA second page.' }

test('glossary edits are paper-local, survive restart, and never silently invalidate old translations', async t => {
  const { ctx, api, reopen } = mount(t)
  const { doc } = await api('open', bilingualArticle)
  const paper = doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  const term = { paper, en: 'sample', zh: '样本' }
  await api('save-term', term, 400)
  calls[0].respond(['样品很小。', 'The outcome remains uncertain.', '第二页。'])
  await setImmediate()
  await api('save-term', term, 403, { principal: { kind: 'guest' } })
  await api('save-term', { ...term, paper: 'stale' }, 400)
  await api('save-term', term)
  reopen()
  const saved = await api('state')
  const [{ id, count, missing }] = saved.glossary.approved
  assert.deepEqual([count, missing, saved.glossary.conflicts], [1, 1, 1])
  assert.equal(calls.length, 1)
  assert.equal(saved.doc.translations[1][0].zh, '样品很小。')
  const refresh = { paper, refreshTerms: true }
  await api.confirmed('translate-article', refresh)
  await setImmediate()
  assert.equal(calls[1].input.segments.length, 1)
  calls[1].respond([])
  await setImmediate()
  calls[2].respond([])
  await setImmediate()
  assert.deepEqual((await api('state')).doc.translations, saved.doc.translations)
  await api.confirmed('translate-article', refresh)
  await setImmediate()
  calls[3].respond(['⟦PA0⟧很小。'])
  await setImmediate()
  const updated = await api('state')
  assert.equal(updated.glossary.conflicts, 0)
  assert.equal(updated.doc.translations[1][0].zh, '样本很小。')
  assert.equal(updated.doc.translated, true)
  assert.deepEqual(updated.doc.translations[2], saved.doc.translations[2])
  const other = await api('open', article)
  assert.deepEqual(other.glossary.approved, [])
  await api('remove-term', { paper, id }, 400)
})

const pairs = [
  { source: 'en', en: 'The sample was small.', zh: '样本量很小。' },
  { source: 'zh', zh: '结果仍不确定。', en: 'The outcome remains uncertain.' },
]

// Hold each response independently, including after cancellation, to simulate a
// slow provider returning out of order without real network or model access.
function translationCalls(ctx, reports = []) {
  const calls = []
  ctx.llm.prepareCall.mock.mockImplementation(async (config, signal) => ({
    config,
    async *stream(options) {
      const { promise, resolve } = Promise.withResolvers()
      const input = JSON.parse(options.messages[0].content[0].text)
      calls.push({ input, signal, respond: resolve })
      const translations = (await promise).map((text, id) => ({ id, text }))
      for (const usage of reports) yield { type: 'usage', usage }
      yield { type: 'text-delta', index: 0, text: JSON.stringify({ translations }) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }))
  return calls
}

for (const mode of ['chapter', 'terminology']) {
  test(mode + ' replacement does not publish the new text if local state cannot be written', async t => {
    const { ctx, api, reopen } = mount(t)
    const { doc, chapters } = await api('open', bilingualArticle)
    const paper = doc.paper.id
    const calls = translationCalls(ctx)
    await api.confirmed('translate-article', { paper })
    await setImmediate()
    calls[0].respond(['样品很小。', pairs[1].en, '第二页。'])
    await setImmediate()
    const refreshTerms = mode === 'terminology'
    if (refreshTerms) await api('save-term', { paper, en: 'sample', zh: '样本' })
    const targeting = refreshTerms ? { refreshTerms } : { chapter: chapters[0].id, replace: true }
    const before = await api('state')
    await api.confirmed('translate-article', { paper, ...targeting })
    await setImmediate()
    const failing = t.mock.method(Notebook.prototype, 'commit', () => { throw new Error('disk full') })
    calls[1].respond(refreshTerms ? ['⟦PA0⟧很小。'] : ['样本很小。', pairs[1].en, '另一页。'])
    await setImmediate()
    failing.mock.restore()
    const after = await api('state')
    assert.match(after.translation.error, /保存失败.*旧译文已保留/)
    assert.deepEqual(after.doc.translations, before.doc.translations)
    reopen()
    assert.deepEqual((await api('state')).doc.translations, before.doc.translations)
  })
}

test('term refresh counts only affected passages, preserves annotations and leaves other chapters pending', async t => {
  const { ctx, api, reopen } = mount(t)
  const start = await api('open', { kind: 'text', data: 'Introduction\nThe lake froze.\fResults\nThe lake melted.' })
  const paper = start.doc.paper.id
  const [first, last] = start.chapters
  const calls = translationCalls(ctx, [{ inputTokens: 10, outputTokens: 4 }])
  await api.confirmed('translate-article', { paper, chapter: first.id })
  await setImmediate()
  calls[0].respond(['引言', '湖水结冰。'])
  await setImmediate()
  await api('save-term', { paper, en: 'lake', zh: '湖泊' })
  await api('translate-article', { paper, chapter: first.id, refreshTerms: true }, 400)
  await api.confirmed('translate-article', { paper, refreshTerms: true })
  await setImmediate()
  assert.deepEqual(calls[1].input.segments.map(s => s.text), ['The ⟦PA0⟧ froze.'])
  const annotated = await api('annotate', { paper, page: 1, source: 'text', i: 1, start: 4, end: 8,
    quote: 'lake', comment: '用术语表里的译法', color: 'mint' })
  assert.equal(annotated.translation.refreshTerms, true)
  assert.equal(annotated.doc.translations[1][1].zh, '湖水结冰。')
  calls[1].respond(['⟦PA0⟧结冰。'])
  await setImmediate()
  reopen()
  const state = await api('state')
  assert.equal(state.doc.translations[1][1].zh, '湖泊结冰。')
  assert.deepEqual(state.doc.annotations, annotated.doc.annotations)
  assert.equal(state.glossary.conflicts, 0)
  assert.equal(state.doc.translated, false)
  assert.deepEqual(state.chapters.map(c => c.done), [2, 0])
  const log = state.doc.translationLog
  assert.equal(log.job.refreshTerms, true)
  assert.deepEqual(log.recent[0].chapters, [first.id])
  assert.deepEqual([log.calls, log.input, log.output], [2, 20, 8])
  await api.confirmed('translate-article', { paper, chapter: last.id })
  await setImmediate()
  assert.deepEqual(calls[2].input.segments.map(s => s.text), ['Results', 'The ⟦PA0⟧ melted.'])
  calls[2].respond(['结果', '⟦PA0⟧融化了。'])
  await setImmediate()
  assert.equal((await api('state')).doc.translated, true)
})

test('translation center keeps interrupted calls when reopening the same paper', async t => {
  const { ctx, api, reopen } = mount(t)
  const { doc, chapters } = await api('open', bilingualArticle)
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper: doc.paper.id, chapter: chapters[0].id })
  await setImmediate()
  await api('open', bilingualArticle)
  assert.ok(calls[0].signal.aborted)
  reopen()
  const { translationLog } = (await api('state')).doc
  assert.equal(translationLog.calls, 1)
  assert.equal(translationLog.job.status, 'paused')
  assert.equal(translationLog.job.chapter, chapters[0].id)
})

test('translation center counts real calls and replaces one chapter atomically', async t => {
  const { ctx, api, reopen } = mount(t)
  const start = await api('open', { kind: 'text', data: 'Introduction\nThe lake froze.\fResults\nThe ice melted.' })
  const { id: paper } = start.doc.paper
  const [intro, results] = start.chapters
  assert.deepEqual(start.chapters.map(c => c.total), [2, 2])
  const calls = translationCalls(ctx, [{ inputTokens: 8, outputTokens: 0 }, { inputTokens: 8, outputTokens: 4 }])
  await api('translate-article', { paper, chapter: 'indefinite' }, 400)
  await api('translate-article', { paper, replace: true }, 400)
  const request = { paper, chapter: results.id }
  await api.confirmed('translate-article', request)
  await setImmediate()
  assert.deepEqual(calls[0].input.segments.map(s => s.text), ['Results', 'The ice melted.'])
  calls[0].respond(['结果', '冰融化了。'])
  await setImmediate()
  const partial = await api('state')
  assert.deepEqual(partial.chapters.map(c => c.done), [0, 2])
  assert.equal(partial.doc.translated, false)
  assert.equal(partial.doc.translationLog.input, 8)
  assert.equal(partial.doc.translationLog.reported, 1)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  assert.deepEqual(calls[1].input.segments.map(s => s.text), ['Introduction', 'The lake froze.'])
  calls[1].respond(['引言', '湖水结冰了。'])
  await setImmediate()
  const before = await api('state')
  assert.equal(before.doc.translated, true)
  const replace = { ...request, replace: true }
  await api.confirmed('translate-article', replace)
  await api('translate-article', { paper, chapter: intro.id }, 400)
  await setImmediate()
  calls[2].respond(['新结果'])
  await setImmediate()
  assert.deepEqual((await api('state')).doc.translations, before.doc.translations)
  calls[3].respond([])
  await setImmediate()
  reopen()
  const failed = await api('state')
  assert.deepEqual(failed.doc.translations, before.doc.translations)
  const log = failed.doc.translationLog
  assert.equal(log.job.status, 'error')
  assert.match(log.job.error, /旧译文已保留/)
  assert.deepEqual([log.calls, log.repairs, log.input, log.output], [4, 1, 32, 16])
  await api.confirmed('translate-article', replace)
  await setImmediate()
  calls[4].respond(['实验结果', '冰层融化。'])
  await setImmediate()
  const final = await api('state')
  assert.deepEqual(final.doc.translations[1], before.doc.translations[1])
  assert.equal(final.doc.translations[2][1].zh, '冰层融化。')
  assert.equal(final.doc.translationLog.job.status, 'done')
})

test('translation center distinguishes missing usage from zero, and interrupted replacement from completion', async t => {
  const { ctx, api, reopen } = mount(t)
  const { doc, chapters } = await api('open', bilingualArticle)
  const paper = doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  calls[0].respond([pairs[0].zh, pairs[1].en, '第二页。'])
  await setImmediate()
  await api.confirmed('translate-article', { paper, chapter: chapters[0].id, replace: true })
  await setImmediate()
  await api('pause-translation', { paper })
  calls[1].respond(['不会被应用。'])
  await setImmediate()
  reopen()
  const final = (await api('state')).doc
  assert.deepEqual(final.translations[1], pairs)
  assert.equal(final.translationLog.job.status, 'paused')
  assert.equal(final.translationLog.calls, 2)
  assert.equal(final.translationLog.reported, 0)
  assert.equal(final.translationLog.recent[0].input, undefined)
})

test('page and translate check ownership, active paper, page number and AI setting before dispatch', async t => {
  const { ctx, api } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const page = { paper, page: 1 }
  const first = await api('page', page)
  assert.deepEqual(first.rows, pairs.map(row => ({ source: row.source, text: row[row.source] })))
  assert.equal(first.translated, undefined)
  assert.match((await api('translate', page, 400)).error, /请先确认/)
  for (const action of ['page', 'translate']) {
    await api(action, page, 403, { principal: { kind: 'guest' } })
    for (const invalid of [0, -1, 1.5, 3, '1', null]) {
      assert.match((await api(action, { paper, page: invalid }, 400)).error, /页码/)
    }
  }
  await api('open', article)
  for (const action of ['page', 'translate']) assert.match((await api(action, page, 400)).error, /论文已切换/)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
})

test('coalesces same-page translations and preserves aligned HTML and cached pairs after reopening offline', async t => {
  const { ctx, api, reopen, home } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const page = { paper, page: 1 }
  const calls = translationCalls(ctx)
  const first = api.confirmed('translate', page)
  const duplicate = api.confirmed('translate', page)
  await setImmediate()
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].input.segments, [
    { id: 0, text: pairs[0].en, target: 'zh' }, { id: 1, text: pairs[1].zh, target: 'en' },
  ])
  calls[0].respond([pairs[0].zh, pairs[1].en])
  for (const result of await Promise.all([first, duplicate])) assert.deepEqual(result.translated, pairs)
  assert.deepEqual((await api('translate', page)).translated, pairs)
  assert.equal((await api('page', { paper, page: 2 })).translated, undefined)
  await api('settings', { ai: false })
  reopen()
  assert.deepEqual((await api('page', page)).translated, pairs)
  assert.deepEqual((await api('translate', page)).translated, pairs)
  await api('translate', { paper, page: 2 }, 400)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 1)
  const { content } = await api('export', { paper, format: 'html' })
  assert.match(content, /样本量很小。/)
  assert.match(content, /The outcome remains uncertain\./)
  assert.match(content, /data-lang="both"/)
  const root = join(home, 'paper-atlas')
  assert.equal(readFileSync(join(root, readdirSync(root)[0], paper, 'notes.html'), 'utf8'), content)
  await api('open', { ...bilingualArticle, session: 'beta' })
  assert.equal((await api('page', { ...page, session: 'beta' })).translated, undefined)
})

test('changing pages cancels the pending translation and a late reply cannot replace the new page', async t => {
  const { ctx, api, reopen } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const calls = translationCalls(ctx)
  const first = api.confirmed('translate', { paper, page: 1 }, 400)
  await setImmediate()
  const next = api.confirmed('translate', { paper, page: 2 })
  await setImmediate()
  assert.equal(calls.length, 2)
  assert.equal(calls[0].signal.aborted, true)
  assert.equal(calls[1].signal.aborted, false)
  calls[1].respond(['第二页。'])
  const result = await next
  assert.deepEqual(result.translated, [{ source: 'en', zh: '第二页。', en: 'A second page.' }])
  calls[0].respond([pairs[0].zh, pairs[1].en])
  await first
  await setImmediate()
  reopen()
  assert.equal((await api('page', { paper, page: 1 })).translated, undefined)
  assert.deepEqual((await api('page', { paper, page: 2 })).translated, result.translated)
})

test('disabling AI or switching papers discards in-flight translations even when a reply arrives later', async t => {
  const { ctx, api, reopen } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const calls = translationCalls(ctx)
  for (const changePaper of [false, true]) {
    const pending = api.confirmed('translate', { paper, page: 1 }, 400)
    await setImmediate()
    const call = calls.at(-1)
    assert.equal(call.signal.aborted, false)
    if (changePaper) await api('open', article)
    else await api('settings', { ai: false })
    assert.equal(call.signal.aborted, true)
    call.respond([pairs[0].zh, pairs[1].en])
    await pending
    await setImmediate()
    reopen()
    const active = (await api('state')).doc.paper.id
    assert.equal(active !== paper, changePaper)
    assert.equal((await api('page', { paper: active, page: 1 })).translated, undefined)
  }
  await api('open', bilingualArticle)
  assert.equal((await api('page', { paper, page: 1 })).translated, undefined)
})

const lesson = readFileSync(new URL('../scripts/fixture/lora.pdf', import.meta.url))
const withPdf = {
  skip: ['pdftotext', 'pdftoppm'].every(bin => childProcess.spawnSync(bin, ['-v']).status === 0) ? false : '需要 Poppler',
}

test('a PDF persists across restarts and its image only ships in opted-in downloads', withPdf, async t => {
  const { home, api, reopen } = mount(t)
  const data = lesson.toString('base64')
  const input = { kind: 'pdf', name: 'lesson.pdf', data, ai: false }
  const { paper } = (await api('open', input)).doc
  assert.equal(paper.pdf, true)
  assert.equal(paper.pageCount, 1)
  assert.match(paper.title, /trained|trainable parameters/)
  const root = join(home, 'paper-atlas')
  const dir = join(root, readdirSync(root)[0], paper.id)
  const source = join(dir, 'source.pdf')
  const state = join(dir, 'state.json')
  assert.deepEqual(readFileSync(source), lesson)
  const raw = readFileSync(state, 'utf8')
  assert.equal(raw.includes(data), false)
  const page = { paper: paper.id, page: 1 }
  await api('save', { ...page, title: '记下这张图', body: '矩阵尺寸' })
  reopen()
  const rendered = await api('page', page)
  assert.match(rendered.image, /^data:image\/png;base64,/)
  assert.equal(rendered.rows.length, 9)
  assert.equal(rendered.language, 'en')
  assert.equal(rendered.height, 1900)
  await api('settings', { record: false })
  const download = { ...page, format: 'html' }
  assert.doesNotMatch((await api('export', download)).content, /data:image\/png;base64,/)
  assert.ok((await api('export', { ...download, includeImages: true })).content.includes(rendered.image))
  const illustrated = (await api('export', { ...download, includeFigures: true })).content
  assert.match(illustrated, /class="plate"/)
  assert.match(illustrated, /data:image\/png;base64,/)
  assert.ok(!illustrated.includes(rendered.image), 'a standalone crop should not contain the entire page')
  assert.doesNotMatch(readFileSync(state, 'utf8'), /data:image\/png;base64,/)
  await api('page', { ...page, page: 2 }, 400)
  await api('pdf', { ...page, paper: 'another' }, 400)
  renameSync(source, join(dir, 'old.pdf'))
  reopen()
  const missing = await api('page', page)
  assert.match(missing.issue, /重新导入/)
  assert.match(missing.rows[0].text, /LoRA/)
  const original = JSON.parse(readFileSync(state, 'utf8'))
  delete original.paper.pdf
  delete original.paper.pageCount
  writeFileSync(state, JSON.stringify(original))
  reopen()
  const recovered = (await api('open', input)).doc
  assert.equal(recovered.paper.pdf, true)
  assert.equal(recovered.notes[0].body, '矩阵尺寸')
  assert.deepEqual(readFileSync(source), lesson)
})

test('one document job persists both pages, survives scrolling and is reused after restart', async t => {
  const { ctx, api, reopen } = mount(t)
  const { id: paper } = (await api('open', bilingualArticle)).doc.paper
  const calls = translationCalls(ctx)
  await api('translate-article', { paper }, 400)
  await api('translate-article', { paper }, 403, { principal: { kind: 'guest' } })
  await api('translate-article', { paper: 'stale' }, 400)
  const first = await api.confirmed('translate-article', { paper })
  await api.confirmed('translate-article', { paper })
  await api('page', { paper, page: 2 })
  await api('page', { paper, page: 1 })
  await setImmediate()
  assert.equal(first.translation.status, 'running')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].signal.aborted, false)
  assert.deepEqual(calls[0].input.segments.map(s => s.text), [pairs[0].en, pairs[1].zh, 'A second page.'])
  calls[0].respond([pairs[0].zh, pairs[1].en, '第二页。'])
  await setImmediate()
  const final = await api('state')
  assert.equal(final.translation, null)
  assert.equal(final.doc.translated, true)
  assert.deepEqual(final.doc.translations[1], pairs)
  assert.equal(final.doc.translations[2][0].zh, '第二页。')
  reopen()
  await api('translate-article', { paper })
  assert.equal(calls.length, 1)
  const { content } = await api('export', { paper, format: 'html' })
  assert.match(content, /第二页。/)
  assert.match(content, /样本量很小。/)
})

test('pause, model disable and paper switches prevent stale document translations', async t => {
  const { ctx, api } = mount(t)
  const { id: paper } = (await api('open', bilingualArticle)).doc.paper
  const calls = translationCalls(ctx)
  for (const operation of ['pause-translation', 'settings', 'open']) {
    await api.confirmed('translate-article', { paper })
    await setImmediate()
    const active = calls.at(-1)
    assert.equal(active.signal.aborted, false)
    await api(operation, operation === 'open' ? article : { paper, ai: false })
    assert.equal(active.signal.aborted, true)
    active.respond([pairs[0].zh, pairs[1].en, '第二页。'])
    await setImmediate()
    const { doc, translation } = await api('state')
    assert.equal(doc.translations, undefined)
    assert.equal(translation?.status ?? null, operation === 'open' ? null : 'paused')
  }
  assert.equal(calls.length, 3)
})

test('a partial first batch survives closing the reader and retries only the remaining source', async t => {
  const { ctx, api, reopen } = mount(t)
  const { id: paper } = (await api('open', bilingualArticle)).doc.paper
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  calls[0].respond([pairs[0].zh, pairs[1].en])
  await setImmediate()
  const pending = await api('state')
  assert.equal(pending.translation.done, 0)
  assert.equal(pending.translation.partial, true)
  assert.deepEqual(pending.doc.translations[1], pairs)
  assert.deepEqual(calls[1].input.segments.map(s => s.text), ['A second page.'])
  calls[1].respond([])
  await setImmediate()
  const failed = await api('state')
  assert.match(failed.translation.error, /1 段未完成/)
  assert.ok(!failed.doc.translated)
  reopen()
  assert.deepEqual((await api('state')).doc.translations[1], pairs)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  assert.deepEqual(calls[2].input.segments, [{ id: 0, target: 'zh', text: 'A second page.' }])
  calls[2].respond(['第二页。'])
  await setImmediate()
  assert.equal((await api('state')).doc.translated, true)
})

test('0.3 layouts upgrade from saved bytes on reopen or re-import and export all original crops', withPdf, async t => {
  const { api, home, reopen } = mount(t)
  const data = readFileSync(new URL('../scripts/fixture/technical.pdf', import.meta.url)).toString('base64')
  const input = { kind: 'pdf', name: 'technical.pdf', data, ai: false }
  const { doc } = await api('open', input)
  const paper = doc.paper.id
  await api('save', { paper, title: '第一条', body: '复习', page: 1 })
  const root = join(home, 'paper-atlas')
  const dir = join(root, readdirSync(root)[0], paper)
  const file = join(dir, 'state.json')
  const old = JSON.parse(readFileSync(file, 'utf8'))
  old.layout = { schema: 1, geometry: true, pages: [] }
  old.translated = true
  old.translations = { 1: [{ source: 'en', en: doc.paper.title, zh: '观测降雨' }] }
  for (const action of ['state', 'open']) {
    writeFileSync(file, JSON.stringify(old))
    reopen()
    const { doc: upgraded } = await api(action, action === 'open' ? input : {})
    assert.equal(upgraded.layout.schema, 2)
    assert.equal(upgraded.notes[0].body, '复习')
    assert.equal(upgraded.translations[1][0].zh, '观测降雨')
    assert.ok(!upgraded.translated)
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'translations.v0.3.json'), 'utf8')), old.translations)
    const [first, last] = upgraded.layout.pages
    assert.deepEqual(first.rows.filter(r => r.crop).map(r => r.kind), ['equation', 'algorithm', 'formal'])
    assert.deepEqual(last.rows.filter(r => r.crop).map(r => r.kind), ['figure', 'formal', 'figure'])
    const table = last.rows.findLast(r => r.kind === 'figure')
    const heading = last.rows.find(r => r.text === 'Concluding remarks')
    assert.equal(heading.kind, 'heading')
    assert.ok(heading.boxes[0].y > table.crop.y + table.crop.h)
  }
  const { content } = await api('export', { paper, format: 'html', includeFigures: true })
  assert.equal(content.match(/data:image\/png;base64,/g).length, 6)
})

test('a 0.2 notebook is re-indexed on demand, old pairs are matched by text not by ordinal', withPdf, async t => {
  const { api, home, reopen } = mount(t)
  const input = { kind: 'pdf', name: 'lesson.pdf', data: lesson.toString('base64'), ai: false }
  const { doc } = await api('open', input)
  const paper = doc.paper.id
  await api('save', { paper, title: '笔记', body: '跟随原文件', page: 1 })
  const root = join(home, 'paper-atlas')
  const state = join(root, readdirSync(root)[0], paper, 'state.json')
  const old = JSON.parse(readFileSync(state, 'utf8'))
  delete old.layout
  old.translations = { 1: [
    { source: 'en', en: 'Header to hide', zh: '不应显示' },
    { source: 'en', en: 'Method', zh: '方法' },
  ] }
  writeFileSync(state, JSON.stringify(old))
  reopen()
  assert.equal((await api('state', { summary: true })).doc, undefined)
  const { doc: migrated } = await api('state')
  const backup = join(root, readdirSync(root)[0], paper, 'translations.v0.2.json')
  assert.deepEqual(JSON.parse(readFileSync(backup, 'utf8')), old.translations)
  const rows = migrated.layout.pages[0].rows
  const index = rows.findIndex(r => r.text === 'Method')
  assert.ok(index > 1)
  assert.equal(migrated.translations[1][0], null)
  assert.equal(migrated.translations[1][index].zh, '方法')
  assert.equal(rows.find(r => r.kind === 'figure').text, '')
  assert.equal(migrated.notes[0].body, '跟随原文件')
  assert.doesNotMatch((await api('export', { paper, format: 'html' })).content, /不应显示/)
  assert.equal((await api('image', { paper, page: 1 })).height, 1900)
  await api('image', { paper, page: 10 }, 400)
})

test('opening an existing 0.4 PDF indexes links without invalidating translations or changing the layout', withPdf, async t => {
  const { api, home, reopen } = mount(t)
  const data = readFileSync(new URL('../scripts/fixture/references.pdf', import.meta.url)).toString('base64')
  const { doc } = await api('open', { kind: 'pdf', data, ai: false })
  const root = join(home, 'paper-atlas')
  const file = join(root, readdirSync(root)[0], doc.paper.id, 'state.json')
  delete doc.layout.pdfLinks
  doc.translated = true
  doc.translations = { 1: [null, null, null, { source: 'en', en: doc.layout.pages[0].rows[3].text, zh: '如图 1 所示。' }] }
  writeFileSync(file, JSON.stringify(doc))
  reopen()
  const state = await api('state')
  assert.equal(state.doc.translated, true)
  assert.deepEqual(state.doc.layout.pages, doc.layout.pages)
  assert.deepEqual(state.doc.translations, doc.translations)
  assert.ok(Array.isArray(state.doc.layout.pdfLinks))
  assert.deepEqual(state.references.links['1-3'].zh[0].targets, ['2-2'])
  assert.equal((await api('state', { since: state.version })).references, undefined)
  assert.equal((await api('state', { summary: true })).references, undefined)
})

test('a language change, local import and a cancelled quote never authorize the next task', async t => {
  const { ctx, api, turn, reopen } = mount(t)
  const { doc, noteAI, scope } = await api('open', { ...bilingualArticle, ai: true })
  const paper = doc.paper.id
  assert.equal(noteAI, false)
  assert.equal(scope, 'paper')
  turn(1, 'What should I eat?', 'Try lunch.')
  assert.equal((await api('state')).doc.notes.length, 0)
  const preview = await api('model-plan', { task: 'translate-article', paper })
  assert.equal(preview.model, 'test')
  assert.equal(preview.batches, 1)
  assert.equal(preview.paragraphs, 3)
  await api('settings', { ai: true }, 400)
  await api('analyze', { paper, consent: preview.consent }, 400)
  await api('translate-article', { paper, consent: preview.consent }, 400)
  await api('translate-article', { paper }, 400)
  await api('enable-notes', { paper, limit: 5 }, 400)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
  const log = translationCalls(ctx)
  await api.confirmed('translate-article', { paper, maxRepairs: 0 })
  await setImmediate()
  log[0].respond([])
  await setImmediate()
  const state = await api('state')
  assert.equal(state.translation.status, 'error')
  assert.equal(state.usage.translation.calls, 1)
  assert.equal(state.usage.translation.reported, 0)
  assert.equal(log.length, 1)
  assert.equal(state.noteAI, false)
  reopen()
  turn(2, '[PaperAtlas:' + paper + ':p1] Follow up', 'Recorded only locally')
  const after = await api('state')
  assert.equal(after.doc.notes.length, 1)
  assert.ok(after.doc.notes[0].fallback)
  assert.deepEqual(after.usage, state.usage)
  assert.equal(log.length, 1)
})

test('recording scope and model approval cannot apply retroactively to in-flight turns', async t => {
  const { ctx, api, beginTurn } = mount(t)
  const paper = (await api('open', { ...article, scope: 'paper' })).doc.paper.id
  const tag = '[PaperAtlas:' + paper + ':p1] '
  const local = beginTurn(1, tag + '仅保存在本地', '本地回答')
  await api.confirmed('enable-notes', { paper, limit: 1 })
  local()
  const unrelated = beginTurn(2, '此前未授权记录的内容', '不应写盘')
  await api('settings', { scope: 'all' })
  await api.confirmed('enable-notes', { paper, limit: 1 })
  unrelated()
  const interrupted = beginTurn(3, '上一轮授权范围', '本地回答')
  await api('stop-notes', { paper })
  await api.confirmed('enable-notes', { paper, limit: 1 })
  interrupted()
  await setImmediate()
  const state = await api('state')
  assert.deepEqual(state.doc.notes.map(n => n.turn), [1, 3])
  assert.equal(state.allowance, 1)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)

  const paused = beginTurn(4, '关闭记录期间', '不可补录')
  await api('settings', { scope: 'off' })
  await api('settings', { scope: 'all' })
  paused()
  const reopened = beginTurn(5, '重新导入前', '不可补录')
  await api('open', article)
  reopened()
  assert.deepEqual((await api('state')).doc.notes, state.doc.notes)
})

test('deleting or editing queued notes releases only unsent reservations and removes manual retries', async t => {
  const { ctx, api, turn } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const calls = translationCalls(ctx)
  turn(1, '待手动整理', '手动')
  const retry = (await api('state')).doc.notes[0].id
  await api.confirmed('analyze', { paper })
  await api.confirmed('retry', { paper, id: retry })
  await api.confirmed('enable-notes', { paper, limit: 1 })
  turn(2, '已删除', '隐藏')
  const queued = await api('state')
  assert.equal(queued.busy, 3)
  assert.equal(queued.allowance, 0)
  await api('remove', { paper, id: retry })
  const removed = await api('remove', { paper, id: queued.doc.notes[1].id })
  assert.equal(removed.allowance, 1)
  assert.equal(removed.busy, 1)
  turn(3, '已编辑', '隐藏')
  const id = (await api('state')).doc.notes[0].id
  const saved = await api('save', { paper, id, title: '人工标题', body: '新内容' })
  assert.equal(saved.allowance, 1)
  turn(4, '可发送', '公开')
  turn(5, '超出限额', '仅本地')
  assert.equal(calls.length, 1)
  await api('stop-guide', { paper })
  calls[0].respond([])
  await setImmediate()
  assert.equal(calls.length, 2)
  assert.equal(calls[1].input.question, '可发送')
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 2)
  const sent = await api('remove', { paper, id: (await api('state')).doc.notes[1].id })
  assert.equal(calls[1].signal.aborted, true)
  calls[1].respond([])
  assert.equal(sent.usage.notes.calls, 1)
  assert.equal(sent.busy, 0)
  assert.equal(sent.allowance, 0)
  assert.equal(sent.noteAI, false)
  assert.equal(sent.doc.notes[0].body, '新内容')
})

test('cancelling model preparation releases the slot immediately and a late response cannot send', async t => {
  const { ctx, api, turn } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const pending = Promise.withResolvers()
  const late = t.mock.fn()
  ctx.llm.prepareCall.mock.mockImplementation(async () => pending.promise)
  await api.confirmed('enable-notes', { paper, limit: 1 })
  turn(1, '准备中', '不发送')
  await setImmediate()
  const id = (await api('state')).doc.notes[0].id
  const cancelled = await api('save', { paper, id, title: '手动', body: '替换' })
  assert.equal(ctx.llm.prepareCall.mock.calls[0].arguments[1].aborted, true)
  assert.equal(cancelled.allowance, 1)
  assert.equal(cancelled.usage.notes, undefined)
  const calls = translationCalls(ctx)
  turn(2, '恢复后', '可以发送')
  await setImmediate()
  assert.equal(calls[0].input.question, '恢复后')
  pending.resolve({ stream: late })
  calls[0].respond([])
  await setImmediate()
  assert.equal(late.mock.callCount(), 0)
  const state = await api('state')
  assert.equal(state.usage.notes.calls, 1)
  assert.equal(state.busy, 0)
  assert.equal(state.allowance, 0)
})

test('a cancelled note can be retried immediately even if its old stream ignores cancellation', async t => {
  const { ctx, api, turn } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const late = Promise.withResolvers()
  let first = true
  ctx.llm.prepareCall.mock.mockImplementation(async config => ({
    config,
    async *stream() {
      const body = first ? await late.promise : '新整理'
      yield { type: 'text-delta', index: 0, text: JSON.stringify({ title: '内容', kind: 'idea', body, page: null }) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }))
  await api.confirmed('enable-notes', { paper, limit: 1 })
  turn(1, '测试取消', '本地回答')
  await setImmediate()
  const stopped = await api('stop-notes', { paper })
  assert.equal(stopped.usage.notes.calls, 1)
  assert.equal(stopped.busy, 0)
  first = false
  await api.confirmed('retry', { paper, id: stopped.doc.notes[0].id })
  await setImmediate()
  assert.equal((await api('state')).doc.notes[0].body, '新整理')
  late.resolve('过期的整理结果')
  await setImmediate()
  const state = await api('state')
  assert.equal(state.doc.notes[0].body, '新整理')
  assert.equal(state.busy, 0)
  assert.equal(state.usage.notes.calls, 2)
})

test('replacing a grant cannot reuse a queued turn or credit a new allowance on cancellation', async t => {
  const { ctx, api, turn } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('analyze', { paper })
  await api.confirmed('enable-notes', { paper, limit: 5 })
  turn(1, '之前的排队内容', '保留在本地')
  turn(2, '之前的另一条内容', '直接删除')
  await api.confirmed('enable-notes', { paper, limit: 1 })
  await api('remove', { paper, id: (await api('state')).doc.notes[1].id })
  await api('stop-guide', { paper })
  calls[0].respond([])
  await setImmediate()
  const state = await api('state')
  assert.equal(state.busy, 0)
  assert.equal(state.allowance, 1)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 1)
  ctx.llm.prepareCall.mock.mockImplementation(async () => { throw Error('offline') })
  turn(3, '准备失败', '保留额度')
  await setImmediate()
  const failed = await api('state')
  assert.equal(failed.allowance, 1)
  assert.equal(failed.usage.notes, undefined)
})

test('automatic note allowance is bounded, independent and revoked when scope or model changes', async t => {
  const { ctx, api, turn, reopen } = mount(t)
  const paper = (await api('open', { ...article, scope: 'paper' })).doc.paper.id
  const tag = '[PaperAtlas:' + paper + ':p1] '
  const requests = []
  ctx.llm.prepareCall.mock.mockImplementation(async config => ({
    config,
    async *stream(options) {
      requests.push(JSON.parse(options.messages[0].content[0].text))
      yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 0 } }
      yield { type: 'usage', usage: { inputTokens: 12, outputTokens: 24 } }
      yield { type: 'text-delta', index: 0, text: '{"kind":"discussion","title":"记录","body":"讨论要点","page":null}' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }))
  await api.confirmed('enable-notes', { paper, limit: 1 })
  turn(1, '午饭吃什么', '会话外的话题')
  turn(2, tag + '实验组', 'A')
  turn(3, tag + '控制组', 'B')
  await setImmediate()
  let state = await api('state')
  assert.equal(state.doc.notes.length, 2)
  assert.equal(requests.length, 1)
  assert.equal(state.noteAI, false)
  assert.equal(state.guiding, false)
  assert.deepEqual([state.usage.notes.calls, state.usage.notes.input, state.usage.notes.output], [1, 12, 24])
  assert.doesNotMatch(JSON.stringify(state.usage), /实验组|控制组/)
  await api.confirmed('enable-notes', { paper, limit: 5 })
  await api('settings', { scope: 'all' })
  turn(4, '话题变化', '只保存在本地')
  assert.equal((await api('state')).noteAI, false)
  await api.confirmed('enable-notes', { paper, limit: 5 })
  const plan = await api('model-plan', { task: 'analyze', paper })
  ctx.agents.get = () => ({ model: { current: () => ({ provider: 'mock', model: 'other' }) } })
  await api('analyze', { paper, consent: plan.consent }, 400)
  turn(5, '换了模型', '须再次授权')
  await setImmediate()
  state = await api('state')
  assert.equal(state.noteAI, false)
  assert.match(state.error, /模型已变化/)
  await api.confirmed('enable-notes', { paper, limit: 10 })
  reopen()
  assert.equal((await api('state')).noteAI, false)
  assert.equal(requests.length, 1)
})

test('one stop revokes outstanding approvals, cancels active tasks and keeps real effort separate', async t => {
  const { ctx, api, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('enable-notes', { paper, limit: 5 })
  await api.confirmed('analyze', { paper })
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  const { consent } = await api('model-plan', { task: 'analyze', paper })
  const pending = await api('state')
  assert.equal(pending.guiding, true)
  assert.equal(pending.usage.guide.calls, 1)
  assert.equal(pending.usage.translation.calls, 1)
  const state = await api('stop-models', { paper })
  assert.equal(state.translation.status, 'paused')
  assert.equal(state.noteAI, false)
  assert.equal(state.guiding, false)
  assert.equal(state.busy, 0)
  assert.equal(calls.length, 2)
  for (const call of calls) { assert.ok(call.signal.aborted); call.respond([]) }
  await api('analyze', { paper, consent }, 400)
  reopen()
  assert.deepEqual((await api('state')).usage, state.usage)
})

test('optional repair requests are counted independently against the approved cap', async t => {
  const { ctx, api } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const calls = translationCalls(ctx, [{ inputTokens: 0, outputTokens: 0 }])
  await api.confirmed('translate-article', { paper, maxRepairs: 1 })
  await setImmediate()
  calls[0].respond([])
  await setImmediate()
  calls[1].respond([])
  await setImmediate()
  const { usage } = await api('state')
  assert.equal(calls.length, 2)
  assert.equal(usage.repairs.calls, 1)
  assert.equal(usage.translation.calls, 1)
  assert.equal(usage.repairs.reported, 1)
})

// Fail just the atomic rename. Keep the real directory and earlier files
// intact so a retry or an unrelated later save can reveal leaked changes.
async function failWrite(t, file, run) {
  const rename = fs.renameSync
  const mock = t.mock.method(fs, 'renameSync', (from, to) => {
    if (basename(to) === file) throw new Error('disk full')
    rename(from, to)
  })
  syncBuiltinESMExports()
  try { await run() } finally {
    mock.mock.restore()
    syncBuiltinESMExports()
  }
}

test('failed state writes cannot publish edits, deletes, captures or a replacement paper', async t => {
  const { api, turn, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const { doc } = await api('save', { paper, title: '原题', body: '原文' })
  const id = doc.notes[0].id
  await failWrite(t, 'state.json', async () => {
    await api('save', { paper, id, title: '未保存', body: '新内容' }, 400)
    assert.deepEqual((await api('state')).doc, doc)
    await api('remove', { paper, id }, 400)
    turn(1, '失败的记录', '不应混入下一次保存')
    await api('open', { ...bilingualArticle, scope: 'off' }, 400)
    const after = await api('state')
    assert.deepEqual(after.doc, doc)
    assert.equal(after.scope, 'all')
  })
  await api('save', { paper, title: '新笔记', body: '成功' })
  reopen()
  assert.deepEqual((await api('state')).doc.notes.map(n => n.title), ['原题', '新笔记'])
})

test('failed session writes cannot activate a different paper or broaden the recording scope', async t => {
  const { api, turn, reopen } = mount(t)
  const { doc } = await api('open', { ...article, scope: 'off' })
  await failWrite(t, 'session.json', async () => {
    await api('settings', { scope: 'all', auto: true }, 400)
    assert.equal((await api('state')).scope, 'off')
    await api('open', bilingualArticle, 400)
  })
  turn(1, '不要记录', '原会话从未打开记录')
  const check = async () => {
    const state = await api('state')
    assert.equal(state.scope, 'off')
    assert.equal(state.auto, false)
    assert.deepEqual(state.doc, doc)
  }
  await check()
  reopen()
  await check()
})

test('a failed secondary export reports a durable note once and never asks the caller to duplicate it', async t => {
  const { api, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  await failWrite(t, 'notes.html', async () => {
    const state = await api('save', { paper, title: '只有一次', body: '写入成功' })
    assert.match(state.error, /已保存.*更新失败/)
    assert.equal(state.doc.notes.length, 1)
  })
  reopen()
  assert.equal((await api('state')).doc.notes.length, 1)
})

test('a failed article checkpoint cannot leak an unsaved translation into a later note', async t => {
  const { api, ctx, reopen } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  await failWrite(t, 'state.json', async () => {
    calls[0].respond([pairs[0].zh, pairs[1].en, '第二页。'])
    await setImmediate()
  })
  const state = await api('state')
  assert.equal(state.translation.status, 'error')
  assert.equal(state.doc.translations, undefined)
  await api('save', { paper, title: '新笔记', body: '恢复写入' })
  reopen()
  assert.equal((await api('state')).doc.translations, undefined)
})

test('switching models while preparing a translation prevents a send and leaves usage unchanged', async t => {
  const { api, ctx } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const ready = Promise.withResolvers()
  const stream = t.mock.fn(async function *() {})
  ctx.llm.prepareCall.mock.mockImplementation(() => ready.promise)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 1)
  ctx.agents.get = () => ({ model: { current: () => ({ provider: 'mock', model: 'other' }) } })
  ready.resolve({ config: {}, stream })
  await setImmediate()
  assert.equal(stream.mock.callCount(), 0)
  const state = await api('state')
  assert.equal(state.translation.status, 'error')
  assert.equal(state.usage.translation, undefined)
  assert.equal(state.doc.translationLog.calls, 0)
})

test('a translation preview cannot use non-boolean options to quote zero batches for a full job', async t => {
  const { api, ctx } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  await api('model-plan', { paper, task: 'translate-article', refreshTerms: 'false' }, 400)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
})

test('late messages and end events cannot cross turn boundaries', async t => {
  const { api, emit } = mount(t)
  await api('open', article)
  const text = value => [{ type: 'text', text: value }]
  for (const turn of [2, 3]) {
    emit('turn/start', { turn }, turn * 10)
    emit('user/message', { source: { kind: 'user' }, content: text('新问题') }, turn * 10 + 1)
    emit('assistant/message', { turn: 1, message: { content: text('旧回复') } }, turn * 10 + 2)
    if (turn === 3) {
      emit('turn/end', { turn: 1, reason: { kind: 'completed' } }, 33)
      emit('assistant/message', { turn, message: { content: text('新回复') } }, 34)
    }
    emit('turn/end', { turn, reason: { kind: 'completed' } }, turn * 10 + 5)
  }
  assert.deepEqual((await api('state')).doc.notes.map(n => n.answer), ['新回复'])
})

test('migration retries after a disk failure without publishing a half-migrated notebook', async t => {
  const { api, home, reopen, ctx } = mount(t)
  const { doc } = await api('open', bilingualArticle)
  const root = join(home, 'paper-atlas')
  const dir = join(root, readdirSync(root)[0], doc.paper.id)
  const file = join(dir, 'state.json')
  delete doc.layout
  doc.translations = { 1: [pairs[0]] }
  writeFileSync(file, JSON.stringify(doc))
  reopen()
  await failWrite(t, 'state.json', () => api('state', {}, 400))
  assert.deepEqual(JSON.parse(readFileSync(file)), doc)
  const migrated = await api('state')
  assert.deepEqual(JSON.parse(readFileSync(file)), migrated.doc)
  assert.equal(migrated.doc.layout.schema, 2)
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'translations.v0.2.json'))), doc.translations)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
})

test('events from a disposed session cannot spend a reopened session’s allowance', async t => {
  const { api, reopen, turn, ctx } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  const target = ctx.sessions.get('alpha')
  reopen()
  await api.confirmed('enable-notes', { paper, limit: 1 })
  turn(1, '已关闭的会话', '旧事件', { target })
  await setImmediate()
  const state = await api('state')
  assert.deepEqual(state.doc.notes, [])
  assert.equal(state.allowance, 1)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
})

test('an old translation cannot send a repair or revoke a new model’s note allowance', async t => {
  const { api, ctx } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper, maxRepairs: 1 })
  await setImmediate()
  ctx.agents.get = () => ({ model: { current: () => ({ provider: 'mock', model: 'other' }) } })
  await api.confirmed('enable-notes', { paper, limit: 5 })
  calls[0].respond([pairs[0].zh])
  await setImmediate()
  const state = await api('state')
  assert.equal(calls.length, 1)
  assert.equal(state.usage.repairs, undefined)
  assert.equal(state.doc.translations[1][0].zh, pairs[0].zh)
  assert.equal(state.allowance, 5)
  assert.equal(state.noteModel, 'other')
})

test('a recording opt-out remains effective in memory even if session settings cannot be saved', async t => {
  const { api, turn } = mount(t)
  await api('open', { ...article, auto: true })
  await failWrite(t, 'session.json', () => api('settings', { scope: 'off', auto: false }, 400))
  turn(1, '暂停后', '不应写入')
  const state = await api('state')
  assert.equal(state.record, false)
  assert.equal(state.auto, false)
  assert.deepEqual(state.doc.notes, [])
})

test('a failed Markdown refresh does not misclassify the old generated file as a manual edit', async t => {
  const { api, home, reopen } = mount(t)
  const paper = (await api('open', article)).doc.paper.id
  await failWrite(t, 'notes.md', async () => {
    const saved = await api('save', { paper, title: '第一条', body: '保留记录' })
    assert.match(saved.error, /已保存/)
  })
  reopen()
  const state = await api('save', { paper, title: '第二条', body: '恢复' })
  assert.equal(state.doc.externalEdit, false)
  const root = join(home, 'paper-atlas')
  const text = readFileSync(join(root, readdirSync(root)[0], paper, 'notes.md'), 'utf8')
  assert.match(text, /第一条/)
  assert.match(text, /第二条/)
})

test('a note and a text annotation saved mid-translation survive the final publication and restart', async t => {
  const { api, ctx, reopen } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const calls = translationCalls(ctx)
  await api.confirmed('translate-article', { paper })
  await setImmediate()
  await api('save', { paper, title: '并行笔记', body: '原文' })
  await api('annotate', { paper, source: 'text', page: 1, i: 0, quote: 'sample', start: 4, end: 10,
    color: 'yellow', comment: '样本' })
  calls[0].respond([pairs[0].zh, pairs[1].en, '第二页。'])
  await setImmediate()
  reopen()
  const { doc } = await api('state')
  assert.equal(doc.notes[0].title, '并行笔记')
  assert.equal(doc.annotations[0].comment, '样本')
  assert.deepEqual(doc.translations[1], pairs)
})

test('stopping all models aborts an in-flight quote and a fresh quote can start immediately', async t => {
  const { api, ctx } = mount(t)
  const paper = (await api('open', bilingualArticle)).doc.paper.id
  const quote = { paper, task: 'translate-article' }
  const lookup = Promise.withResolvers()
  let pending
  ctx.llm.resolveModelInfo = async (provider, model, signal) => {
    pending = signal
    return lookup.promise
  }
  const dismissed = api('model-plan', quote, 400)
  await setImmediate()
  await api('stop-models', { paper })
  const stopped = pending.aborted
  lookup.resolve({})
  await dismissed
  assert.equal(stopped, true)
  const next = await api('model-plan', quote)
  assert.equal(next.batches, 1)
  assert.equal(pending.aborted, false)
  assert.equal(ctx.llm.prepareCall.mock.callCount(), 0)
})

for (const action of ['save', 'remove']) {
  test('a failed ' + action + ' still cancels pending model work for the note', async t => {
    const { ctx, api, turn } = mount(t)
    const paper = (await api('open', article)).doc.paper.id
    const pending = Promise.withResolvers()
    const stream = t.mock.fn()
    ctx.llm.prepareCall.mock.mockImplementation(async () => pending.promise)
    await api.confirmed('enable-notes', { paper, limit: 1 })
    turn(1, '未发送的提问', '未发送的回答')
    await setImmediate()
    const { notes } = (await api('state')).doc
    await failWrite(t, 'state.json', () =>
      api(action, { paper, id: notes[0].id, title: '改写', body: '未保存' }, 400))
    pending.resolve({ stream })
    await setImmediate()
    const state = await api('state')
    assert.equal(ctx.llm.prepareCall.mock.calls[0].arguments[1].aborted, true)
    assert.equal(stream.mock.callCount(), 0)
    assert.deepEqual(state.doc.notes, notes)
    assert.equal(state.allowance, 1)
    assert.equal(state.usage.notes, undefined)
    assert.equal(state.busy, 0)
  })
}
