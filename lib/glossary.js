import { randomUUID } from 'node:crypto'

const letters = /[a-z]/i
const han = /\p{Script=Han}/u
const key = text => text.normalize('NFKC').toLowerCase()
const clean = (s, max) => typeof s === 'string' && s.length <= max && s.isWellFormed() &&
  !/[\p{Cc}\p{Cf}⟦⟧]/u.test(s) ? s.trim().replace(/\s+/gu, ' ') : ''

export function editTerm(doc, { action, id, revision, en, zh }) {
  const saved = doc.terms || []
  const previous = saved.find(t => t.id === id)
  if (id !== undefined && (!previous || revision !== previous.revision)) throw new Error('术语已变化，请重新打开。')
  if (action === 'remove-term') {
    if (!id) throw new Error('请选择术语。')
    doc.terms = saved.filter(t => t.id !== id)
    return
  }
  en = clean(en, 80)
  zh = clean(zh, 48)
  if (!letters.test(en) || han.test(en) || !zh || !(han.test(zh) || letters.test(zh))) {
    throw new Error('请填写英文术语和对应译法。')
  }
  if (saved.some(t => t.id !== id && (key(t.en) === key(en) || key(t.zh) === key(zh)))) {
    throw new Error('已有相同的英文或中文术语，请编辑原词条。')
  }
  if (!id && saved.length >= 80) throw new Error('每篇论文最多指定 80 个术语。')
  const term = { en, zh, id: id || randomUUID(), revision: (previous?.revision || 0) + 1 }
  doc.terms = id ? saved.map(t => t.id === id ? term : t) : [...saved, term]
}

// Keep boundaries for Latin words next to Chinese text. Match abbreviations
// exactly (e.g. US vs us), and ordinary words regardless of sentence case.
function pattern(term) {
  const word = '[\\p{Script=Latin}\\p{N}_]'
  const start = /^[a-z0-9_]/i.test(term) ? '(?<!' + word + ')' : ''
  const end = /[a-z0-9_]$/i.test(term) ? '(?!' + word + ')' : ''
  const literal = RegExp.escape(term)
  const exact = /^[A-Z0-9-]{2,}$/.test(term)
  return start + (exact ? literal : '(?i:' + literal + ')') + end
}

export function termMatcher(saved = []) {
  if (!saved.length) return () => []
  const languages = {}
  for (const lang of ['en', 'zh']) {
    const sorted = [...saved].sort((a, b) => b[lang].length - a[lang].length)
    const terms = new Map(sorted.map(t => [key(t[lang]), t]))
    const regex = new RegExp('⟦PA\\d+⟧|' + sorted.map(t => pattern(t[lang])).join('|'), 'gu')
    languages[lang] = { terms, regex }
  }
  return (masked, lang) => {
    const { terms, regex } = languages[lang]
    const hits = []
    for (const { 0: text, index } of masked.matchAll(regex)) {
      if (text.startsWith('⟦')) continue
      const term = terms.get(key(text))
      if (term) hits.push({ index, text, term })
    }
    return hits
  }
}

// Find which approved translations are absent, without counting inline code.
export function missingTerms(hits, translatedHits) {
  const counts = new Map()
  for (const { term } of hits) counts.set(term, (counts.get(term) || 0) + 1)
  for (const { term } of translatedHits) if (counts.has(term)) counts.set(term, counts.get(term) - 1)
  return [...counts.keys()].filter(term => counts.get(term) > 0)
}

// Apply approved wording to the exact matched spans only. Keep the source
// spellings separate so that history, anchors and the PDF remain unchanged.
export function lockTerms(row) {
  row.originals = [...row.spans]
  row.labels = new Map()
  let start = 0, result = ''
  for (const { index, text, term } of row.hits) {
    const label = '⟦PA' + row.spans.length + '⟧'
    row.labels.set(label, text)
    result += row.masked.slice(start, index) + label
    row.originals.push(text)
    row.spans.push(term[row.target])
    start = index + text.length
  }
  row.masked = result + row.masked.slice(start)
}

// Collect repeated technical phrases without crossing a clause, formula or
// function word. Keep the vocabulary bounded even in long bibliographies.
const common = new Set(('about above after also analysis are based been both can data does each figure first for from ' +
  'has have here into its may more most not only other our paper results section show such table than that the their ' +
  'then there these they this those using use used was were which will with would').split(' '))

function phrases(text, note) {
  let previous
  for (const word of text.matchAll(/\b[A-Za-z][a-zA-Z-]{2,35}\b/gu)) {
    const token = word[0]
    if (common.has(key(token))) { previous = null; continue }
    if (previous && word.index === previous.index + previous[0].length + 1 && text[word.index - 1] === ' ' &&
        previous[0].length + token.length >= 10) {
      const item = note(previous[0] + ' ' + token)
      if (item) item.count++
    }
    previous = word
  }
}

// Candidate discovery is local. A model pair still has to occur in the same
// validated bilingual paragraph, including after reopening a saved paper.
export function termReport(entries, saved = [], learned = []) {
  const approved = new Map(saved.map(t => [t.id, { ...t, count: 0, missing: 0 }]))
  const known = new Set(saved.map(t => key(t.en)))
  const candidates = new Map()
  const examples = new Map()
  let conflicts = 0
  for (const row of entries) {
    if (row.missing.length) conflicts++
    for (const t of row.missing) approved.get(t.id).missing++
    for (const { term } of row.hits) {
      const item = approved.get(term.id)
      item.count++
      item.page ??= row.number
      item.quote ??= term[row.source]
    }
    const text = row.masked.replace(/⟦PA\d+⟧/gu, ' ')
    function note(en, zh, expansion) {
      const k = key(en)
      if (known.has(k) || k.length > 80) return
      if (!candidates.has(k)) {
        if (candidates.size >= 2000) return
        candidates.set(k, { en, page: row.number, count: 0 })
        examples.set(k, row.text.slice(0, 150).toWellFormed())
      }
      const item = candidates.get(k)
      if (zh) item.zh = zh
      if (expansion) item.expansion = expansion
      return item
    }
    for (const [, phrase, abbr] of text.matchAll(/\b([A-Z][\w-]+(?: (?:[A-Z][\w-]+|of|for|and)){1,5})\s*[(（]([A-Za-z][A-Za-z0-9-]{1,18})[)）]/gu)) {
      note(abbr, '', phrase)
    }
    for (const [, zh, en] of text.matchAll(/([\p{Script=Han}]{2,14})[（(]([A-Za-z][a-zA-Z0-9 -]{1,50})[）)]/gu)) note(en, zh)
    for (const [, en, zh] of text.matchAll(/\b([A-Z][\w-]{1,30})\s*[（(]([\p{Script=Han}]{2,14})[）)]/gu)) note(en, zh)
    for (const [word] of text.matchAll(/\b[A-Za-z][A-Za-z0-9-]{1,39}\b/gu)) {
      if (!(/[A-Z].*[A-Z]/.test(word) || /[a-z][A-Z]|[a-z]-[a-z]/.test(word))) continue
      const item = note(word)
      if (item) item.count++
    }
    phrases(text, note)
    if (row.hit) for (const term of learned) {
      const { en, zh } = term
      if (row.masked.includes(term[row.source]) && row.translated.includes(term[row.target])) {
        const item = note(en, zh)
        if (item) { item.learned = true; item.count ||= 1 }
      }
    }
  }
  const weight = item => (item.zh ? 1000 : 0) + (item.expansion ? 500 : 0) + item.count
  const suggestions = [...candidates.values()].filter(t => t.zh || t.expansion || t.count >= (t.en.includes(' ') ? 3 : 2))
    .sort((a, b) => weight(b) - weight(a)).slice(0, 40)
    .map(t => ({ ...t, example: examples.get(key(t.en)) }))
  return { approved: [...approved.values()], suggestions, conflicts }
}
