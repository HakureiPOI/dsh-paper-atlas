import { extractLayoutText, layoutPreviews, MAX_PAGES, PREVIEW_EDGE, paragraph, separateCaption } from './pdf.js'
import { detectTechnical, needsTechnicalPreview, technicalAnchor } from './technical.js'
import { inlineScripts } from './inline.js'

const clamp = n => Math.max(0, Math.min(1, n))
const byPosition = (a, b) => a.y - b.y || a.x - b.x
const caption = /^(?:fig(?:ure)?\.?|tab(?:le)?\.?|图|表)\s*(?:[A-Z]?\d+(?:[.\-]\d+)*[a-z]?|[IVX]+|[一二三四五六七八九十]+)(?:[.:：、—–\s-]|$)/iu
const captionReference = /^(?:fig(?:ure)?\.?|tab(?:le)?\.?)\s+\w+\s+(?:shows?|presents?|illustrates?|reports?|describes?|summari[sz]es?|lists?|compares?|gives?|depicts?|is|and|in|for|of)\b/i
export function isCaption(text) {
  return caption.test(text) && !captionReference.test(text) &&
    !/^[图表]\s*[一二三四五六七八九十\d.]+\s*(?:显示|列出|展示|给出|说明|描述|可见|和|中|为|所示)/u.test(text)
}
const section = /^([1-9]\d?(?:\.\d{1,2}){0,3}|[IVX]{1,5}\.|[A-Z]\.\d+)\.?\s+(?=[\p{L}“"'(])/u
const named = /^(?:abstract|introduction|background|related work|methods?|methodology|experimental setup|experiments?|evaluation|results(?: and discussion)?|discussion|calculation|conclusions?|limitations?|references|bibliography|acknowledg[e]?ments?|appendix(?: [A-Z])?|摘要|引言|绪论|概述|背景|相关工作|方法|实验|评估|结果|讨论|结论|局限性|参考文献|致谢|附录)(?:[:：.]?)$/iu
const equation = /[=≡≤≥∑∫≈∝∈→]|\(\d+\)\s*$/u
const terminal = /[。！？.!?:：；;][)”"\]]?$/u
const enumerator = /^(?:[•●▪◦◆]|[-–]\s+|\(\d+\)\s+|\[\d+\]\s+)/u
const wordsIn = s => s.match(/[\p{Script=Han}]|[\p{L}]{3,}/gu)?.length ?? 0
const mid = a => (a.y + a.bottom) / 2
function bounds(items) {
  let x = Infinity, y = Infinity, right = 0, bottom = 0
  for (const item of items) {
    x = Math.min(item.x, x)
    y = Math.min(item.y, y)
    right = Math.max(item.right, right)
    bottom = Math.max(item.bottom, bottom)
  }
  return { x, y, right, bottom }
}
function box(page, rect) {
  const x = clamp(rect.x / page.width), y = clamp(rect.y / page.height)
  return { x, y, w: clamp(rect.right / page.width) - x, h: clamp(rect.bottom / page.height) - y }
}

function lineOf(words, group) {
  const rect = bounds(words)
  return { ...rect, words, group, text: paragraph(words), h: rect.bottom - rect.y }
}

// Keep real lines until paragraph boundaries have been found. A single
// Poppler block can contain an entire column or a paragraph and side caption.
function decode(tsv) {
  const pages = []
  let page, chunk
  const finish = () => {
    if (!chunk?.length) return
    for (const words of separateCaption(chunk)) {
      const group = []
      for (const run of Map.groupBy(words, w => w.line).values()) {
        const line = lineOf(run, group)
        if (page.lines.length >= 3000) throw new Error('单页排版过于复杂。')
        if (line.text && line.h < Math.max(24, page.height * .09)) {
          group.push(line)
          page.lines.push(line)
        }
      }
    }
  }
  for (const row of tsv.split('\n')) {
    const fields = row.split('\t', 12)
    if (fields.length !== 12) continue
    if (fields[0] === '1' || fields[0] === '3') {
      finish()
      chunk = []
    }
    const [x, y, w, h] = fields.slice(6, 10).map(Number)
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue
    if (fields[0] === '1') {
      page = { number: +fields[1], width: w, height: h, lines: [] }
      pages.push(page)
    } else if (fields[0] === '5' && page && chunk) {
      const text = fields[11].replace(/[\x00-\x1f\x7f]/g, '').trim()
      if (text && x < page.width && y < page.height && x + w > 0 && y + h > 0) {
        chunk.push({ text, x, y, right: x + w, bottom: y + h, h, line: fields[4] })
      }
    }
  }
  finish()
  return pages
}

// Retain PDF text-layer words, including ones the automatic classifier
// would have dropped as margin content or labels inside artwork.
export function pageWords(tsv) {
  const [page] = decode(tsv)
  if (!page) throw new Error('未取得 PDF 文字坐标，请检查文档是否含有文字层。')
  return page.lines.flatMap((l, line) => l.words.map(w => ({ ...w, line, box: box(page, w) })))
}

function marginKey(page, l) {
  const y = mid(l) / page.height
  if (y > .136 && y < .89) return ''
  return Math.round(y * 100) + ':' + l.text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, '')
}

// Estimate the body height by the most frequent word size; superscripts,
// equation symbols and tiny footnote markers do not set the baseline.
function measure(pages) {
  const sizes = new Map(), margins = new Map()
  for (const page of pages) {
    const seen = new Set()
    for (const l of page.lines) {
      for (const word of l.words) {
        const h = Math.round(word.h * 2) / 2
        if (h) sizes.set(h, (sizes.get(h) || 0) + word.text.length)
      }
      const key = marginKey(page, l)
      if (key) seen.add(key)
    }
    for (const k of seen) margins.set(k, (margins.get(k) || 0) + 1)
  }
  const em = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10
  for (const page of pages) {
    page.em = em
    page.top = 0
    page.end = page.height
    page.lines = page.lines.filter(l => {
      const key = marginKey(page, l)
      if (!key) return true
      const y = mid(l) / page.height
      // A table starting near the top can repeat column names on many pages.
      // Only isolated rows at a margin qualify as running matter.
      if (y >= .08 && y <= .92 && (l.group.length > 1 || page.lines.some(other => other !== l &&
        (y < .5 ? other.y <= l.bottom + em : other.bottom >= l.y - em) && Math.abs(mid(l) - mid(other)) > em * .5))) return true
      const repeated = margins.get(key) >= 2 && !named.test(l.text) && !section.test(l.text)
      if (!repeated && !/^(?:[-–—]?\s*(?:page\s*)?\d+(?:\s*\/\s*\d+)?\s*[-–—]?|arxiv:\d.*)$/i.test(l.text)) return true
      if (y < .5) page.top = Math.max(page.top, l.bottom)
      else page.end = Math.min(page.end, l.y)
      return false
    }).sort(byPosition)
  }
}

// Detect two independent columns from lines of prose, not from short labels,
// which would make tables look like separate reading columns.
function columns(page) {
  const { width, lines } = page
  const body = lines.filter(l => l.right - l.x >= width * .23 && l.text.length >= 20 && wordsIn(l.text) >= 3)
  const left = body.filter(l => l.right < width * .52)
  const right = body.filter(l => l.x > width * .48)
  if (Math.min(left.length, right.length) < 3 || left.length + right.length < body.length * .56) return null
  const a = left.map(l => l.right).sort((a, b) => a - b)
  const b = right.map(l => l.x).sort((a, b) => a - b)
  return (a[Math.floor(a.length * .9)] + b[Math.floor(b.length * .1)]) / 2
}

// Poppler sometimes emits several one-word blocks on a single baseline,
// particularly on justified lines. Join only within a column. Avoid numeric
// table cells and preserve true gaps between neighboring text columns.
function joinFragments(page) {
  const { em, lines } = page
  page.split = columns(page)
  const result = []
  for (const l of lines) {
    if ((/^[®™]$/.test(l.text) && l.h > em * 1.5) ||
      (l.y > page.height * .83 && l.h < em * .82 && /^(?:[∗*†]|\d{1,2})$/.test(l.text) &&
        !lines.some(n => n !== l && n.x >= l.right && n.x - l.right < em * 2.8 &&
          Math.abs(mid(n) - mid(l)) < em * .3 && Math.abs(n.h - l.h) < em * .1))) continue
    const earlier = result.slice(-12).find(line =>
      Math.abs(mid(line) - mid(l)) <= em * .25 && side(page, l) === side(page, line) &&
      Math.max(l.x - line.right, line.x - l.right) < em * 1.28 && !caption.test(l.text) && !(caption.test(line.text) && line.text.length > 10) &&
      (/[\p{L}]{2}/u.test(l.text) || /[\p{L}]{2}/u.test(line.text)))
    if (!earlier) {
      result.push(l)
      continue
    }
    const words = [...earlier.words, ...l.words].sort((a, b) => a.x - b.x)
      .map(w => ({ ...w, line: 0 }))
    const group = earlier.group.length >= l.group.length ? earlier.group : l.group
    Object.assign(earlier, lineOf(words, group))
  }
  page.lines = result
}

// Some vector figures have a second, clipped text layer. Its tiny labels
// can land on top of completely unrelated body text in Poppler's TSV. Only
// discard a symbol sequence if its glyphs physically overprint prose or it
// straddles two adjacent baselines. Keep normal inline lists and subscripts.
function removeOverprints(page) {
  const { lines, em } = page
  if (!lines.some(l => caption.test(l.text)) || !lines.some(l => l.text.includes('…'))) return
  const words = lines.flatMap(l => l.words)
  const labels = words.filter(w => w.h < .94 * em && w.text.length <= 3)
  const body = words.filter(w => w.h >= .94 * em && /\p{L}{3}/u.test(w.text))
  const discard = new Set()
  for (const dots of labels.filter(w => w.text.includes('…')).slice(0, 64)) {
    const run = labels.filter(w => Math.abs(mid(w) - mid(dots)) < .1 * em &&
      Math.abs(w.x - dots.x) < 3.3 * em && Math.abs(w.h - dots.h) < .1 * em)
    if (run.length < 5 || run.filter(w => w.text.includes(',')).length < 2) continue
    const rect = bounds(run)
    const overlap = body.filter(w => intersects(w, rect) && w.y < rect.bottom && rect.y < w.bottom)
    if (!(overlap.some(w => Math.abs(mid(w) - mid(dots)) < .22 * em) ||
      overlap.some(w => mid(w) < rect.y) && overlap.some(w => mid(w) > rect.bottom))) continue
    for (const w of run) discard.add(w)
    for (const w of labels) {
      if (w.h < em * .64 && w.x >= rect.x && w.right <= rect.right &&
          w.y >= dots.y && w.bottom < dots.bottom + em * .36) discard.add(w)
    }
  }
  if (!discard.size) return
  page.lines = lines.filter(line => {
    const keep = line.words.filter(w => !discard.has(w))
    if (!keep.length) return false
    if (keep.length !== line.words.length) Object.assign(line, lineOf(keep, line.group))
    return true
  })
}

function classify(page) {
  removeOverprints(page)
  joinFragments(page)
  const { lines, em, number, height } = page
  const aligned = line => line.x < page.width * .26 ||
    page.split && line.x > page.split && line.x - page.split < em * 5
  const title = number === 1 && lines.filter(l => l.y < height * .31 && l.h >= em * 1.32 && l.text.length > 9 && !technicalAnchor(l) &&
    !caption.test(l.text) && !section.test(l.text) && !named.test(l.text)).sort((a, b) => b.h - a.h)[0]
  // Numeric labels are often a distinct Poppler block at the same baseline.
  for (const label of lines) {
    if (!/^(?:\d{1,2}(?:\.\d+){0,3}|[IVX]{1,5}|[A-Z](?:\.\d+)?)\.?$/.test(label.text)) continue
    const next = lines.find(l => l.x >= label.right && l.x - label.right < em * 2.8 &&
      Math.abs(mid(l) - mid(label)) < em * .34 && /^\p{L}/u.test(l.text) && !l.dropped)
    if (!next || next.text.length > 100) continue
    // Some fonts report a short cap-height even for large bold type.
    // A separate number at a column margin, set in the same type as the
    // following title, is a better cue than its height alone.
    const sameType = Math.abs(label.h - next.h) < em * .1 && label.h > em * .52
    if (next.h < em * .87 && !(sameType && aligned(label) && /^\p{Lu}/u.test(next.text))) continue
    Object.assign(next, lineOf([...label.words, ...next.words], next.group), { numbered: true })
    label.dropped = true
  }
  page.lines = lines.filter(l => !l.dropped)
  for (const l of page.lines) {
    if (technicalAnchor(l) && !caption.test(l.text)) continue
    if (title && l.h > title.h * .73 && (l.group === title.group ||
      l.h > em * 1.3 && Math.abs(l.y - title.y) < title.h * 1.75)) l.kind = 'title'
    else if (isCaption(l.text) &&
      (l.group[0] === l || !l.group.includes(l) || /^(?:fig(?:ure)?\.?|table|图|表)\s*\d+[:：]/i.test(l.text))) l.kind = 'caption'
    else {
      const prefix = section.exec(l.text)
      const small = l.text.length < 110 && !terminal.test(l.text) && !/[,，]$/.test(l.text)
      const standalone = l.group.length === 1 && l.h >= em * .93
      const compact = prefix && l.h > em * .52 && l.h < em * .87 && aligned(l) &&
        l.words.length > 1 && /^\p{Lu}/u.test(l.words[1].text) && Math.abs(l.words[1].h - l.words[0].h) < em * .1
      const large = l.words.filter(w => w.h > em * 1.13).length >= l.words.length / 2
      if (named.test(l.text) && !(l.group.length > 1 && /^[a-z].*\.$/u.test(l.text)) ||
          /^(?:第[一二三四五六七八九十\d]+[章节]|附录\s*[A-Z])/u.test(l.text) ||
          (prefix && (l.numbered || prefix[1].includes('.') || small && (standalone || compact)) && /^(?:[\p{Lu}\p{Script=Han}]|[a-z]{3})/u.test(l.text.slice(prefix[0].length))) ||
          (small && standalone && (large || /^[A-Z][A-Z ]{5,}$/.test(l.text)) && /^[\p{Lu}\p{Script=Han}]/u.test(l.text) && wordsIn(l.text) && !equation.test(l.text))) {
        l.kind = 'heading'
        l.level = prefix ? Math.min(3, prefix[1].replace(/\.$/, '').split('.').length) : 1
      }
    }
  }
  if (title) {
    const first = page.lines.find(l => l.kind === 'heading' && l.y > title.y && (named.test(l.text) || section.test(l.text)))
    if (first && first.y < height * .58) {
      for (const l of page.lines) if (l.y < first.y - em * .5 && !['title', 'caption'].includes(l.kind)) l.kind = 'meta'
    }
  }
  for (const l of page.lines) {
    if (l.kind === 'caption') {
      for (const line of l.group.slice(l.group.indexOf(l) + 1)) {
        if (line.kind || line.y - l.bottom > em * 1.2) break
        l.words.push(...line.words)
        Object.assign(l, bounds([l, line]))
        l.text = paragraph(l.words)
        line.dropped = true
      }
    }
  }
  page.lines = page.lines.filter(l => !l.dropped)
  page.split = columns(page)
}

// P5 previews carry raw gray bytes. Only measure ink in possible figure bands;
// the actual illustrations are always taken from the high resolution page.
function previews(data) {
  const images = []
  for (let i = 0; i < data.length;) {
    const header = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(data.toString('ascii', i, i + 64))
    if (!header) break
    const width = +header[1], height = +header[2]
    i += header[0].length
    if (!width || !height || Math.max(width, height) > PREVIEW_EDGE + 1 || i + width * height > data.length) break
    images.push({ width, height, pixels: data.subarray(i, i + width * height) })
    i += width * height
  }
  return images
}

function ink(page, band, image) {
  if (!image) return null
  const sx = image.width / page.width, sy = image.height / page.height
  let x0 = image.width, x1 = 0, y0 = image.height, y1 = 0, count = 0
  const scan = []
  for (let y = Math.ceil(band.y * sy); y < Math.floor(band.bottom * sy); y++) {
    let left = image.width, right = 0
    for (let x = Math.ceil(band.x * sx); x < Math.floor(band.right * sx); x++) {
      if (image.pixels[y * image.width + x] > 231) continue
      count++
      left = Math.min(x, left)
      right = Math.max(x + 1, right)
    }
    if (right) scan.push({ left, right, y })
  }
  // Discard distant ruling lines left by the page header or a link border.
  const split = Math.min(3, scan.length - 1)
  for (let i = 1; i <= split; i++) {
    if (scan[i].y - scan[i - 1].y > Math.max(10, page.em * sy * 2.5)) {
      scan.splice(0, i)
      break
    }
  }
  for (const { left, right, y } of scan) {
    x0 = Math.min(left, x0)
    x1 = Math.max(right, x1)
    y0 = Math.min(y, y0)
    y1 = Math.max(y + 1, y1)
  }
  if (count < 22 || y1 - y0 < 3) return null
  return {
    x: Math.max(band.x, (x0 - 2) / sx), right: Math.min(band.right, (x1 + 2) / sx),
    y: Math.max(band.y, (y0 - 2) / sy), bottom: Math.min(band.bottom, (y1 + 2) / sy),
  }
}

const side = (page, l) => !page.split ? 0 : l.right <= page.split ? -1 : l.x >= page.split ? 1 : 0
function lane(page, column) {
  return { x: column === 1 ? page.split : 0, right: column === -1 ? page.split : page.width }
}
const intersects = (a, b) => a.x < b.right && b.x < a.right
const contained = (a, b) => mid(a) > b.y && mid(a) < b.bottom && intersects(a, b)

function prose(line) {
  return (line.text.length >= 32 && wordsIn(line.text) >= 4 && (line.text.match(/[a-z]{3,}/g)?.length || 0) >= 2 || /[\p{Script=Han}]{10}/u.test(line.text)) &&
    (line.text.match(/\d/g)?.length || 0) < .22 * line.text.length
}
function addFigure(page, band, crop, label) {
  if (!crop) return
  for (const l of page.lines) {
    if (!l.anchor && l.kind !== 'figure' && contained(l, band) && contained(l, crop)) l.dropped = true
  }
  const place = label && (band.y >= label.bottom ? label.bottom : label.y - 1)
  page.lines.push({ ...crop, kind: 'figure', text: '', place })
}

// Treat prose-aligned and numbered headings as hard stops. Large lettering
// amongst a plot's labels (e.g. a centered panel name) belongs to the plot.
function sectionBoundary(page, line) {
  if (line.kind !== 'heading') return false
  const { em, width, lines } = page
  const column = side(page, line)
  if (lines.some(l => l !== line && Math.abs(mid(l) - mid(line)) < em * .5 && side(page, l) === column)) return false
  if (line.numbered || section.test(line.text) ||
      line.x < width * .26 || column === 1 && line.x < page.split + em * 5) return true
  if (named.test(line.text) && !lines.some(l => l !== line && Math.abs(mid(l) - mid(line)) < em * 1.35 &&
    !l.kind && !prose(l) && side(page, l) === column)) return true
  return lines.some(l => l.y >= line.bottom && l.y - line.bottom < 2.6 * em &&
    side(page, l) === column && prose(l) && !l.kind)
}

// Captions may sit above or below a table. In either direction stop at the
// first actual prose block, and never consume text in the neighboring column.
function illustrations(page, image) {
  const { lines, em, width } = page
  for (const l of lines) {
    // A multi-line label inside an illustration may read like prose.
    // Require at least one line wide enough to be a column of body text.
    l.group.hasProse ??= l.group.some(line => line.right - line.x > em * 15 && prose(line))
    l.prose = (l.group.length > 1 || terminal.test(l.text) || l.text.length > 60) && l.group.hasProse &&
      (l.text.length > 42 || !equation.test(l.text) && (wordsIn(l.text) > 1 || terminal.test(l.text)))
    l.anchor = l.prose || ['title', 'meta', 'caption'].includes(l.kind) ||
      sectionBoundary(page, l) || technicalAnchor(l)
  }
  for (const label of lines.filter(l => l.kind === 'caption')) {
    const area = lane(page, side(page, label))
    const table = /^(tab|表)/i.test(label.text)
    if (!page.split) {
      // A small cut-in figure can occupy just a third of a single column.
      const adjacent = lines.find(l => l.prose && mid(l) >= label.y - em && mid(l) <= label.bottom + em && !intersects(label, l))
      if (adjacent && label.x > width / 2) area.x = (adjacent.right + label.x) / 2
      if (adjacent && label.right < width / 2) area.right = (adjacent.x + label.right) / 2
    }
    const visible = lines.filter(l => !l.dropped && intersects(area, l))
    const fence = visible.filter(l => l !== label && (l.anchor || l.kind === 'figure'))
    const above = Math.max(page.top, ...fence.filter(l => l.bottom <= label.y).map(l => l.bottom))
    const below = Math.min(page.end, ...fence.filter(l => l.y >= label.bottom).map(l => l.y))
    // Allow for ascenders/descenders that extend outside Poppler's word box.
    const padding = line => line?.h < em * .8 && line?.kind ? em * .4 : em * .12
    const bands = [{ ...area, y: above + padding(fence.find(l => l.bottom === above)), bottom: label.y - padding(label) },
      { ...area, y: label.bottom + padding(label), bottom: below - padding(fence.find(l => l.y === below)) }]
    const options = bands.map((band, i) => {
      if (band.bottom - band.y < 2 * em) return null
      const content = visible.filter(l => contained(l, band))
      if (content.some(l => l.anchor || l.kind === 'figure')) return null
      const crop = ink(page, band, image) ?? (content.length > 1 && !image ? band : null)
      if (!crop || crop.bottom - crop.y < 1.6 * em) return null
      if (content.length && crop.bottom - crop.y < em * 2.5 &&
          bounds(content).bottom - bounds(content).y < em * 1.6) return null
      const distance = i ? crop.y - label.bottom : label.y - crop.bottom
      if (distance > 5 * em) return null
      const otherCaption = i && visible.some(l => l.kind === 'caption' && l.y === below)
      const score = Math.min(5, content.length) + Number(i === +table) * .3 - distance / em - (otherCaption ? 3 : 0)
      return { crop, band, score }
    }).filter(Boolean).sort((a, b) => b.score - a.score)
    if (options.length) addFigure(page, options[0].band, options[0].crop, label)
  }
  page.lines = lines.filter(l => !l.dropped).sort(byPosition)
}

// Recover unlabelled artwork only in genuine gaps between text runs.
function gaps(page, image) {
  const { lines, em } = page
  for (const column of page.split ? [-1, 1] : [0]) {
    const area = lane(page, column)
    const anchors = lines.filter(l => intersects(area, l))
    let bottom = anchors[0]?.bottom || 0
    for (let i = 1; i < anchors.length; i++) {
      const band = { ...area, y: bottom, bottom: anchors[i].y }
      bottom = Math.max(bottom, anchors[i].bottom)
      if (band.bottom - band.y < em * 4) continue
      const crop = ink(page, band, image)
      if (crop && crop.bottom - crop.y > em * 2) addFigure(page, band, crop)
    }
  }
  page.lines = lines.filter(l => !l.dropped).sort(byPosition)
}

// Each full-width figure or title separates two column runs. Within a run
// finish the left column before visiting any text in the right one.
function order(page) {
  if (!page.split) {
    // A caption and diagram beside prose must not split the paragraph in two.
    const place = l => l.kind ? l.place ?? l.y : l.group[0].y
    return page.lines.sort((a, b) => place(a) - place(b) || byPosition(a, b))
  }
  const result = [], left = [], right = []
  const flush = () => {
    result.push(...left, ...right)
    left.length = right.length = 0
  }
  for (const line of page.lines) {
    const column = side(page, line)
    if (!column || line.kind === 'title' || line.kind === 'meta') {
      flush()
      result.push(line)
    } else (column === -1 ? left : right).push(line)
  }
  flush()
  return result
}

// Numbered inline subheads share the first line of paragraph text. Split
// their hit targets at the word boundary, not across the complete line.
function inlineHeading(line) {
  if (line.kind !== 'heading' || !section.test(line.text)) return [line]
  const at = line.words.findIndex((w, i) => i > 0 && /[.。]$/.test(w.text) &&
    !/^(?:vs|et|al|e\.g|i\.e|Fig|No)\.$/i.test(w.text))
  if (at < 1 || at === line.words.length - 1) return [line]
  return [
    { ...lineOf(line.words.slice(0, at + 1), line.group), kind: 'heading', level: line.level },
    lineOf(line.words.slice(at + 1), line.group),
  ]
}

function rows(page) {
  const result = []
  let group = []
  const flush = () => {
    if (!group.length) return
    const { kind = 'body', level } = group[0]
    const boxes = group.map(l => box(page, l))
    if (['figure', 'equation', 'algorithm', 'formal', 'code'].includes(kind)) {
      result.push({ text: group[0].text, kind, boxes, crop: boxes[0] })
    }
    else {
      const text = group.length === 1 ? group[0].text :
        paragraph(group.flatMap((l, line) => l.words.map(w => ({ ...w, line }))))
      result.push({ kind, text, boxes, ...(kind === 'heading' && { level }) })
    }
    group = []
  }
  for (const l of order(page).flatMap(inlineHeading)) {
    const prev = group.at(-1)
    if (prev) {
      const indent = l.x - prev.x
      const isNew = l.kind !== prev.kind || (l.kind ?
        l.kind !== 'title' && l.kind !== 'meta' :
        l.y < prev.y - page.em * .5 || side(page, l) !== side(page, prev) ||
          enumerator.test(l.text) && !/^\(\d{4}\)/.test(l.text) ||
          l.y - prev.bottom > page.em * .72 ||
          indent >= page.em * .6 && !enumerator.test(prev.text) ||
          terminal.test(prev.text) && (l.right > prev.right + 2.3 * page.em || l.group !== prev.group))
      if (isNew) flush()
    }
    group.push(l)
  }
  flush()
  return result
}

function needsPreview(page) {
  if (needsTechnicalPreview(page)) return true
  let bottom = Infinity
  for (const line of page.lines) {
    if (line.kind === 'caption' || line.y - bottom > page.em * 4 ||
      !prose(line) && equation.test(line.text)) return true
    bottom = line.bottom
  }
  return false
}

export async function pdfLayout(bytes, pageCount, signal) {
  signal?.throwIfAborted()
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > MAX_PAGES) throw new Error('无效的页数。')
  const pages = []
  let tsvLength = 0
  for (let first = 1; first <= pageCount; first += 24) {
    const tsv = await extractLayoutText(bytes, first, Math.min(pageCount, first + 23), signal)
    tsvLength += tsv.length
    if (tsvLength > 48 * 1024 * 1024) throw new Error('排版数据过多，请拆分文档。')
    pages.push(...decode(tsv))
  }
  if (pages.length !== pageCount) throw new Error('无法识别 PDF 中的页面。')
  measure(pages)
  for (const page of pages) {
    signal?.throwIfAborted()
    classify(page)
  }
  const result = []
  for (let i = 0; i < pages.length;) {
    const first = i
    let thumbnails = []
    if (needsPreview(pages[i])) {
      while (i + 1 < pages.length && i - first < 23 && needsPreview(pages[i + 1])) i++
      try { thumbnails = previews(await layoutPreviews(bytes, first + 1, i + 1, signal)) }
      catch { signal?.throwIfAborted() }
    }
    for (const page of pages.slice(first, i + 1)) {
      const preview = thumbnails[page.number - first - 1]
      illustrations(page, preview)
      detectTechnical(page, preview, { ink, side, lane, box, bounds, mid, prose, intersects })
      inlineScripts(page)
      if (preview) gaps(page, preview)
      result.push({ number: page.number, aspect: page.width / page.height, rows: rows(page) })
    }
    i++
  }
  return result
}
