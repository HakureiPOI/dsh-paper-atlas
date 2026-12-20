import { paragraphs, sourceLanguage } from './translation.js'
import { annotationColors } from './annotations.js'
import { mathHtml, mathParts } from './math.js'

const kinds = new Map([
  ['discussion', '讨论记录'], ['question', '疑问'], ['idea', '灵感'], ['personal', '个人笔记'],
])

const html = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])

function prose(value) {
  if (typeof value !== 'string' || !/[$\\]/.test(value)) return html(value)
  return mathParts(value).map(part => part.html
    ? `<span class="math">${part.html}</span>`
    : html(part.text)).join('')
}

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

// Only export reader-facing evidence. Repair targets and suggested-question
// context can contain rejected claims or quotations unsuitable for sharing.
function guideNotices(guide) {
  const lines = []
  const c = guide.coverage
  if (Array.isArray(c?.pages) && c.pages.every(pageNo) && pageNo(c.total) &&
      Number.isSafeInteger(c.characters) && c.characters >= 0 &&
      Number.isSafeInteger(c.structured) && c.structured >= 0) {
    lines.push(`导读取材 · ${c.pages.length} / ${c.total} 页 · ${c.characters} 字符 · ${c.structured} 处结构化内容` +
      (c.partial ? ' · 仅覆盖节选' : ''))
    lines.push(pageNo(c.images) ? `导读模型未读取图片，请对照原文核对 ${c.images} 处图表。` : '导读模型未读取图片。')
  }
  if (Array.isArray(guide.warnings)) {
    for (const warning of guide.warnings) if (typeof warning === 'string' && warning.trim()) lines.push(warning)
  }
  return lines
}

function guideDetails(section) {
  const details = []
  if (typeof section.example === 'string' && section.example.trim()) details.push(['教学示例', section.example])
  if (typeof section.inference === 'string' && section.inference.trim()) details.push(['模型推断', section.inference])
  if (section.evidenceMissing) details.push(['缺少直接引文', '请核对原文后再引用这条解读。'])
  return details
}

const colorOf = a => annotationColors.get(a.color) || annotationColors.get('yellow')
const highlight = (value, entry) => `<mark style="background:${colorOf(entry)[1]};color:#172e2a">${html(value)}</mark>`

// Use provenance instead of the editable category or title. A discussion
// remains a discussion after the reader renames it, reclassifies it or edits it.
function discussion(note) {
  return note.seq != null || note.turn != null || note.question != null || note.answer != null || note.fallback === true
}

function included(notes, scope) {
  if (scope === 'full') return notes
  if (scope === 'without-discussion') return notes.filter(n => !discussion(n))
  if (scope === 'handwritten') return notes.filter(n => !discussion(n) && n.origin === 'manual')
  throw new Error('请重新选择导出范围。')
}

// The hand-written format deliberately has no article metadata, search index,
// quotes, images or embedded reader. Only explicit fields can leave the notebook.
function handwritten(notes, annotations, asHtml) {
  const entries = notes.map(n => [n.title, n.body])
  for (const a of annotations) if (a.comment?.trim()) entries.push(['批注', a.comment])
  if (!entries.length) throw new Error('还没有可导出的手写笔记或批注评论。')
  if (!asHtml) return ['# 手写笔记', ...entries.flatMap(([title, body]) =>
    ['## ' + heading(title), markdown(body)])].join('\n\n') + '\n'
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>手写笔记</title><style>
:root{color-scheme:light dark}
main{max-width:42em;margin:2em auto;padding:0 1em;font:18px/1.8 system-ui,sans-serif;overflow-wrap:anywhere}
article{border-top:1px solid currentColor;margin-top:1.8em}
h2{font-size:1.17em}p{white-space:pre-wrap}
</style></head>
<body><main><h1>手写笔记</h1>${entries.map(([title, body]) =>
    `<article><h2>${html(title)}</h2><p>${html(body)}</p></article>`).join('\n')}</main></body></html>`
}

export function renderMarkdown({ paper, guide, notes, annotations = [] }, { scope = 'full', includeTranscript = false } = {}) {
  notes = included(notes, scope)
  if (scope === 'handwritten') return handwritten(notes, annotations, false)
  const id = sourceId(paper.source)
  const source = id ? `[arXiv ${id}](https://arxiv.org/abs/${id})` : heading(paper.source)
  const out = [`# ${heading(paper.title)}`, source, notices(paper, guide), '## 论文导读', markdown(guide.overview)]
  for (const line of guideNotices(guide)) out.push(quote(line))
  for (const section of guide.sections) {
    const page = pageNo(section.page) ? ` · ${pageLabel(section.page)}` : ''
    out.push(`### ${heading(section.title)}${page}`, markdown(section.body))
    if (section.steps?.length) out.push(section.steps.map((s, i) => `${i + 1}. ${heading(s)}`).join('\n'))
    for (const [label, text] of guideDetails(section)) out.push(`**${label}**　${markdown(text)}`)
    if (section.quote && !section.evidenceMissing) out.push(quote(section.quote))
  }
  if (guide.questions.length || guide.quiz?.length) out.push('## 自测问题')
  for (const q of guide.quiz ?? []) {
    out.push(`### ${heading(q.question)}`, q.choices.map((c, i) => `- ${letter(i)}. ${heading(c)}`).join('\n'))
    const page = pageNo(q.page) ? ` · ${pageLabel(q.page)}` : ''
    out.push(`**参考答案 ${letter(q.answer)}**${page}　${markdown(q.explanation)}`)
  }
  out.push(guide.questions.map(q => `- [ ] ${heading(q)}`).join('\n'))
  if (annotations.length) out.push('## 划词批注')
  for (const entry of annotations) {
    const page = pageNo(entry.page) ? pageLabel(entry.page) + ' · ' : ''
    out.push(`### ${page}${colorOf(entry)[0]}高亮`, quote(entry.quote), markdown(entry.comment))
  }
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
:root{color-scheme:light dark;--bg:#fffefa;--paper:#fff;--ink:#202d2b;--muted:#566964;--green:#086456;--tint:#edf5f1;--line:#dce4df;--rule:#9fc3b4;--size:18px;--serif:Georgia,"Noto Serif CJK SC","Songti SC",serif}
@media(prefers-color-scheme:dark){
  :root{--bg:#141b1a;--paper:#1b2725;--ink:#edf2ec;--muted:#aec5be;--green:#8adaca;--tint:#203632;--line:#374845;--rule:#578478}
}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:var(--bg);font:var(--size)/1.85 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
main{max-width:850px;margin:auto;padding:clamp(24px,6vw,56px) clamp(18px,5vw,46px) 60px}
header{border-top:3px solid var(--green);padding-top:14px}
h1,h2,h3{line-height:1.42;margin:0;text-wrap:pretty}
h1,h2{font-family:var(--serif)}
h1{font-size:clamp(26px,4.5vw,38px);margin:20px 0 10px}
h2{font-size:1.36em}
h3{font-size:1.06em}
p,blockquote{white-space:pre-wrap;margin:9px 0 0}
a{color:var(--green);text-underline-offset:4px}
a:hover{text-decoration-thickness:2px}
small,footer,.meta,output,header .row,.tools{color:var(--muted);font-size:14px}
.meta,nav,.row,.tools,.zoom-bar{display:flex;align-items:center;gap:8px 16px;flex-wrap:wrap}
.row,.tools,.zoom-bar{justify-content:space-between}
strong,summary,output{color:var(--green)}
nav{padding:14px 0;border-block:1px solid var(--line);margin:24px 0 0;font-size:15px}
nav a{text-decoration:none}
nav a:hover{text-decoration:underline}
#search{flex:1;min-width:150px;border:1px solid var(--line);border-radius:7px;padding:4px 12px;color:inherit;background:var(--paper);font:inherit}
#results:empty{display:none}
button,select{font:inherit;color:inherit;border:1px solid var(--line);background:var(--paper);border-radius:6px;cursor:pointer;padding:3px 10px}
button:hover{border-color:var(--rule);color:var(--green)}
button:disabled{opacity:.5;cursor:default}
:focus-visible{outline:2px solid var(--green);outline-offset:3px}
section{margin:2em 0;scroll-margin:20px}
article{padding:1.05em 0}
article+article,.page+.page{border-top:1px solid var(--line)}
article .meta{margin-bottom:4px}
.overview{padding:.85em 0 1.3em;font-family:var(--serif);font-size:1.08em}
.overview p{margin:0}
blockquote{margin:16px 0 0;padding-left:16px;border-left:2px solid var(--rule);font:1em/1.7 var(--serif);color:var(--muted)}
summary,label{cursor:pointer}
summary{font-weight:600}
summary small{font-weight:400;margin-left:10px}
article details{margin-top:14px;font-size:.94em}
.experiment{padding:10px 14px;background:var(--tint);border-radius:6px;font-size:.94em}
#lab{font-variant-numeric:tabular-nums;scroll-margin:16px}
#rank{flex:1;min-width:120px;cursor:pointer}
#lab label{margin-top:10px}
#result{font-size:1.1em}
button[data-rank]{margin-left:8px;color:var(--green)}
.choice{display:block;margin-top:6px}
input{accent-color:var(--green)}
.check{display:flex;align-items:baseline;gap:12px;padding:10px 0}
input[type=checkbox]{transform:scale(1.2)}
input:checked+span{color:var(--muted);text-decoration:line-through}
.tools{background:var(--bg);position:sticky;top:0;z-index:2;padding:12px 0;border-bottom:1px solid var(--line);gap:8px}
.tools:not([data-ready])>:not(#outline){display:none}
.tools div,.zoom-bar div{display:flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums}
.tools select{max-width:110px;min-height:34px}
.tools button,.zoom-bar button{min-height:34px}
.tools [aria-pressed]{background:none;border-color:transparent}
.tools [aria-pressed=true]{color:var(--green);background:var(--tint);font-weight:650}
#outline summary{padding:3px 9px;border:1px solid var(--line);border-radius:6px}
#outline[open] summary{background:var(--tint)}
#outline nav{display:block;padding:6px;margin:0;background:var(--paper);border:1px solid var(--line);border-radius:9px}
.tools[data-ready] #outline nav{position:absolute;top:100%;left:0;width:min(100%,30rem);max-height:min(60dvh,30rem);overflow:auto;overscroll-behavior:contain;box-shadow:0 12px 36px #11251e21}
#outline a{padding:9px 10px;display:flex;gap:10px;justify-content:space-between;align-items:baseline;line-height:1.5;color:var(--ink);border-radius:5px;font-weight:600}
#outline a[data-level="2"]{padding-left:24px;font-weight:450}
#outline a[data-level="3"]{padding-left:40px;font-size:14px;font-weight:400}
#outline a:hover,#outline a[aria-current]{background:var(--tint);color:var(--green);text-decoration:none}
#outline small{white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12px}
:where(#outline) .pair>span{display:block}
[data-language=both] #outline .pair>span+span{color:var(--muted);font-size:.92em;font-weight:400}
#font-size,#zoom-level{min-width:3.6em;text-align:center}
.page,.flow [id]{scroll-margin-top:80px}
.page>summary{padding:14px 0;font-size:.93em}
.page:target>summary{color:var(--ink);text-decoration:underline var(--rule);text-underline-offset:5px}
.page[open]{padding-bottom:24px}
.reading{margin:0 auto;max-width:68ch;font-family:var(--serif);line-height:1.92}
.reading p{margin:0}
.reading p[lang=en]{font-size:1.08em;line-height:1.7;hyphens:auto}
.pair+.pair,.plain p+p{margin-top:1.05em}
[data-language=zh] .pair [lang=en]:not(.shared),[data-language=en] .pair [lang=zh]:not(.shared){display:none}
[data-language=both] .pair p+p{margin-top:.48em;color:var(--green);padding-left:.85em;border-left:2px solid var(--rule)}
.reading-note{display:block;margin:0 0 .7em}
.facsimile{display:block;max-width:100%;width:100%;padding:0;margin:0 auto 1.25em;color:var(--green);font-size:14px;cursor:zoom-in;overflow:hidden}
.facsimile img{width:100%;height:auto;display:block}
.facsimile span{display:block;padding:6px 10px;border-top:1px solid var(--line)}
.sheet{position:relative}
.sheet>summary{font:500 13px/1.6 system-ui,sans-serif;color:var(--muted);font-variant-numeric:tabular-nums}
.sheet .facsimile{position:absolute;right:0;top:8px;width:auto;border-color:transparent;color:var(--green);background:none;padding:4px 8px;margin:0}
.sheet .facsimile:hover{background:var(--tint)}
.artwork{position:absolute;width:0;height:0;overflow:hidden}
.flow .pair{margin:0}
.flow .pair>span{display:block}
.flow p{line-height:1.83}
.flow .para>span[lang=en]{font-size:1.07em;line-height:1.68;hyphens:auto}
.flow .para+.para{margin-top:1.1em}
[data-language=both] .flow .pair>span+span{margin-top:.45em;color:var(--green);padding-left:.8em;border-left:2px solid var(--rule)}
.flow .title,.flow .head{line-height:1.38;text-wrap:pretty;letter-spacing:-.015em}
.flow .title{font-size:1.7em;margin-bottom:.52em}
.flow .head{font-size:1.32em;margin:1.6em 0 .65em;padding-top:.6em;border-top:2px solid var(--rule)}
.flow .level-2{font-size:1.18em;margin-top:1.3em;padding-top:0;border:0}
.flow .level-3{font:650 1.02em/1.52 system-ui,sans-serif;margin-top:1.15em;padding-top:0;border:0}
.flow .head:first-child{margin-top:0}
.flow [id]:target{background:var(--tint);outline:4px solid var(--tint)}
[data-language=both] .flow :is(.title,.head)>span+span{padding:0;border:0;margin-top:.22em;font-size:.84em;font-weight:500}
.flow .byline,.flow .caption{font: .84em/1.61 system-ui,sans-serif;color:var(--muted);margin:.48em 0}
.flow .byline+.para,.flow .caption+.para{margin-top:1.1em}
.flow .caption{font-weight:550;text-wrap:pretty}
.flow figure{margin:1.25em auto .6em}
.flow .caption+figure{margin-top:.6em}
.plate{display:block;padding:0;margin:auto;width:100%;overflow:hidden;background:#fff;cursor:zoom-in}
.plate img,.plate svg,.zoom-page svg{display:block;width:100%;height:auto;background:white}
.math{display:inline-block;max-width:100%;overflow-x:auto;vertical-align:middle;line-height:normal}
.math:has(math[display=block]),.technical .math{display:block;padding:.5em 0;text-align:center}
.technical figcaption{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:.5em}
.technical figcaption,.technical summary{font:550 .78em/1.6 system-ui,sans-serif;color:var(--muted)}
.technical button[data-copy]{color:var(--green)}
.technical summary{margin-top:.5em;font-weight:400}
.technical pre{padding:.85em 1em;margin:.4em 0 0;overflow:auto;white-space:pre;tab-size:4;background:var(--tint);border-radius:6px}
.technical code{font:.9em/1.65 ui-monospace,"SFMono-Regular",Consolas,monospace}
.technical .grid{overflow:auto}
.technical table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
.technical td{padding:.35em .7em;border-bottom:1px solid var(--line);white-space:nowrap}
.technical tr:first-child{font-weight:600;color:var(--green);background:var(--tint)}
@media(min-width:760px){
  .with-figure{display:grid;grid-template-columns:minmax(200px,35%) 1fr;align-items:start;gap:1.5em}
  .with-figure .facsimile{position:sticky;top:76px;margin:0}
  .with-figure>div{min-width:0}
}
@media(max-width:500px){
  #search{flex-basis:100%}
  .tools{font-size:13px}
  .tools button{padding:3px 7px}
  .tools select{order:3;flex:1;min-width:82px;max-width:none}
  .tools:has([data-lang]) select{flex-basis:55%}
  .tools [aria-label="阅读字号"]{order:4}
  .page,.flow [id]{scroll-margin-top:130px}
  .zoom-bar{gap:4px;padding:8px;font-size:13px}
  .zoom-bar button{padding:3px 6px}
}
dialog{margin:auto;width:min(97vw,1500px);max-width:97vw;max-height:96dvh;height:94vh;height:94dvh;border:none;border-radius:8px;padding:0;overflow:hidden;color:var(--ink);background:var(--bg)}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:rgba(10,20,18,.7)}
body:has(dialog[open]){overflow:hidden}
.zoom-bar{font-size:14px;padding:10px 14px;border-bottom:1px solid var(--line)}
.zoom-page{overflow:auto;overscroll-behavior:contain;flex:1;background:var(--line);display:flex;flex-direction:column}
.zoom-page img,.zoom-page svg{display:block;width:100%;margin:auto 0;flex:none}
footer{margin-top:32px;padding-top:14px;border-top:1px solid var(--line)}
[hidden]{display:none!important}
@media print{
  :root{color-scheme:light;--ink:#111;--muted:#444;--green:#153b35;--line:#bbb;--bg:white;--paper:white;--tint:white}
  body{font-size:10.5pt;line-height:1.55}
  main{padding:0;max-width:none}
  h1{font-size:19pt}h2{font-size:15pt;margin:16px 0 4px}h3{font-size:12pt}
  article,.check{padding:8px 0;border:0;border-bottom:1px solid #ccc;border-radius:0;margin:0;break-inside:avoid}
  .overview{font-size:11pt}h1,h2,h3{break-after:avoid}
  nav,#source,dialog,.transcript,output,#results,footer,#rank,button[data-rank]{display:none!important}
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
const beforeSearch = new Map()
function filter(){
  const q = input.value.trim().toLowerCase()
  let count = 0
  for(const el of items){
    const page = el.matches('.page')
    const language = page && reader.dataset.language
    const text = q && language && language !== 'both' && el.querySelector('.pair')
      ? Array.from(el.querySelectorAll('.pair [lang=' + language + '], .pair .shared, .technical code'), p => p.textContent).join(' ')
      : el.textContent
    el.hidden = q !== '' && !text.toLowerCase().includes(q)
    if(!el.hidden) count++
    if(page && q){
      if(!beforeSearch.has(el)) beforeSearch.set(el, el.open)
      if(!el.hidden) el.open = true
    }else if(page && beforeSearch.has(el)){
      el.open = beforeSearch.get(el)
      beforeSearch.delete(el)
    }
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
  const page = target.closest('.page')
  if(page) page.open = true
  const anchor = target.matches('.page:first-of-type') ? reader : target
  if(page && anchor !== reader) anchor.style.scrollMarginTop = (tools.offsetHeight + 14) + 'px'
  anchor.scrollIntoView({block:'start'})
}
window.addEventListener('hashchange', reveal)
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="#"]')
  if(link && link.hash === location.hash) reveal()
})
const reader = document.getElementById('source')
const tools = document.getElementById('tools')
const jump = document.getElementById('jump')
const outline = document.getElementById('outline')
if(outline){
  const links = Array.from(outline.querySelectorAll('a'))
  const headings = links.map(link => document.getElementById(link.hash.slice(1)))
  outline.addEventListener('toggle', () => {
    if(!outline.open) return
    const top = tools.getBoundingClientRect().bottom + 24
    let current = -1
    for(let i=0; i<headings.length; i++){
      const box = headings[i].getBoundingClientRect()
      if(!box.height) continue
      if(current < 0 || box.top <= top) current = i
      if(box.top > top) break
    }
    for(const link of links) link.removeAttribute('aria-current')
    if(current >= 0){
      const active = links[current]
      active.setAttribute('aria-current','location')
      const menu = active.parentElement
      menu.scrollTop = active.offsetTop - (menu.clientHeight - active.clientHeight) / 2
    }
  })
  document.addEventListener('click', e => {
    if(outline.open && (!outline.contains(e.target) || e.target.closest('a'))) outline.open = false
  })
  document.addEventListener('keydown', e => {
    if(outline.open && e.key === 'Escape'){
      outline.open = false
      outline.querySelector('summary').focus({preventScroll:true})
    }
  })
}
// The page is readable and bilingual even with JavaScript disabled.
if(tools){
  tools.hidden = false
  tools.dataset.ready = 'true'
  function preservePlace(change){
    const top = tools.getBoundingClientRect().bottom
    const block = Array.from(reader.querySelectorAll('.page[open]:not([hidden]) :is(.pair,.plain p,figure)'))
      .find(el => el.getBoundingClientRect().bottom > top)
    const before = block && block.getBoundingClientRect().top
    change()
    if(block && before < window.innerHeight) window.scrollBy(0, block.getBoundingClientRect().top - before)
  }
  const languages = tools.querySelectorAll('button[data-lang]')
  for(const choice of languages) choice.addEventListener('click', () => {
    preservePlace(() => {
      reader.dataset.language = choice.dataset.lang
      for(const btn of languages) btn.setAttribute('aria-pressed', String(choice === btn))
    })
    if(input.value) filter()
  })
  let size = 18
  const steps = tools.querySelectorAll('button[data-size]')
  for(const btn of steps) btn.addEventListener('click', () => {
    preservePlace(() => {
      size = Math.max(14, Math.min(28, size + Number(btn.dataset.size)))
      document.documentElement.style.setProperty('--size', size + 'px')
      document.getElementById('font-size').textContent = size + ' px'
      for(const step of steps) step.disabled = Number(step.dataset.size) < 0 ? size === 14 : size === 28
    })
  })
}
if(jump) jump.addEventListener('change', () => {
  if(jump.value){
    if(location.hash === '#' + jump.value) reveal()
    else location.hash = jump.value
    jump.value = ''
  }
})
for(const btn of document.querySelectorAll('[data-copy]')){
  btn.hidden = false
  const label = btn.textContent
  btn.addEventListener('click', async () => {
    const block = btn.closest('figure')
    const code = block.querySelector('code')
    try{
      await navigator.clipboard.writeText(code.textContent)
      btn.textContent = '已复制'
    }catch{
      // Local files and sandboxed viewers may not expose the Clipboard API.
      const details = block.querySelector('details')
      if(details) details.open = true
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      btn.textContent = '已选中，请手动复制'
    }
    setTimeout(() => { btn.textContent = label }, 2200)
  })
}
const zoom = document.getElementById('zoom')
if(zoom){
  const view = zoom.querySelector('.zoom-page')
  let image
  const minus = document.getElementById('zoom-out')
  const plus = document.getElementById('zoom-in')
  let factor = 1
  function magnify(next){
    const ratio = next / factor
    const x = (view.scrollLeft + view.clientWidth / 2) * ratio - view.clientWidth / 2
    const y = (view.scrollTop + view.clientHeight / 2) * ratio - view.clientHeight / 2
    factor = next
    image.style.width = (100 * factor) + '%'
    document.getElementById('zoom-level').textContent = (100 * factor) + '%'
    minus.disabled = factor <= 1
    plus.disabled = factor >= 4
    view.scrollTo(x, y)
  }
  for(const btn of document.querySelectorAll('.facsimile,.plate')) btn.addEventListener('click', () => {
    const crop = btn.querySelector('svg')
    const preview = btn.querySelector('img')
    const title = btn.dataset.title || preview.alt
    image = crop ? crop.cloneNode(true) : document.createElement('img')
    if(!crop){
      image.src = preview ? preview.src : document.getElementById(btn.dataset.sheet).getAttribute('href')
      image.alt = title
    }
    view.replaceChildren(image)
    document.getElementById('zoom-title').textContent = title
    zoom.showModal()
    magnify(1)
    view.scrollTo(0, 0)
  })
  minus.addEventListener('click', () => magnify(factor - .5))
  plus.addEventListener('click', () => magnify(factor + .5))
  document.getElementById('zoom-close').addEventListener('click', () => zoom.close())
  zoom.addEventListener('close', () => { view.replaceChildren(); image = null })
}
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

function preview(uri) {
  const prefix = 'data:image/png;base64,'
  if (typeof uri !== 'string' || !uri.startsWith(prefix) || uri.length > 24 * 1024 * 1024) return false
  const data = uri.slice(prefix.length)
  // Only embed bounded PNGs. Never accept remote image URLs, HTML or SVG.
  if (data.length % 4 || !/^iVBORw0KGgoAAAANSUhEU[A-Za-z0-9+/]+={0,2}$/.test(data)) return false
  const header = Buffer.from(data.slice(0, 32), 'base64')
  if (header.length < 24) return false
  const width = header.readUInt32BE(16)
  const height = header.readUInt32BE(20)
  if (!width || !height || width > 8192 || height > 8192) return false
  return { uri, width, height }
}

function validPair(row) {
  return (row?.source === 'en' || row?.source === 'zh') &&
    typeof row.zh === 'string' && row.zh.trim() && typeof row.en === 'string' && row.en.trim()
}

// Physical coordinates are normalized to the same page as the embedded PNG.
// Only bounded numeric coordinates may reach an SVG viewBox.
function viewBox(crop, image) {
  if (!crop || !image) return
  const { x, y, w, h } = crop
  if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 ||
      x + w > 1.001 || y + h > 1.001) return
  const left = Math.floor(x * image.width), top = Math.floor(y * image.height)
  const width = Math.min(image.width, Math.ceil((x + w) * image.width)) - left
  const height = Math.min(image.height, Math.ceil((y + h) * image.height)) - top
  if (width > 0 && height > 0) return { box: [left, top, width, height].join(' '), width }
}

const technical = new Map([
  ['equation', '公式'], ['algorithm', '伪代码'], ['formal', '形式化表达'], ['code', '代码'],
])

// Body line boxes are in fractions of page height. Size crops in em so a
// short equation follows the reader's font size instead of filling the column.
function pageWidthEm(page, image) {
  const heights = page.rows.flatMap(row => row?.kind === 'body' && Array.isArray(row.boxes)
    ? row.boxes.map(b => b?.h) : []).filter(h => Number.isFinite(h) && h > .004 && h < .035)
  heights.sort((a, b) => a - b)
  const em = heights[Math.floor(heights.length / 2)] || .013
  const aspect = Number.isFinite(page.aspect) && page.aspect > 0 && page.aspect < 4
    ? page.aspect : image ? image.width / image.height : .77
  return aspect / em
}

function equation(row, text) {
  if (row.tex === true) return mathHtml(text, true)
  const parts = mathParts(text.trim())
  return parts.length === 1 && parts[0].html
}

// Keep MathML intact. Quotations remain visible in the annotation index
// even if reflow or math prevents an exact match in the offline article.
function annotatedSource(text, entries) {
  if (!entries || /[$\\]/.test(text)) return prose(text)
  const hits = entries.filter(a => Number.isInteger(a.textStart) && a.textStart >= 0 &&
    a.quote && text.slice(a.textStart, a.textStart + a.quote.length) === a.quote)
  const cuts = new Set([0, text.length])
  for (const a of hits) { cuts.add(a.textStart); cuts.add(a.textStart + a.quote.length) }
  const points = [...cuts].sort((a, b) => a - b)
  return points.slice(1).map((end, i) => {
    const start = points[i]
    const a = hits.findLast(a => a.textStart <= start && a.textStart + a.quote.length >= end)
    return a ? highlight(text.slice(start, end), a) : html(text.slice(start, end))
  }).join('')
}

function contentRows(page, pairs, image, figureImages, marks) {
  const result = []
  const pageWidth = pageWidthEm(page, image)
  for (const [i, row] of page.rows.entries()) {
    if (row?.kind === 'figure' || technical.has(row?.kind)) {
      const crop = viewBox(row.crop, image)
      const picture = !crop && preview(figureImages?.[page.number + ':' + i])
      const text = row.kind !== 'figure' && typeof row.text === 'string' && row.text.trim() ? row.text : ''
      const structured = row.structured
      if (!crop && !picture && !text && !structured) continue
      const w = row.crop?.w
      const width = Number.isFinite(w) && w > 0 && w <= 1 ? (w * pageWidth).toFixed(2) : null
      const math = !crop && !picture && row.kind === 'equation' && equation(row, text)
      result.push({ kind: row.kind, text, math, crop, picture, width, structured })
      continue
    }
    if (typeof row?.text !== 'string' || !row.text.trim()) continue
    const { text, kind } = row
    const source = ['en', 'zh'].includes(row.source) ? row.source : sourceLanguage(text)
    const cached = pairs?.[i]
    // A partial translation can be sparse or refer to a previous extraction.
    // Never substitute a stale translation for an unrelated paragraph.
    const other = source === 'en' ? 'zh' : 'en'
    const translated = kind !== 'meta' && validPair(cached) && cached.source === source &&
      cached[source] === text && cached[other] !== text
    const first = `<span${translated ? '' : ' class="shared"'} lang="${source}">${annotatedSource(text, marks.get(page.number + '-' + i))}</span>`
    const content = first + (translated ? `<span lang="${other}">${prose(cached[other])}</span>` : '')
    const level = kind === 'title' ? 0 : [1, 2, 3].includes(row.level) ? row.level : 1
    const id = kind === 'heading' || kind === 'title' ? `part-${page.number}-${i}` : ''
    result.push({ kind, content, translated, level, id })
  }
  return result
}

function readingPages(paper, translations, layout, { pageImages, figureImages, annotations }) {
  const marks = Map.groupBy(annotations, a => a.page + '-' + a.i)
  const byPage = new Map()
  for (const page of paper.pages) {
    if (pageNo(page.number) && page.text?.trim()) byPage.set(page.number, { number: page.number, text: page.text })
  }
  // Structured rows supersede the flattened extraction, even on a page made
  // entirely of graphics. Otherwise chart glyphs and running heads return.
  for (const page of layout?.pages ?? []) {
    if (!pageNo(page?.number) || !Array.isArray(page.rows)) continue
    if (paper.pdf ? page.number <= Math.min(paper.pageCount, 500) : byPage.has(page.number)) {
      byPage.set(page.number, page)
    }
  }
  // The text extractor can skip illustrated pages or stop at its character limit.
  // Include a cached image or translation for those physical pages as well.
  if (paper.pdf && pageNo(paper.pageCount)) {
    for (let n = 1; n <= Math.min(500, paper.pageCount); n++) {
      if (!byPage.has(n) && (pageImages?.[n] || translations?.[n])) byPage.set(n, { number: n, text: '' })
    }
  }
  return [...byPage.values()].sort((a, b) => a.number - b.number).map(p => {
    const { number } = p
    const image = preview(pageImages?.[number])
    const pairs = translations?.[number]
    if (p.rows) {
      const rows = contentRows(p, pairs, image, figureImages, marks)
      return { number, image, rows, translated: rows.some(row => row.translated) }
    }
    const translated = Array.isArray(pairs) && pairs.length && pairs.every(validPair)
    return { number, image, text: p.text, translated, pairs: translated ? pairs : null }
  }).filter(page => page.text || page.image || page.pairs || page.rows?.length)
}

function structuredBlock(block, visual, originalText) {
  const { kind, text, cells, num, format } = block
  const name = kind === 'table' ? '表格' : technical.get(kind)
  const math = kind === 'equation' && mathHtml(text, true)
  const heading = kind === 'algorithm' ? '<strong>' + html(originalText.split('\n')[0]) + '</strong>' : ''
  let content = ''
  if (math) content = `<div class="math">${math}</div>`
  if (cells) {
    const rows = cells.map(line => '<tr>' + line.map(cell => '<td>' + html(cell) + '</td>').join('') + '</tr>')
    content = `<div class="grid"><table><tbody>${rows.join('')}</tbody></table></div>`
  }
  const raw = `<pre><code>${html(text)}</code></pre>`
  const source = content ? `<details><summary>${math ? '查看公式源码' : '查看制表符文本'}</summary>${raw}</details>` : raw
  const original = visual && `<details${block.stacked ? ' open' : ''}><summary>对照 PDF 原图</summary>${visual}</details>`
  return `<figure class="technical"><figcaption>${name} ${html(num)} · ${html(format)}
    <button type="button" hidden data-copy aria-live="polite">复制${math ? '源码' : '文本'}</button></figcaption>
    ${heading}${content}${source}${original}</figure>`
}

function visualBlock({ kind, text, math, crop, picture, width, structured }, label, sheet) {
  const name = technical.get(kind)
  const title = label + (name || '图表')
  let visual = ''
  if (picture || crop) {
    const native = (picture || crop).width + 'px'
    const limit = width ? `min(${native},${width}em)` : native
    visual = `<button type="button" class="plate" style="max-width:${limit}" aria-haspopup="dialog" aria-label="放大${title}" data-title="${title}">
      ${picture ? `<img loading="lazy" decoding="async" width="${picture.width}" height="${picture.height}" src="${picture.uri}" alt="${title}">`
        : `<svg viewBox="${crop.box}" aria-hidden="true"><use href="#${sheet}"/></svg>`}
    </button>`
  } else if (math) visual = `<div class="math">${math}</div>`
  if (structured) return structuredBlock(structured, visual, text)
  if (!name) return `<figure>${visual}</figure>`
  const copy = text ? `<button type="button" hidden data-copy aria-live="polite">复制${math ? '源码' : '文本'}</button>` : ''
  let source = text ? `<pre><code>${html(text)}</code></pre>` : ''
  if (visual && source) source = `<details><summary>${math ? '查看公式源码' : '查看提取文本（以原图为准）'}</summary>${source}</details>`
  return `<figure class="technical"><figcaption>${name}${copy}</figcaption>${visual}${source}</figure>`
}

function structuredPage({ number, rows, image }) {
  const label = pageLabel(number)
  const sheet = 'sheet-' + number
  // Store each page once. Every chart references the same native raster,
  // including offline and without JavaScript. The dialog reuses that crop.
  const full = image ? `<svg class="artwork" aria-hidden="true"><defs>
      <image id="${sheet}" width="${image.width}" height="${image.height}" href="${image.uri}"/>
    </defs></svg>
    <button class="facsimile" type="button" aria-haspopup="dialog" aria-label="放大${label}原图" data-sheet="${sheet}" data-title="${label}原版">查看原版 ↗</button>` : ''
  const copy = rows.map(row => {
    const { kind, id, level, content } = row
    if (kind === 'figure' || technical.has(kind)) return visualBlock(row, label, sheet)
    if (id) {
      const tag = 'h' + (3 + level)
      const style = level === 0 ? 'title' : 'head level-' + level
      return `<${tag} id="${id}" class="pair ${style}">${content}</${tag}>`
    }
    const style = kind === 'meta' ? 'byline' : kind === 'caption' ? 'caption' : 'para'
    return `<p class="pair ${style}">${content}</p>`
  }).join('\n')
  return `<details data-item class="page sheet" id="page-${number}" open>
    <summary>${label}</summary>${full}
    <div class="reading flow">${copy}</div>
  </details>`
}

function paperPage(page) {
  const { number, text, image, pairs, rows } = page
  if (rows?.length) return structuredPage(page)
  const label = pageLabel(number)
  const badges = [pairs && '中英对照', image && '原版图像'].filter(Boolean).join(' · ')
  const figure = image ? `<button type="button" class="facsimile" aria-label="放大${label}原图" aria-haspopup="dialog">
      <img loading="lazy" decoding="async" width="${image.width}" height="${image.height}" src="${image.uri}" alt="${label}原版">
      <span>放大原版 · 查看图表和公式</span></button>` : ''
  const copy = pairs ? pairs.map(row => {
    const other = row.source === 'en' ? 'zh' : 'en'
    const line = lang => `<p lang="${lang}">${prose(row[lang])}</p>`
    if (row.zh === row.en) return `<div class="pair"><p class="shared">${prose(row.zh)}</p></div>`
    return `<div class="pair">${line(row.source)}${line(other)}</div>`
  }).join('\n') : paragraphs(text).map(para => `<p lang="${sourceLanguage(para)}">${prose(para)}</p>`).join('\n')
  const hint = !pairs && text ? '<small class="reading-note">此页未附译文，保留原文。</small>' : ''
  return `<details data-item class="page" id="page-${number}" open>
    <summary>${label}${badges ? `<small>${badges}</small>` : ''}</summary>
    <div${figure && copy ? ' class="with-figure"' : ''}>${figure}
      ${copy ? `<div>${hint}<div class="reading${pairs ? '' : ' plain'}">${copy}</div></div>` : ''}
    </div>
  </details>`
}

function reader(pages) {
  const translated = pages.filter(p => p.translated).length
  const scanned = pages.filter(p => p.image).length
  const figures = pages.reduce((n, p) => n + (p.rows?.filter(row => row.picture).length || 0), 0)
  const label = [translated ? translated + ' 页含译文' : '未附译文', scanned && scanned + ' 页附原图',
    figures && figures + ' 张原版切图'].filter(Boolean).join(' · ')
  const outline = pages.flatMap(p => (p.rows ?? []).filter(row => row.id).map(row =>
    `<a href="#${row.id}" data-level="${row.level}"><span class="pair">${row.content}</span><small>${pageLabel(p.number)}</small></a>`))
  return `<section id="source" data-language="both">
    <div class="row"><h2>论文原文</h2><small>${label}</small></div>
    <div id="tools" class="tools">
      ${outline.length ? `<details id="outline"><summary>大纲</summary><nav aria-label="论文大纲">${outline.join('\n')}</nav></details>` : ''}
      ${translated ? `<div role="group" aria-label="阅读语言">
        <button type="button" data-lang="both" aria-pressed="true">双语</button>
        <button type="button" data-lang="zh" aria-pressed="false">中文</button>
        <button type="button" data-lang="en" aria-pressed="false">英文</button>
      </div>` : ''}
      ${pages.length > 1 ? `<select id="jump" aria-label="跳至原文页">
        <option value="">跳至页码</option>
        ${pages.map(p => `<option value="page-${p.number}">${pageLabel(p.number)}</option>`).join('\n')}
      </select>` : ''}
      <div role="group" aria-label="阅读字号">
        <button type="button" data-size="-2" aria-label="减小字号">A−</button>
        <span id="font-size" aria-live="polite">18 px</span>
        <button type="button" data-size="2" aria-label="增大字号">A+</button>
      </div>
    </div>
    ${pages.map(paperPage).join('\n')}
  </section>${scanned || figures ? `<dialog id="zoom" aria-labelledby="zoom-title">
    <div class="zoom-bar">
      <strong id="zoom-title">原版图像</strong>
      <div>
        <button type="button" id="zoom-out" aria-label="缩小原图">−</button>
        <span id="zoom-level" aria-live="polite">100%</span>
        <button type="button" id="zoom-in" aria-label="放大原图">＋</button>
      </div>
      <button type="button" id="zoom-close" autofocus>关闭</button>
    </div>
    <div class="zoom-page" tabindex="0"></div>
  </dialog>` : ''}`
}

export function renderHtml({ paper, guide, notes, translations, layout, annotations = [] }, { scope = 'full', includeTranscript = false, pageImages, figureImages } = {}) {
  notes = included(notes, scope)
  if (scope === 'handwritten') return handwritten(notes, annotations, true)
  const pages = readingPages(paper, translations, layout, { pageImages, figureImages, annotations })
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
      ? `<details><summary>分步讲解</summary><ol>${item.steps.map(step => `<li>${prose(step)}</li>`).join('')}</ol></details>` : ''
    const details = isNote ? '' : guideDetails(item).map(([label, text]) =>
      `<p><strong>${label}</strong>　${prose(text)}</p>`).join('')
    const transcript = includeTranscript === true && isNote && (item.question || item.answer)
      ? `<details class="transcript"><summary>查看原始问答</summary>
          ${item.question ? `<p><strong>提问</strong>　${html(item.question)}</p>` : ''}
          ${item.answer ? `<p><strong>回答</strong>　${html(item.answer)}</p>` : ''}
        </details>` : ''
    return `<article data-item>
      <div class="meta">${isNote ? `<strong>${noteInfo(item)}</strong>` : ''}${cite(item.page)}</div>
      <h3>${prose(item.title)}</h3><p>${prose(item.body)}</p>
      ${example ? `<p class="experiment">${example}${replay}</p>` : ''}${steps}${details}
      ${item.quote && (isNote || !item.evidenceMissing) ? `<blockquote>${prose(item.quote)}</blockquote>` : ''}${transcript}
    </article>`
  }
  const marked = annotations.map(a => `<article data-item>
    <div class="meta">${colorOf(a)[0]}高亮　${cite(a.page) || (pageNo(a.page) ? pageLabel(a.page) : '')}</div>
    <blockquote>${highlight(a.quote, a)}</blockquote>${a.comment ? `<p>${html(a.comment)}</p>` : ''}
  </article>`)
  const questions = (guide.quiz ?? []).map((q, i) => `<article data-item>
    <h3>${prose(q.question)}</h3>
    ${q.choices.map((c, j) => `<label class="choice"><input type="radio" name="quiz-${i}"> ${letter(j)}. ${prose(c)}</label>`).join('\n')}
    <details><summary>查看答案和解析</summary>
      <p><strong>参考答案 ${letter(q.answer)}</strong>　${cite(q.page)}</p><p>${prose(q.explanation)}</p>
    </details></article>`)
  questions.push(...guide.questions.map(q => `<label data-item class="check"><input type="checkbox"><span>${prose(q)}</span></label>`))
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${html(paper.title)} · 论文笔记</title><style>${css}</style></head>
<body><main>
<header>
  <div class="row"><strong>Paper Atlas　论文笔记</strong><small>${pages.length} 页原文 · ${notes.length + annotations.length} 条笔记</small></div>
  <h1>${prose(paper.title)}</h1><div class="meta">${source}</div>
  ${notice ? `<p><small>${notice}</small></p>` : ''}
</header>
<nav aria-label="本页导航">
  <a href="#guide">导读</a>${marked.length ? '<a href="#annotations">批注</a>' : ''}${notes.length ? '<a href="#notes">笔记</a>' : ''}
  ${questions.length ? '<a href="#review">自测</a>' : ''}${pages.length ? '<a href="#source">原文</a>' : ''}
  <input hidden type="search" id="search" placeholder="搜索导读、笔记和原文" aria-label="全文搜索">
  <small role="status" id="results"></small>
</nav>
<section id="guide"><h2>论文导读</h2>
  <article class="overview" data-item><p>${prose(guide.overview)}</p>
    ${guideNotices(guide).map(line => `<p><small>${html(line)}</small></p>`).join('')}
  </article>
  ${lora ? lab : ''}
  ${guide.sections.map(item => entry(item, false)).join('\n')}
</section>
${marked.length ? `<section id="annotations"><h2>划词批注</h2>${marked.join('\n')}</section>` : ''}
${notes.length ? `<section id="notes"><h2>阅读笔记</h2>${notes.map(item => entry(item, true)).join('\n')}</section>` : ''}
${questions.length ? `<section id="review"><div class="row"><h2>自测问题</h2><output></output></div>${questions.join('\n')}</section>` : ''}
${pages.length ? reader(pages) : ''}
<footer>离线阅读版 · 打印时仅保留导读、批注、笔记和自测问题。${questions.length ? '复习进度仅在当前页面保留。' : ''}</footer>
</main><script>${script}</script></body></html>`
}
