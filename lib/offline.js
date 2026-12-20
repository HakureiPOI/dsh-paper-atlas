// Self-contained styles, interactive lab and script embedded in exported HTML.
export const css = `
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

export const lab = `<article data-item id="lab">
  <h3>LoRA · 低秩更新算例</h3>
  <small>以单个 4096 × 4096 权重矩阵为例，不计偏置。</small>
  <label class="row"><strong id="rank-label">秩 r = 8</strong>
    <input type="range" min="0" max="6" step="1" value="2" id="rank" aria-valuetext="秩 8">
  </label>
  <p id="formula">(4096 × 8) × (8 × 4096)</p>
  <p class="experiment" aria-live="polite"><strong id="result">65,536 个可训练参数，占原矩阵的 1/256</strong></p>
</article>`

// Static script only. No paper content is interpolated into executable code.
export const script = `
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
