import { css, lab, script } from './offline.js'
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
