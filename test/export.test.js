import test from 'node:test'
import assert from 'node:assert/strict'
import { Script } from 'node:vm'
import { renderHtml, renderMarkdown } from '../lib/export.js'

function example() {
  return {
    paper: {
      id: 'doc-1', title: 'LoRA 论文笔记', source: 'https://arxiv.org/abs/2106.09685v2',
      pages: [{ number: 1, text: '论文第一页全文' }, { number: 3, text: '对照原文与其他段落' }],
      truncated: false,
    },
    guide: {
      overview: '核心结论',
      sections: [{ title: '原理', body: '计算方法', page: 3, quote: '对照原文', steps: ['冻结权重', '训练低秩矩阵'] }],
      questions: ['如何确定合适的秩？'],
      quiz: [{ question: '哪个参数可训练？', choices: ['原权重', '低秩矩阵', '均不可训练'], answer: 1, explanation: '冻结了原权重', page: 3 }],
    },
    notes: [{
      id: '1', title: '参数预算', kind: 'discussion', body: '仅计算增量参数。', page: 3, seq: 19, edited: true,
      question: '隐私问题', answer: '隐私回答', snapshot: { rank: 8 },
    }],
  }
}

test('exports include notes and event references, omit raw transcripts unless explicitly requested', () => {
  for (const render of [renderMarkdown, renderHtml]) {
    const doc = example()
    const text = render(doc)
    for (const term of ['参数预算', '仅计算增量参数。', '讨论记录', '会话事件 #19', '已编辑', '第 3 页', 'r = 8', '65,536']) {
      assert.ok(text.includes(term), term)
    }
    assert.doesNotMatch(text, /隐私|查看原始问答/)
    assert.doesNotMatch(render(doc, { includeTranscript: 'false' }), /隐私/)
    const optedIn = render(doc, { includeTranscript: true })
    assert.match(optedIn, /隐私问题/)
    assert.match(optedIn, /隐私回答/)
  }
})

test('HTML bundles local navigation, source text, review and search without external assets', () => {
  const text = renderHtml(example(), { includeTranscript: true })
  assert.match(text, /href="#page-3"/)
  assert.match(text, /id="page-3"/)
  assert.doesNotMatch(text, /id="page-2"/)
  assert.match(text, /论文第一页全文/)
  assert.match(text, /<summary>分步讲解<\/summary>.*训练低秩矩阵/)
  assert.match(text, /<details class="transcript"><summary>查看原始问答/)
  assert.match(text, /type="radio" name="quiz-0"/)
  assert.match(text, /参考答案 B/)
  assert.match(text, /冻结了原权重/)
  assert.match(text, /type="search"/)
  assert.match(text, /@media print/)
  assert.match(text, /href="https:\/\/arxiv.org\/abs\/2106.09685v2"/)
  assert.doesNotMatch(text, /<link\b|<script src=|<img\b|@import\b/)
  new Script(text.match(/<script>(.*?)<\/script>/s)[1])
})

test('Markdown is editable, page-cited and compact', () => {
  const text = renderMarkdown(example())
  assert.match(text, /^# LoRA 论文笔记/)
  assert.match(text, /\[arXiv 2106\.09685v2\]\(https:\/\/arxiv.org\/abs\/2106\.09685v2\)/)
  assert.match(text, /2\. 训练低秩矩阵/)
  assert.match(text, /> 对照原文/)
  assert.match(text, /- \[ \] 如何确定合适的秩？/)
  assert.match(text, /参考答案 B/)
  assert.doesNotMatch(text, /论文第一页全文|其他段落/)
})

test('offline LoRA lab updates the matrix calculation and replays a saved rank', () => {
  const doc = example()
  doc.notes[0].snapshot.rank = 32
  const text = renderHtml(doc)
  assert.match(text, /type="range".+id="rank"/)
  const ids = {}
  for (const id of ['rank', 'search', 'results', 'result', 'rank-label', 'formula', 'lab']) {
    ids[id] = {
      addEventListener(type, fn) { this[type] = fn },
      setAttribute(key, value) { this[key] = value },
      focus() { this.focused = true },
      scrollIntoView() { this.visible = true },
    }
  }
  ids.rank.value = '2'
  const button = { dataset: { rank: text.match(/data-rank="(\d+)"/)[1] }, addEventListener: ids.rank.addEventListener }
  const document = {
    getElementById: id => ids[id],
    querySelectorAll: selector => selector === 'button[data-rank]' ? [button] : [],
    querySelector: () => null,
    addEventListener() {},
  }
  new Script(text.match(/<script>(.*?)<\/script>/s)[1]).runInNewContext({
    document, window: { addEventListener() {} }, location: { hash: '' },
  })
  assert.match(ids.result.textContent, /65,536 .*1\/256/)
  ids.rank.value = '6'
  ids.rank.input()
  assert.match(ids.result.textContent, /1,048,576 .*1\/16/)
  ids.search.value = '仅计算增量参数'
  button.click()
  assert.equal(ids.search.value, '')
  assert.equal(ids.rank.value, '4')
  assert.equal(ids.rank['aria-valuetext'], '秩 32')
  assert.equal(ids.formula.textContent, '(4096 × 32) × (32 × 4096)')
  assert.match(ids.result.textContent, /262,144 .*1\/64/)
  assert.ok(ids.rank.focused && ids.lab.visible)
})

test('lab is gated on the paper, and invalid ranks cannot create replay actions', () => {
  const doc = example()
  doc.paper.title = '其他论文'
  assert.match(renderHtml(doc), /id="lab"/)
  doc.paper.source = '其他.pdf'
  assert.doesNotMatch(renderHtml(doc), /id="lab"|data-rank="/)
  doc.paper.title = 'LoRA 研究'
  doc.notes[0].snapshot.rank = '8" onclick="run()'
  const text = renderHtml(doc)
  assert.match(text, /id="lab"/)
  assert.doesNotMatch(text, /data-rank="|onclick=/)
})

test('untrusted source, original, model output, notes and transcripts are treated as text', () => {
  const doc = example()
  const payload = '</title><script>run()</script><img src=x> [x](javascript:alert) https://evil.example'
  Object.assign(doc.paper, { source: 'https://arxiv.org/abs/2106.09685?evil', title: payload })
  doc.paper.pages[0].text = payload
  doc.guide.overview = payload
  doc.guide.sections[0].steps = [payload]
  doc.guide.quiz[0].choices[0] = payload
  Object.assign(doc.notes[0], { body: payload, answer: payload, page: '" onclick="run()' })
  const text = renderHtml(doc, { includeTranscript: true })
  assert.equal(text.match(/<script>/g).length, 1)
  assert.match(text, /&lt;script&gt;run\(\)&lt;\/script&gt;/)
  assert.doesNotMatch(text, /<img|onclick=|href="(?!#)/)
  const md = renderMarkdown(doc, { includeTranscript: true })
  assert.doesNotMatch(md, /<script>|<img|\[x\]\(|https:\/\//)
})

test('fallback and truncated papers are labelled even without notes or quizzes', () => {
  const doc = example()
  doc.paper.truncated = true
  doc.paper.source = '论文.pdf'
  doc.guide = { overview: '原文节选', sections: [], questions: [], fallback: true }
  doc.notes = []
  for (const render of [renderHtml, renderMarkdown]) {
    const text = render(doc)
    assert.match(text, /已截断/)
    assert.match(text, /原文摘录/)
    assert.doesNotMatch(text, /href="#notes"|href="#review"|undefined/)
  }
})

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

test('reading mode aligns original first, wraps plain-text passages, and flags missing translations', () => {
  const doc = example()
  doc.paper.pages[1].text = 'Methods\nThis is the start of a\nwrapped line.\n\nSecond paragraph.'
  doc.translations = { 1: [
    { source: 'en', en: 'We compare two models.', zh: '我们比较两种模型。' },
    { source: 'zh', zh: '每个模型训练三次。', en: 'Each model is trained three times.' },
    { source: 'en', zh: 'ΔW = BA', en: 'ΔW = BA' },
  ] }
  const text = renderHtml(doc)
  assert.match(text, /data-lang="both" aria-pressed="true">双语/)
  assert.match(text, /data-lang="zh".*中文/)
  assert.match(text, /data-lang="en".*英文/)
  assert.match(text, /lang="en">We compare two models\.<\/p><p lang="zh">我们比较两种模型。/)
  assert.match(text, /lang="zh">每个模型训练三次。<\/p><p lang="en">Each model/)
  assert.equal(text.match(/ΔW = BA/g).length, 1)
  assert.match(text, /此页未附译文，保留原文/)
  assert.match(text, /<p lang="en">This is the start of a wrapped line\.<\/p>\s*<p lang="en">Second paragraph\./)
  assert.doesNotMatch(renderMarkdown(doc), /This is the start|We compare two models|我们比较两种模型/)
})

test('only local PNG previews of known pages are embedded, including graphics-only pages', () => {
  const doc = example()
  Object.assign(doc.paper, { pageCount: 3, pdf: true })
  const text = renderHtml(doc, { pageImages: { 1: png, 2: png, 4: png } })
  assert.match(text, /img-src data:/)
  assert.match(text, /id="page-2"/)
  assert.doesNotMatch(text, /id="page-4"/)
  assert.equal(text.match(/src="data:image\/png;base64,/g).length, 2)
  assert.match(text, /<dialog id="zoom"/)
  assert.match(text, /id="zoom-in" aria-label="放大原图"/)
  assert.doesNotMatch(renderHtml(doc), /<img\b|<dialog\b/)
  for (const bad of ['https://example.org/cover.png', 'data:image/svg+xml;base64,AAAA',
    'data:image/png;base64,AAAA', png + '" onerror="run()']) {
    assert.doesNotMatch(renderHtml(doc, { pageImages: { 1: bad } }), /<img\b|<dialog\b|onerror=/)
  }
})

test('untrusted or incomplete translation data cannot inject markup or hide the source', () => {
  const doc = example()
  doc.translations = {
    1: [{ source: 'en', en: 'Title', zh: '</p><script>run()</script><img src=x>' }],
    3: [{ source: 'en', en: 'hide me', zh: '' }],
  }
  const text = renderHtml(doc)
  assert.match(text, /&lt;script&gt;run\(\)&lt;\/script&gt;/)
  assert.equal(text.match(/<script>/g).length, 1)
  assert.doesNotMatch(text, /<img|hide me/)
  assert.match(text, /对照原文与其他段落/)
})

test('offline reading buttons select a language and clamp the type size without external assets', () => {
  const doc = example()
  doc.translations = { 1: [{ source: 'zh', zh: '原文', en: 'Source' }] }
  const text = renderHtml(doc)
  const element = (dataset = {}) => ({
    dataset, setAttribute(key, value) { this[key] = value },
    addEventListener(type, fn) { this[type] = fn },
    getBoundingClientRect() { return { bottom: 0 } }, querySelectorAll() { return [] },
  })
  const languages = ['both', 'zh', 'en'].map(lang => element({ lang }))
  const sizes = ['-2', '2'].map(size => element({ size }))
  const ids = { tools: element(), search: element(), source: element(), 'font-size': element() }
  ids.tools.querySelectorAll = selector => selector.includes('lang') ? languages : sizes
  const style = { setProperty(k, v) { this[k] = v } }
  const document = {
    getElementById: id => ids[id], querySelectorAll: () => [], querySelector: () => null,
    addEventListener() {}, documentElement: { style },
  }
  new Script(text.match(/<script>(.*?)<\/script>/s)[1]).runInNewContext({
    document, window: { addEventListener() {} }, location: { hash: '' },
  })
  assert.equal(ids.tools.hidden, false)
  for (const btn of languages) {
    btn.click()
    assert.equal(ids.source.dataset.language, btn.dataset.lang)
    assert.equal(languages.filter(b => b['aria-pressed'] === 'true').length, 1)
  }
  for (let i = 0; i < 10; i++) sizes[1].click()
  assert.equal(style['--size'], '28px')
  assert.equal(sizes[1].disabled, true)
  for (let i = 0; i < 10; i++) sizes[0].click()
  assert.equal(style['--size'], '14px')
  assert.equal(sizes[0].disabled, true)
})
