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

function structured() {
  const doc = example()
  Object.assign(doc.paper, { pdf: true, pageCount: 3 })
  doc.paper.pages[0].text = 'Conference header\nPhase1\nSpec S Repo\nChart label'
  doc.layout = { pages: [
    { number: 1, rows: [
      { kind: 'title', text: 'The Structure of an Article', source: 'en' },
      { kind: 'meta', text: 'A. Author', source: 'en' },
      { kind: 'heading', level: 1, text: '1 Introduction', source: 'en' },
      { kind: 'body', text: 'This is the original text.', source: 'en' },
      { kind: 'figure', text: 'Phase1', crop: { x: .1, y: .25, w: .8, h: .25 } },
      { kind: 'caption', text: 'Figure 1. Workflow', source: 'en' },
      { kind: 'figure', text: '', crop: { x: .5, y: .5, w: .5, h: .5 } },
    ] },
    { number: 3, rows: [
      { kind: 'heading', level: 2, text: '1.1 Evaluation', source: 'en' },
      { kind: 'heading', level: 3, text: '1.1.1 Measurements', source: 'en' },
      { kind: 'body', text: '实验结果。', source: 'zh' },
    ] },
  ] }
  doc.translations = {
    1: [null, null, { source: 'en', en: '1 Introduction', zh: '1 引言' }, null, null,
      { source: 'en', en: 'Figure 1. Workflow', zh: '图 1 工作流程' }],
    3: [null, null, { source: 'zh', zh: '实验结果。', en: 'Experimental results.' }],
  }
  return doc
}

test('continuous offline pages have a linked outline, typed headings and aligned partial translations', () => {
  const text = renderHtml(structured())
  assert.match(text, /id="outline"><summary>大纲/)
  const links = Array.from(text.matchAll(/href="#(part-\d+-\d+)" data-level="(\d)"/g))
  assert.deepEqual(links.map(([, id, level]) => [id, level]), [
    ['part-1-0', '0'], ['part-1-2', '1'], ['part-3-0', '2'], ['part-3-1', '3'],
  ])
  for (const [, id, level] of links) assert.ok(text.includes('<h' + (3 + +level) + ' id="' + id + '"'))
  assert.equal(text.match(/id="page-\d+" open>/g).length, 2)
  assert.equal(renderHtml(example()).match(/id="page-\d+" open>/g).length, 2)
  assert.match(text, /class="pair byline"><span class="shared" lang="en">A\. Author/)
  assert.match(text, /class="pair head level-1"><span lang="en">1 Introduction<\/span><span lang="zh">1 引言/)
  assert.match(text, /class="pair para"><span class="shared" lang="en">This is the original text\./)
  assert.match(text, /class="pair caption"><span lang="en">Figure 1\. Workflow<\/span><span lang="zh">图 1 工作流程/)
  assert.match(text, /lang="zh">实验结果。<\/span><span lang="en">Experimental results\./)
  assert.doesNotMatch(text, /Conference header|Phase1|Spec S Repo|Chart label|<figure>|<img\b|<dialog\b/)
})

const pagePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGQAAADICAAAAAA7VxsdAAAAKklEQVR4nO3BMQEAAADCoPVPbQlPoAAAAAAAAAAAAAAAAAAAAAAAAADgZ07oAAFuUb5aAAAAAElFTkSuQmCC'

test('inline graphics share a single original raster and zoom without including diagram text', () => {
  const doc = structured()
  const text = renderHtml(doc, { pageImages: { 1: pagePng } })
  assert.equal(text.match(/data:image\/png;base64,/g).length, 1)
  assert.equal(text.match(/class="plate"/g).length, 2)
  assert.match(text, /<image id="sheet-1" width="100" height="200"/)
  assert.match(text, /viewBox="10 50 80 50"[^>]*><use href="#sheet-1"/)
  assert.match(text, /viewBox="50 100 50 100"[^>]*><use href="#sheet-1"/)
  assert.match(text, /class="facsimile"[^>]*data-sheet="sheet-1"/)
  assert.match(text, /<dialog id="zoom"/)
  assert.doesNotMatch(text, /Phase1|Spec S Repo|Chart label/)
  new Script(text.match(/<script>(.*?)<\/script>/s)[1])
})

test('stale translations, unsafe geometry and out-of-range pages never override structured content', () => {
  const doc = structured()
  const bad = '" onerror="run()'
  doc.layout.pages[0].rows[4].crop = { x: bad, y: .1, w: .5, h: .2 }
  doc.layout.pages[0].rows[6].crop = { x: .8, y: .1, w: .4, h: .2 }
  doc.layout.pages[1].rows[1].level = bad
  doc.layout.pages[1].rows[0].text = '<img onload="run()">'
  doc.layout.pages.push({ number: 4, rows: [{ kind: 'heading', level: 1, text: 'Spurious page' }] })
  doc.translations[1][3] = { source: 'en', en: 'Different source', zh: '其他译文' }
  const text = renderHtml(doc, { pageImages: { 1: pagePng } })
  assert.doesNotMatch(text, /onerror=|<img onload|Spurious page|Different source|其他译文|<figure>/)
  assert.match(text, /This is the original text\./)
  assert.match(text, /&lt;img onload=&quot;run\(\)&quot;&gt;/)
})

test('cropped PNGs work without full-page data and never duplicate an available page image', () => {
  const doc = structured()
  const figureImages = { '1:4': png, '1:6': 'https://example.org', '1:5': png, '2:4': png }
  const text = renderHtml(doc, { figureImages })
  assert.equal(text.match(/data:image\/png;base64,/g).length, 1)
  assert.match(text, /class="plate"[^>]*>\s*<img[^>]+src="data:image\/png;base64,/)
  assert.match(text, /<dialog id="zoom"/)
  assert.doesNotMatch(text, /class="facsimile"|<use href|example\.org|Phase1/)
  const both = renderHtml(doc, { pageImages: { 1: pagePng }, figureImages })
  assert.equal(both.match(/data:image\/png;base64,/g).length, 1)
  assert.equal(both.match(/<use href="#sheet-1"/g).length, 2)
  assert.ok(both.includes(pagePng))
  assert.ok(!both.includes(png))
})

test('equations and algorithms use original crops at text scale, with optional copyable source', () => {
  const doc = structured()
  const page = doc.layout.pages[0]
  page.aspect = .5
  page.rows[3].boxes = [{ h: .01 }, { h: .024 }, { h: .01 }]
  page.rows.push(
    { kind: 'equation', text: 'a = b', crop: { x: .25, y: .25, w: .25, h: .125 } },
    { kind: 'algorithm', text: 'if x < 2:\n    return x', crop: { x: .5, y: .5, w: .5, h: .25 } },
  )
  doc.translations[1][7] = { source: 'en', en: 'a = b', zh: '错误译文' }
  const figureImages = { '1:7': png, '1:8': pagePng }
  const text = renderHtml(doc, { pageImages: { 1: pagePng }, figureImages })
  assert.equal(text.match(/data:image\/png;base64,/g).length, 1)
  assert.equal(text.match(/<use href="#sheet-1"/g).length, 4)
  assert.match(text, /max-width:min\(25px,12\.50em\)"[^>]+aria-label="放大第 1 页公式"/)
  assert.match(text, /max-width:min\(80px,40\.00em\)"[^>]+aria-label="放大第 1 页图表"/)
  assert.match(text, /viewBox="25 50 25 25"/)
  assert.match(text, /<figcaption>伪代码<button[^>]+data-copy/)
  assert.match(text, /<details><summary>查看提取文本.*?<\/summary><pre><code>if x &lt; 2:\n    return x<\/code>/)
  assert.doesNotMatch(text, /错误译文|part-1-[78]|<math\b/)
  const cropped = renderHtml(doc, { figureImages })
  assert.match(cropped, /data-title="第 1 页伪代码">\s*<img[^>]+src="data:image\/png;base64,/)
  assert.match(cropped, /<dialog id="zoom"/)
  assert.equal(cropped.match(/data:image\/png;base64,/g).length, 2)
})

test('technical text retains indentation without photos, inline parsing, translation or headings', () => {
  const doc = structured()
  doc.layout.pages = [{ number: 1, rows: [
    { kind: 'formal', text: '<word> ::= "a"\n         | <word> "b"' },
    { kind: 'algorithm', text: 'if x:\n    \n\treturn $x$' },
    { kind: 'code', text: '</code><script>run()</script>', crop: { w: '1em" onload="' } },
    { kind: 'equation', text: 'Σ i\n  n', crop: { x: .9, y: 0, w: .5, h: .25 } },
  ] }]
  doc.translations = { 1: [{ source: 'en', en: doc.layout.pages[0].rows[0].text, zh: '翻译后的语法' }] }
  const text = renderHtml(doc)
  assert.equal(text.match(/<figure class="technical">/g).length, 4)
  assert.equal(text.match(/<button[^>]+data-copy/g).length, 4)
  assert.match(text, /<pre><code>&lt;word&gt; ::= &quot;a&quot;\n         \| &lt;word&gt; &quot;b&quot;<\/code>/)
  assert.match(text, /<pre><code>if x:\n    \n\treturn \$x\$<\/code>/)
  assert.match(text, /<pre><code>&lt;\/code&gt;&lt;script&gt;run\(\)&lt;\/script&gt;<\/code>/)
  assert.match(text, /<pre><code>Σ i\n  n<\/code>/)
  assert.doesNotMatch(text, /翻译后的语法|<script>run|<math\b|<img\b|<dialog\b|onload=|id="outline"|data-lang="/)
})

test('explicit TeX renders offline in prose and standalone equations with safe source fallbacks', () => {
  const doc = structured()
  doc.layout.pages[0].rows[3].text = 'Given $a_1$ and \\(x^2\\) < 3.'
  doc.translations[1][3] = { source: 'en', en: doc.layout.pages[0].rows[3].text, zh: '给定 $a_1$。' }
  doc.layout.pages[0].rows.push(
    { kind: 'equation', text: '$$\\frac{a}{b}$$' },
    { kind: 'equation', tex: true, text: '\\sqrt{x}' },
    { kind: 'equation', text: '\\frac{c}{d}' },
    { kind: 'equation', tex: true, text: '\\href{https://example.org}{x}<script>' },
  )
  doc.notes[0].body = '取 $r^2$。'
  const text = renderHtml(doc)
  assert.equal(text.match(/<math\b/g).length, 6)
  assert.equal(text.match(/<msub>/g).length, 2)
  assert.match(text, /<mfrac><mi>a<\/mi><mi>b<\/mi><\/mfrac>/)
  assert.match(text, /<msqrt>.*?<mi>x<\/mi>.*?<\/msqrt>/)
  assert.match(text, /<pre><code>\\frac\{c\}\{d\}<\/code>/)
  assert.match(text, /<summary>查看公式源码<\/summary><pre><code>\$\$\\frac\{a\}\{b\}\$\$/)
  assert.match(text, /<pre><code>\\href.*?&lt;script&gt;<\/code>/)
  assert.doesNotMatch(text, /href="https:\/\/example|<script src=|<link\b/)
  assert.equal(text.match(/<script>/g).length, 1)
})

test('both exports separate examples, inference and missing evidence from sourced claims', () => {
  const doc = example()
  const { guide } = doc
  guide.coverage = { pages: [1, 3], total: 5, characters: 2370, structured: 4, images: 2, partial: true }
  guide.warnings = ['有待核对的结论。']
  guide.repair = [{ title: '不应分享的旧结论' }]
  guide.questionSources = [{ page: 1, quote: '未公开的关联原文' }]
  guide.sections.push({
    title: '核对证据', page: 1, body: '观察两组数据。',
    example: '假定两组等权。', inference: '样本可能有偏。', evidenceMissing: true, quote: '未核实的引文',
  })
  doc.notes[0].example = '笔记内部数据'
  for (const render of [renderMarkdown, renderHtml]) {
    const text = render(doc)
    for (const term of ['2 / 5 页', '2370 字符', '4 处结构化内容', '仅覆盖节选', '未读取图片', '2 处图表',
      '有待核对的结论。', '教学示例', '假定两组等权。', '模型推断', '样本可能有偏。', '缺少直接引文', '对照原文']) {
      assert.ok(text.includes(term), term)
    }
    assert.doesNotMatch(text, /不应分享|未公开|未核实|笔记内部数据|隐私/)
  }
})

test('guide detail fields and warnings cannot introduce markup, links or invalid counts', () => {
  const doc = example()
  const payload = '</small><img src=x><script>run()</script> [click](https://example.org)'
  doc.guide.coverage = { pages: [1], total: payload, characters: 321, structured: 1 }
  doc.guide.warnings = [payload, { raw: 'hidden warning field' }]
  Object.assign(doc.guide.sections[0], { example: payload, inference: payload })
  const text = renderHtml(doc)
  assert.equal(text.match(/<script>/g).length, 1)
  assert.equal(text.match(/&lt;script&gt;run\(\)&lt;\/script&gt;/g).length, 3)
  assert.doesNotMatch(text, /<img|hidden warning field|321 字符|href="https:\/\/example/)
  assert.doesNotMatch(renderMarkdown(doc), /<script>|<img|\[click\]\(|https:\/\/example|hidden warning field|321 字符/)
})
