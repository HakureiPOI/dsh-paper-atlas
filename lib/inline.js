import { paragraph } from './pdf.js'

// Poppler can emit mathematical italic letters at half the body height.
// Compare their centres to nearby prose, not to the height of the glyph.
const centre = w => (w.y + w.bottom) / 2
const variable = /^([\[({⟨]?)([A-Za-zα-ωΑ-Ω\u{1d400}-\u{1d7ff}])$/u
const styled = /[α-ωΑ-Ω\u{1d400}-\u{1d7ff}]/u
// TeX defaults to italic variables. Other styles, e.g. double-struck
// letters and bold vectors, may denote different objects and must survive.
const symbol = s => /^[\u{1d434}-\u{1d467}]$/u.test(s) ? s.normalize('NFKC') : s

function script(word, em) {
  if (word.h > em * .81 || word.h < em * .24 || word.text.length > 6) return
  if (word.text === '′') return '\\prime'
  if (word.text === '∗') return '\\ast'
  const value = word.text.normalize('NFKC')
  if (/^(?:[a-zA-Zα-ωΑ-Ω]|\d{1,3})$/u.test(value)) return symbol(word.text)
  if (/^[a-zA-Z]{2,6}$/.test(value)) return `\\mathrm{${value}}`
}

export function inlineScripts(page) {
  const { em } = page
  const bases = new Map(), pending = []
  for (const line of page.lines) {
    if (line.kind || !line.words?.length) continue
    const words = line.words
    if (words.length === 1) {
      const value = script(words[0], em)
      if (value) pending.push({ line, word: words[0], value, detached: true })
      continue
    }
    const prose = words.filter(w => w.h >= .84 * em && w.h <= 1.16 * em && /\p{L}{2}/u.test(w.text))
    if (!prose.length) continue
    const baseline = centre(prose[Math.floor(prose.length / 2)])
    for (const word of words) {
      const delta = Math.abs(centre(word) - baseline) / em
      if (delta < .14) {
        const match = variable.exec(word.text)
        if (!match) continue
        const [, prefix, raw] = match
        if (!/^[A-Za-zα-ωΑ-Ω]$/u.test(raw.normalize('NFKC')) || !styled.test(raw) && word.h < .8 * em) continue
        const key = Math.floor(word.right / em)
        if (!bases.has(key)) bases.set(key, [])
        bases.get(key).push({ word, line, prefix, name: symbol(raw), baseline, math: styled.test(raw) })
      } else {
        const value = script(word, em)
        if (value) pending.push({ line, word, value })
      }
    }
  }
  const changed = new Set(), removed = new Set(), touched = new Set()
  for (const part of pending) {
    const { word } = part
    const key = Math.floor(word.x / em)
    let owner, slot
    for (let k = key - 1; k <= key + 1; k++) {
      for (const base of bases.get(k) ?? []) {
        if (!part.detached && base.line !== part.line) continue
        const dx = (word.x - base.word.right) / em
        const dy = (centre(word) - base.baseline) / em
        if (dx < -.11 || dx > .16 || Math.abs(dy) < .17 || Math.abs(dy) > .65) continue
        // Avoid footnote numbers, initials, and the word "a" followed by
        // a small font. Marks on plain Latin bases need stronger evidence.
        if (!base.math && (/[aAI]/.test(base.name) ||
          dy < 0 && !/[xyzntijk]/.test(base.name) || word.h > base.word.h * .82)) continue
        if (owner) { owner = null; break }
        owner = base
        slot = dy < 0 ? 'upper' : 'lower'
      }
      if (owner === null) break
    }
    if (!owner) continue
    if (owner[slot]) { owner.ambiguous = true; continue }
    owner[slot] = part
    changed.add(owner)
  }
  if (!changed.size) return
  for (const base of changed) {
    if (base.ambiguous) continue
    const { line, word, prefix, name, lower, upper } = base
    word.text = prefix + `\\(${name}${lower ? '_{' + lower.value + '}' : ''}${upper ? '^{' + upper.value + '}' : ''}\\)`
    for (const part of [lower, upper]) {
      if (!part) continue
      removed.add(part.word)
      word.right = Math.max(word.right, part.word.right)
      line.right = Math.max(line.right, word.right)
      line.y = Math.min(line.y, part.word.y)
      line.bottom = Math.max(line.bottom, part.word.bottom)
      line.h = line.bottom - line.y
      touched.add(part.line)
      touched.add(line)
    }
  }
  for (const line of touched) {
    line.words = line.words.filter(w => !removed.has(w))
    if (line.words.length) line.text = paragraph(line.words)
  }
  page.lines = page.lines.filter(l => !touched.has(l) || l.words.length)
  // A stacked script can also split the run at a following relation sign.
  // The new right edge includes its script, so the physical gap is now known.
  for (const line of touched) {
    if (!line.words.length || !line.text.endsWith('\\)')) continue
    const last = line.words.at(-1)
    const next = page.lines.find(l => l !== line && !l.kind && /^[=∈≤≥≈]/u.test(l.text) &&
      l.x >= line.right - .1 * em && l.x < line.right + .8 * em && Math.abs(centre(l) - centre(last)) < .28 * em)
    if (!next) continue
    line.words.push(...next.words.map(w => ({ ...w, line: last.line })))
    line.right = next.right
    line.y = Math.min(line.y, next.y)
    line.bottom = Math.max(line.bottom, next.bottom)
    line.h = line.bottom - line.y
    line.text = paragraph(line.words)
    page.lines.splice(page.lines.indexOf(next), 1)
  }
}
