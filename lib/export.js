const kinds = new Map([
  ['discussion', '讨论记录'], ['question', '疑问'], ['idea', '灵感'], ['personal', '个人笔记'],
])

const html = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])

// Treat generated Markdown as text, including links, raw HTML and GFM autolinks.
function markdown(value) {
  return String(value ?? '').replace(/\r\n?/g, '\n')
    .replace(/([\\`*_[\]#|~])/g, '\\$1')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/^([ \t]*)([-+=!])/gm, '$1\\$2')
    .replace(/^([ \t]*\d+)([.)])/gm, '$1\\$2')
    .replace(/:(?=\/\/)/g, '&#58;').replace(/\bwww\./gi, 'www&#46;').replace(/@/g, '&#64;')
}
const heading = value => markdown(value).replace(/\s+/g, ' ').trim()
const quote = value => markdown(value).replace(/^/gm, '> ')
const pageNo = n => Number.isSafeInteger(n) && n > 0
const pageLabel = n => `第 ${n} 页`
const sourceId = value => /^https:\/\/arxiv\.org\/abs\/((?:\d{4}\.\d{4,5}|[a-z][a-z.-]{0,24}\/\d{7})(?:v[1-9]\d*)?)$/i.exec(value)?.[1]
const kindLabel = note => kinds.get(note.kind) ?? '个人笔记'

function noteInfo(note) {
  const parts = [kindLabel(note)]
  if (Number.isSafeInteger(note.turn) && note.turn >= 0) parts.push(`第 ${note.turn} 轮`)
  if (Number.isSafeInteger(note.seq) && note.seq >= 0) parts.push(`会话事件 #${note.seq}`)
  if (note.edited) parts.push('已编辑')
  if (note.fallback) parts.push('对话摘录')
  return parts.join(' · ')
}

function snapshot(note) {
  const rank = note.snapshot?.rank
  if (!Number.isSafeInteger(rank) || rank <= 0 || rank > 4096) return ''
  const params = (2 * 4096 * rank).toLocaleString('zh-CN')
  return `LoRA 示例 · 单个 4096 × 4096 矩阵，秩 r = ${rank}，新增可训练参数 ${params} 个。`
}

const letter = index => Number.isInteger(index) && index >= 0 && index < 26 ? String.fromCharCode(65 + index) : '—'

function notices(paper, guide) {
  const info = []
  if (paper.truncated) info.push('原文已截断，导读仅覆盖已提取的部分。')
  if (guide.fallback) info.push('当前为原文摘录，尚未生成完整导读。')
  return info.join(' ')
}

export function renderMarkdown({ paper, guide, notes }, { includeTranscript = false } = {}) {
  const id = sourceId(paper.source)
  const source = id ? `[arXiv ${id}](https://arxiv.org/abs/${id})` : heading(paper.source)
  const out = [`# ${heading(paper.title)}`, source, notices(paper, guide), '## 论文导读', markdown(guide.overview)]
  for (const section of guide.sections) {
    const page = pageNo(section.page) ? ` · ${pageLabel(section.page)}` : ''
    out.push(`### ${heading(section.title)}${page}`, markdown(section.body))
    if (section.steps?.length) out.push(section.steps.map((s, i) => `${i + 1}. ${heading(s)}`).join('\n'))
    if (section.quote) out.push(quote(section.quote))
  }
  if (guide.questions.length || guide.quiz?.length) out.push('## 自测问题')
  for (const q of guide.quiz ?? []) {
    out.push(`### ${heading(q.question)}`, q.choices.map((c, i) => `- ${letter(i)}. ${heading(c)}`).join('\n'))
    const page = pageNo(q.page) ? ` · ${pageLabel(q.page)}` : ''
    out.push(`**参考答案 ${letter(q.answer)}**${page}　${markdown(q.explanation)}`)
  }
  out.push(guide.questions.map(q => `- [ ] ${heading(q)}`).join('\n'))
  if (notes.length) out.push('## 阅读笔记')
  for (const note of notes) {
    const page = pageNo(note.page) ? ` · ${pageLabel(note.page)}` : ''
    out.push(`### ${heading(note.title)}`, noteInfo(note) + page, markdown(note.body), snapshot(note))
    if (note.quote) out.push(quote(note.quote))
    if (includeTranscript === true) {
      if (note.question) out.push('**提问**', quote(note.question))
      if (note.answer) out.push('**回答**', quote(note.answer))
    }
  }
  return out.filter(Boolean).join('\n\n') + '\n'
}

const css = `
:root{color-scheme:light dark;--bg:#f7f7f2;--paper:#fff;--ink:#192c2a;--muted:#536560;--green:#006957;--tint:#e6f1eb;--line:#d9e2db}
@media(prefers-color-scheme:dark){
  :root{--bg:#121b1a;--paper:#1b2725;--ink:#edf2ec;--muted:#acc0b9;--green:#88dbc5;--tint:#213b35;--line:#374845}
}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:var(--bg);font:16px/1.85 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
main{max-width:850px;margin:auto;padding:48px clamp(16px,4vw,44px) 64px}
header{border-top:4px solid var(--green);padding-top:14px}
h1,h2,h3{line-height:1.45;margin:0;text-wrap:pretty}
h1,h2{font-family:Georgia,"Songti SC","Noto Serif CJK SC",serif}
h1{font-size:clamp(26px,4.5vw,38px);margin:16px 0}
h2{font-size:23px;margin:32px 0 12px}
h3{font-size:18px}
p,blockquote{white-space:pre-wrap;margin:10px 0 0}
a{color:var(--green);text-underline-offset:4px}
a:hover{text-decoration-thickness:2px}
small,footer,.meta{color:var(--muted);font-size:14px}
.meta,nav,.row{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap}
.row{justify-content:space-between}
strong,summary,output{color:var(--green)}
nav{padding:14px 0;border-block:1px solid var(--line);margin:24px 0 0;font-size:15px}
nav a{text-decoration:none}
nav a:hover{text-decoration:underline}
#search{flex:1;min-width:145px;border:1px solid var(--line);border-radius:8px;padding:8px 12px;color:inherit;background:var(--paper);font:inherit}
article,.page,.check{margin-top:12px;background:var(--paper);border-radius:12px;border:1px solid var(--line);padding:18px clamp(14px,3vw,24px)}
article .meta{margin:0 0 5px}
.overview{background:var(--tint);border:none;font-size:17px}
.overview p{margin:0}
blockquote{padding-left:15px;border-left:3px solid var(--green);font-size:15px;color:var(--muted)}
summary,label{cursor:pointer}
summary{font-weight:600}
summary small{font-weight:400;margin-left:10px}
article details{border-top:1px solid var(--line);margin-top:16px;padding-top:12px;font-size:15px}
.experiment{padding:10px 14px;background:var(--tint);border-radius:8px;font-size:15px}
#lab{font-variant-numeric:tabular-nums;scroll-margin:16px}
#rank{flex:1;min-width:120px;cursor:pointer}
#lab label{margin-top:10px}
#result{font-size:18px}
button[data-rank]{margin-left:8px;padding:2px 10px;border:1px solid var(--green);border-radius:6px;color:var(--green);background:var(--paper);font:inherit;cursor:pointer}
.choice{display:block;margin-top:6px}
input{accent-color:var(--green)}
.check{display:flex;align-items:baseline;gap:12px;padding-block:12px}
input[type=checkbox]{accent-color:var(--green);transform:scale(1.2)}
input:checked+span{color:var(--muted);text-decoration:line-through}
.page:target{border-color:var(--green)}
.page p{font-family:Georgia,"Songti SC",serif}
footer{margin-top:32px;padding-top:14px;border-top:1px solid var(--line)}
[hidden]{display:none!important}
@media print{
  :root{color-scheme:light;--ink:#111;--muted:#444;--green:#153b35;--line:#bbb;--bg:white;--paper:white;--tint:white}
  body{font-size:10.5pt;line-height:1.55}
  main{padding:0;max-width:none}
  h1{font-size:19pt}h2{font-size:15pt;margin:16px 0 4px}h3{font-size:12pt}
  article,.check{padding:8px 0;border:0;border-bottom:1px solid #ccc;border-radius:0;margin:0;break-inside:avoid}
  .overview{font-size:11pt}h1,h2,h3{break-after:avoid}
  nav,#source,.transcript,output,#results,footer,#rank,button[data-rank]{display:none!important}
  [data-item][hidden],section[hidden]{display:block!important}
  a{color:inherit;text-decoration:none}
}`

const lab = `<article data-item id="lab">
  <h3>LoRA · 低秩更新算例</h3>
  <small>以单个 4096 × 4096 权重矩阵为例，不计偏置。</small>
  <label class="row"><strong id="rank-label">秩 r = 8</strong>
    <input type="range" min="0" max="6" step="1" value="2" id="rank" aria-valuetext="秩 8">
  </label>
  <p id="formula">(4096 × 8) × (8 × 4096)</p>
  <p class="experiment" aria-live="polite"><strong id="result">65,536 个可训练参数，占原矩阵的 1/256</strong></p>
</article>`

// Static script only. No paper content is interpolated into executable code.
const script = `
const input = document.getElementById('search')
const items = Array.from(document.querySelectorAll('[data-item]'))
function filter(){
  const q = input.value.trim().toLowerCase()
  let count = 0
  for(const el of items){
    el.hidden = q !== '' && !el.textContent.toLowerCase().includes(q)
    if(!el.hidden) count++
  }
  for(const part of document.querySelectorAll('section')){
    part.hidden = !part.querySelector('[data-item]:not([hidden])')
  }
  document.getElementById('results').textContent = q ? '找到 ' + count + ' 项' : ''
}
input.hidden = false
input.addEventListener('input', filter)
function reveal(){
  const target = document.getElementById(location.hash.slice(1))
  if(!target) return
  if(target.hidden || target.closest('[hidden]')){ input.value = ''; filter() }
  if(target.matches('.page')) target.open = true
  target.scrollIntoView({block:'start'})
}
window.addEventListener('hashchange', reveal)
document.addEventListener('click', e => {
  if(e.target.hash && e.target.hash === location.hash) reveal()
})
reveal()
const checks = Array.from(document.querySelectorAll('#review [data-item]'))
function progress(){
  const meter = document.querySelector('output')
  if(meter) meter.textContent = '已复习 ' + checks.filter(item => item.querySelector(':checked')).length + ' / ' + checks.length
}
for(const item of checks) item.addEventListener('change', progress)
progress()
const slider = document.getElementById('rank')
if(slider){
  function updateRank(){
    const rank = 2 ** (Number(slider.value) + 1)
    slider.setAttribute('aria-valuetext', '秩 ' + rank)
    document.getElementById('rank-label').textContent = '秩 r = ' + rank
    document.getElementById('formula').textContent = '(4096 × ' + rank + ') × (' + rank + ' × 4096)'
    document.getElementById('result').textContent = (8192 * rank).toLocaleString('zh-CN') +
      ' 个可训练参数，占原矩阵的 1/' + (2048 / rank)
  }
  slider.addEventListener('input', updateRank)
  updateRank()
  for(const button of document.querySelectorAll('button[data-rank]')){
    button.hidden = false
    button.addEventListener('click', () => {
      input.value = ''
      filter()
      slider.value = String(Math.log2(Number(button.dataset.rank)) - 1)
      updateRank()
      slider.focus({preventScroll:true})
      document.getElementById('lab').scrollIntoView({block:'center'})
    })
  }
}`

export function renderHtml({ paper, guide, notes }, { includeTranscript = false } = {}) {
  const pages = paper.pages.filter(p => pageNo(p.number))
  const available = new Set(pages.map(p => p.number))
  const cite = n => available.has(n) ? `<a href="#page-${n}">${pageLabel(n)}</a>` : ''
  const id = sourceId(paper.source)
  const source = id ? `<a href="https://arxiv.org/abs/${id}" rel="noreferrer">arXiv ${id}</a>` : html(paper.source)
  const notice = notices(paper, guide)
  const lora = /2106\.09685/.test(paper.source) || /\bLoRA\b/i.test(paper.title)
  function entry(item, isNote) {
    const example = isNote && snapshot(item)
    const rank = item.snapshot?.rank
    const replay = example && lora && [2, 4, 8, 16, 32, 64, 128].includes(rank)
      ? `<button hidden type="button" data-rank="${rank}" aria-controls="lab">回放 r = ${rank}</button>` : ''
    const steps = !isNote && item.steps?.length
      ? `<details><summary>分步讲解</summary><ol>${item.steps.map(step => `<li>${html(step)}</li>`).join('')}</ol></details>` : ''
    const transcript = includeTranscript === true && isNote && (item.question || item.answer)
      ? `<details class="transcript"><summary>查看原始问答</summary>
          ${item.question ? `<p><strong>提问</strong>　${html(item.question)}</p>` : ''}
          ${item.answer ? `<p><strong>回答</strong>　${html(item.answer)}</p>` : ''}
        </details>` : ''
    return `<article data-item>
      <div class="meta">${isNote ? `<strong>${noteInfo(item)}</strong>` : ''}${cite(item.page)}</div>
      <h3>${html(item.title)}</h3><p>${html(item.body)}</p>
      ${example ? `<p class="experiment">${example}${replay}</p>` : ''}${steps}
      ${item.quote ? `<blockquote>${html(item.quote)}</blockquote>` : ''}${transcript}
    </article>`
  }
  const questions = (guide.quiz ?? []).map((q, i) => `<article data-item>
    <h3>${html(q.question)}</h3>
    ${q.choices.map((c, j) => `<label class="choice"><input type="radio" name="quiz-${i}"> ${letter(j)}. ${html(c)}</label>`).join('\n')}
    <details><summary>查看答案和解析</summary>
      <p><strong>参考答案 ${letter(q.answer)}</strong>　${cite(q.page)}</p><p>${html(q.explanation)}</p>
    </details></article>`)
  questions.push(...guide.questions.map(q => `<label data-item class="check"><input type="checkbox"><span>${html(q)}</span></label>`))
  const originals = pages.map(p => `<details data-item class="page" id="page-${p.number}">
      <summary>${pageLabel(p.number)}<small>${p.text.length.toLocaleString('zh-CN')} 字符</small></summary>
      <p>${html(p.text)}</p></details>`)
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${html(paper.title)} · 论文笔记</title><style>${css}</style></head>
<body><main>
<header>
  <div class="row"><strong>论文笔记</strong><small>${pages.length} 页原文 · ${notes.length} 条笔记</small></div>
  <h1>${html(paper.title)}</h1><div class="meta">${source}</div>
  ${notice ? `<p><small>${notice}</small></p>` : ''}
</header>
<nav aria-label="本页导航">
  <a href="#guide">导读</a>${notes.length ? '<a href="#notes">笔记</a>' : ''}
  ${questions.length ? '<a href="#review">自测</a>' : ''}${pages.length ? '<a href="#source">原文</a>' : ''}
  <input hidden type="search" id="search" placeholder="搜索导读、笔记和原文" aria-label="全文搜索">
  <small role="status" id="results"></small>
</nav>
<section id="guide"><h2>论文导读</h2>
  <article class="overview" data-item><p>${html(guide.overview)}</p></article>
  ${lora ? lab : ''}
  ${guide.sections.map(item => entry(item, false)).join('\n')}
</section>
${notes.length ? `<section id="notes"><h2>阅读笔记</h2>${notes.map(item => entry(item, true)).join('\n')}</section>` : ''}
${questions.length ? `<section id="review"><div class="row"><h2>自测问题</h2><output></output></div>${questions.join('\n')}</section>` : ''}
${pages.length ? `<section id="source"><h2>论文原文</h2>${originals.join('\n')}</section>` : ''}
<footer>离线阅读版 · 打印时仅保留导读、笔记和自测问题。${questions.length ? '复习进度仅在当前页面保留。' : ''}</footer>
</main><script>${script}</script></body></html>`
}
