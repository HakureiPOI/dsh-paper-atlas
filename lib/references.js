// All offsets refer to the exact UTF-16 string displayed by the reader.
// Positions in the two languages may be completely different.
const names = {
  figure: 'Figure', table: 'Table', equation: 'Eq.', section: 'Section', algorithm: 'Algorithm', code: 'Listing',
}
const generic = {
  figure: '插图', table: '表格', equation: '公式', algorithm: '伪代码', formal: '形式化语言', code: '代码',
}
const prefixes = {
  figure: /fig(?:ure)?s?\.?|图/i,
  table: /tab(?:le)?s?\.?|表/i,
  algorithm: /alg(?:orithm)?s?\.?|procedure|算法|伪代码/i,
  equation: /eq(?:uation)?s?\.?|公式|式/i,
  code: /listings?|代码清单/i,
  section: /sec(?:tion)?s?\.?|chapters?|appendix|appendices|§+|章节|附录/i,
}
const prefix = Object.values(prefixes).map(r => r.source).join('|')
const ordinal = /(?:[A-Z]?\d{1,5}(?:[.-]\d{1,4}){0,3}[a-z]?|[A-Z](?:\.\d{1,3}){1,3}|[IVXLCDM]{1,8}|[一二三四五六七八九十]{1,3}|[A-Z])(?![a-z\d]|\.\d)/i.source
const reference = new RegExp('(?<![a-z])(' + prefix + ')\\s*(?:[（(](' + ordinal + ')[)）]|(' + ordinal + '))', 'giu')
const following = /\s*(?:[,，、]\s*(?:and\s+)?|and\s+|和|及|与|(to\s+|至|[–—-]))\s*(?:[（(](\d{1,5})[)）]|(\d{1,5}(?:\.\d{1,3}){0,3}))(?![a-z\d]|\.\d)/iy
const heading = new RegExp('^(?:§|Section|Appendix|附录)?\\s*(' + ordinal + ')(?:[.、:：\\s]|$)', 'iu')
const chineseSection = /第\s*(\d+(?:\.\d+){0,3}|[一二三四五六七八九十]{1,3})\s*[章节]/gu
const bibliography = /^(?:(?:\d{1,2}|[IVX]+)\.?\s*)?(?:references|bibliography|参考文献|引用文献)[.:：]?$/iu
const citation = /[［[]\s*(\d{1,5}(?:\s*[,，、;；–—−-]\s*\d{1,5}){0,31})\s*[］\]]/gu
const entry = /^(?:[［[](\d{1,5})[］\]]|(\d{1,5})[.、)]\s+)(?=\s*\S)/u
const literals = /(?:\$\$[\s\S]{1,4096}?\$\$|\$(?!\s)[^$\n]{1,4096}\$|\\\([\s\S]{1,4096}?\\\)|\\\[[\s\S]{1,4096}?\\\]|\x60[^\n\x60]+\x60|https?:\/\/\S+)/gu

function number(s) {
  if (!s) return ''
  const digits = '零一二三四五六七八九'
  if (digits.includes(s)) return String(digits.indexOf(s))
  const match = /^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/u.exec(s)
  if (match) return String(10 * (digits.indexOf(match[1]) || 1) + digits.indexOf(match[2]))
  return s.toUpperCase()
}

function kindOf(name) {
  return Object.keys(prefixes).find(k => prefixes[k].test(name))
}

function definition(text) {
  const match = reference.exec(text)
  reference.lastIndex = 0
  return match?.index === 0 ? { kind: kindOf(match[1]), num: number(match[2] || match[3]) } : null
}

// Caption and graphic form one target. First maximize the number of disjoint
// pairs along a page's reading order, then prefer the closer caption. Greedy
// pairing can shift every caption on pages containing back-to-back figures.
function captions(rows) {
  const matches = new Map()
  const scores = [0], pairs = []
  for (const [i, row] of rows.entries()) {
    if (row.kind === 'caption') {
      const def = definition(row.text)
      if (def && ['figure', 'table'].includes(def.kind)) matches.set(i, { ...def, caption: i })
    }
    scores[i + 1] = scores[i]
    const caption = row.kind === 'caption' ? i : i - 1
    const figure = caption === i ? i - 1 : i
    if (!matches.has(caption) || rows[figure]?.kind !== 'figure') continue
    const box = rows[caption].boxes?.[0], crop = rows[figure].crop
    let gap = 0
    if (box && crop) {
      if (box.x > crop.x + crop.w || crop.x > box.x + box.w) continue
      gap = Math.max(0, box.y - crop.y - crop.h, crop.y - box.y - box.h)
      if (gap > .1) continue
    }
    const conventional = (figure < caption) === (matches.get(caption).kind === 'figure')
    const score = scores[i - 1] + rows.length - gap + (conventional ? .002 : 0)
    if (score <= scores[i]) continue
    scores[i + 1] = score
    pairs[i] = { caption, figure }
  }
  for (let i = rows.length - 1; i > 0; i--) {
    if (!pairs[i]) continue
    const { caption, figure } = pairs[i--]
    matches.set(figure, matches.get(caption))
    matches.delete(caption)
  }
  return matches
}

function tag(text) {
  // An equation number can be beside a numerator with several lines below.
  const tags = [...text.matchAll(/(?:^|\s)[(（]([A-Z]?\d{1,3}(?:\.\d+)*[a-z]?)[)）]\s*$/gmi)]
  return tags.length === 1 ? number(tags[0][1]) : number(/\\tag\{([A-Z]?\d{1,3}(?:\.\d+)*[a-z]?)\}/i.exec(text)?.[1])
}

export function catalogue(pages) {
  const targets = {}, keys = new Map(), skip = new Set()
  let inRefs = false
  for (const { number: page, rows } of pages) {
    const figures = captions(rows)
    for (const [i, row] of rows.entries()) {
      const id = page + '-' + i, text = row.text.trim()
      let kind = row.kind, num, label, caption
      const ref = entry.exec(text)
      if (kind === 'heading' && !(inRefs && ref)) inRefs = bibliography.test(text)
      if (inRefs) skip.add(id)
      if (inRefs && ref) {
        kind = 'citation'
        num = ref[1] || ref[2]
        label = '[' + num + ']'
      } else if (kind === 'heading') {
        kind = 'section'
        num = number(/^第\s*(\d+(?:\.\d+)*|[一二三四五六七八九十]{1,3})\s*[章节]/u.exec(text)?.[1] ||
          heading.exec(text)?.[1])
        if (!num) label = text
      } else if (figures.has(i)) {
        const info = figures.get(i)
        kind = info.kind
        num = info.num
        if (info.caption !== i) caption = page + '-' + info.caption
      } else if (kind === 'algorithm' || kind === 'code') {
        const def = definition(text)
        if (def && ['algorithm', 'code'].includes(def.kind)) ({ kind, num } = def)
      } else if (kind === 'equation' || kind === 'formal') {
        num = tag(text)
        if (num) label = 'Eq. (' + num + ')'
      } else if (kind !== 'figure') continue
      label ||= num ? names[kind] + ' ' + num : generic[kind]
      targets[id] = { kind, label, ...(caption && { caption }) }
      if (num) {
        const key = (kind === 'formal' ? 'equation' : kind) + '/' + num
        if (!keys.has(key)) keys.set(key, [])
        keys.get(key).push(id)
      }
    }
  }
  return { targets, keys, skip }
}

// Keep a citation list as one action. Never silently omit a missing or
// ambiguous entry, and never expand a malformed, unbounded range.
function list(values) {
  const nums = []
  for (const part of values.split(/[,，、;；]/u)) {
    const [low, high = low, extra] = part.split(/[–—−-]/u).map(s => Number(s.trim()))
    if (extra !== undefined || high < low || high - low + nums.length >= 32) return []
    for (let n = low; n <= high; n++) nums.push(String(n))
  }
  return nums
}

// "Tables 2–4" or "Figures 1 and 2". Repeated prefixes ("图 1 和图 2")
// create separate links. Preserve a literal compound label such as Fig. 2-1.
function sequence(match, text, index, kind) {
  const first = number(match[2] || match[3])
  const nums = /^\d+-\d+$/.test(first) && !index.keys.has(kind + '/' + first) ? list(first) : [first]
  if (!/(?:s\.?|[图表式法])$/i.test(match[1])) return nums
  following.lastIndex = match.index + match[0].length
  while (nums.length && nums.length <= 32) {
    const next = following.exec(text)
    if (!next) break
    const num = next[2] || next[3]
    if (next[1]) {
      if (!/^\d+$/.test(nums.at(-1)) || !/^\d+$/.test(num)) return []
      const range = list(nums.pop() + '-' + num)
      if (!range.length) return []
      nums.push(...range)
    } else nums.push(num)
    match[0] += next[0]
  }
  return nums.length <= 32 ? nums : []
}

function resolve(index, kind, num, match, native, original) {
  const key = kind + '/' + num
  const ids = index.keys.get(key)
  if (!ids) return
  // The same number may serve both a subsection and a figure. Native links
  // from this occurrence have priority; a whole-page match alone never
  // turns arbitrary text into a link.
  if (native.length) {
    const pages = new Set()
    const start = match.index, end = start + match[0].length
    for (const hint of native) {
      if (original && Number.isInteger(hint.start) && Number.isInteger(hint.end)) {
        if (hint.start >= end || hint.end <= start) continue
      } else if (!original || hint.label !== num) {
        const def = definition(hint.label)
        if (def?.kind !== kind || def.num !== num) continue
      }
      pages.add(hint.page)
    }
    if (pages.size) {
      const exact = ids.filter(target => pages.has(Number(target.split('-')[0])))
      if (exact.length === 1) return exact[0]
      if (original) return
    }
  }
  if (ids.length === 1) return ids[0]
}

function scan(index, id, text, native, original) {
  const links = []
  const protectedSpans = Array.from(text.matchAll(literals), m => [m.index, m.index + m[0].length])
  function add(match, kind, nums) {
    const start = match.index, end = start + match[0].length
    if (!nums.length || protectedSpans.some(([a, b]) => a < end && b > start)) return
    const ids = new Set()
    for (const num of nums) {
      const to = resolve(index, kind, num, match, native, original)
      if (!to || to === id || index.targets[to].caption === id) return
      ids.add(to)
    }
    links.push({ start, end, targets: [...ids] })
  }
  for (const match of text.matchAll(reference)) {
    const kind = kindOf(match[1])
    add(match, kind, sequence(match, text, index, kind))
    if (links.length >= 256) break
  }
  for (const match of text.matchAll(chineseSection)) {
    add(match, 'section', [number(match[1])])
    if (links.length >= 256) break
  }
  for (const match of text.matchAll(citation)) {
    add(match, 'citation', list(match[1]))
    if (links.length >= 256) break
  }
  return links.sort((a, b) => a.start - b.start).filter((link, i, all) => !i || all[i - 1].end <= link.start)
}

export function references(doc) {
  const pages = doc?.layout?.pages || []
  const index = catalogue(pages)
  const native = new Map(), links = {}
  for (const hint of doc?.layout?.pdfLinks || []) {
    if (!native.has(hint.from)) native.set(hint.from, [])
    native.get(hint.from).push(hint)
  }
  for (const page of pages) {
    for (const [i, row] of page.rows.entries()) {
      const id = page.number + '-' + i
      if (index.skip.has(id) || !['body', 'caption', 'heading', 'title'].includes(row.kind)) continue
      const pair = doc.translations?.[page.number]?.[i]
      const source = row.source || pair?.source || (/\p{Script=Han}/u.test(row.text) ? 'zh' : 'en')
      for (const lang of ['zh', 'en']) {
        const original = lang === source
        const value = original ? row.text : pair?.[lang]
        if (!value) continue
        const found = scan(index, id, value, native.get(id) || [], original)
        if (found.length) (links[id] ??= {})[lang] = found
      }
    }
  }
  return { targets: index.targets, links }
}
