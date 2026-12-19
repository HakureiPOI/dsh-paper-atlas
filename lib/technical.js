// Poppler may split a displayed fraction into text fragments from half a
// dozen different baselines. Keep a crop of the original as the authoritative
// rendering. The text is only a searchable, selectable approximation.
const label = /^(?:(?:algorithm|procedure|listing)\s*(?:[a-z]?\d+(?:\.\d+)*|[ivx]+)\b|(?:算法|伪代码|代码清单)\s*[一二三四五六七八九十\d]+)/iu
const io = /^(?:input|output|require|ensure|data|result|输入|输出|要求|保证|结果)\s*[:：]/iu
const step = /^(\d{1,3}\s*[:：])\s*/u
const bareNumber = /^(\d{1,3}\.?)\s+/u
const control = /^(?:(?:for(?:\s+each)?|while|if|else\s+if)\b.*\b(?:do|then)\b|(?:if|while|for|switch)\s*\(|(?:return|yield|repeat|until|break|continue|end(?:\s*(?:if|for|while|function|procedure))?|else|procedure|function)\b|(?:若|如果|当).*(?:则|时)|(?:返回|结束循环|否则))/iu
const assignment = /(?:←|⟵|≔|(?<!:):=|<-|[-+*/]=)/
const program = /^(?:def|function|class|fn|let|const|var|int|void|auto)\s+\w+|^(?:for|if|elif|while|else|try|except|finally)\b.*:\s*$|^(?:\/\/|#\s)|[{}]\s*$|^[\w.]+\s*(?:\(.*\)|=.*|\+\+|--)\s*;$/u
const grammar = /^(?:<[^<>]{1,80}>|[\p{L}_][\p{L}\d_'-]*)\s*(?:::=|⩴|[-=]>|→|⇒|↦|⟶|⟹)|^[\p{L}_][\p{L}\d_-]*\s*=\s*(?:["']|[\d*]*\*[\d]*[A-Z]|%[bBdDxX]\d)/u
const logic = /[∀∃⊢⊨⊬⊭∧∨¬⇔⟺]|\\(?:forall|exists|vdash|models|iff)\b/u
const tag = /[(（](?:[A-Z]\.?)?\d{1,3}(?:\.\d+)*[a-z]?[）)]\s*$/iu
const op = /[=+≡≠≔≥≤≲≳≈≃≅∑∏∫∮∂∇∞√∝±∈∉⊆⊂⊇⊕⊗∩∪⟶→⇒↦×÷−∼]|\\(?:sum|prod|int|frac|sqrt|lim|begin)\b/u
const functional = /(?:\b(?:log|sin|cos|exp|max|min|lim|argmax|argmin|Pr)\b|\b\p{L}[_^][\p{L}\d{]|[α-ωΑ-Ω𝔸-𝕫])/u
const mathNames = /\b(?:log|exp|lim|sin|cos|tan|sqrt|arg(?:max|min)?|max|min|mod|det|sum|rank|diag|softmax|norm|frac|prod|forall|exists|true|false|where|otherwise|and|for|all)\b/giu
const ordinary = text => (text.replace(mathNames, '').match(/\p{Script=Han}|[a-z]{3,}/gu) || []).length
const algorithm = s => label.test(s) && !/\b(?:is|was|describes?|illustrates?|presents?|shows?|can|gives?)\b/i.test(s)
const rule = s => logic.test(s) && ordinary(s) <= 2

// Treat a bare leading integer as a step only for an explicit instruction.
// Otherwise this may simply be a section heading, year or reference.
function lineNumber(s) {
  const colon = step.exec(s)
  if (colon) return colon
  const bare = bareNumber.exec(s)
  if (!bare) return
  const body = s.slice(bare[0].length)
  if (control.test(body) || assignment.test(body) || program.test(body)) return bare
}

// Use strong signals only at the chart-finding stage. A plot axis, legend or
// individual table cell often contains a simple expression such as "r = 2".
export function technicalAnchor(line) {
  const s = line.text
  return algorithm(s) || io.test(s) || !!lineNumber(s) || grammar.test(s) || rule(s) ||
    tag.test(s) && ordinary(s) < 3 && (op.test(s) || /^[（(]/u.test(s))
}

export function needsTechnicalPreview(page) {
  return page.lines.some(l => !l.kind && (technicalAnchor(l) || assignment.test(l.text) ||
    logic.test(l.text) || op.test(l.text) && ordinary(l.text) < 2 ||
    program.test(l.text) && !/[。.!?]$/.test(l.text)))
}

// Rejoin detached line numbers, equation tags and grammar productions at
// their physical baselines, without crossing a gutter or a human-readable
// heading. Vertical subscript/superscript runs are handled in a second pass.
function baselines(lines, page, helpers) {
  const { mid, bounds } = helpers
  const rows = []
  for (const l of lines.slice().sort((a, b) => mid(a) - mid(b))) {
    const prior = rows.at(-1)
    if (prior && mid(l) - prior.y < page.em * .38) prior.parts.push(l)
    else rows.push({ y: mid(l), parts: [l] })
  }
  return rows.map(({ parts }) => {
    parts.sort((a, b) => a.x - b.x)
    const text = parts.map(l => l.text).join(' ')
    // A quantified expression can start in the middle of a paragraph and
    // take up most of one line. Do not extract that line into its own crop.
    // Numbered program statements can also look like prose, so keep this
    // check local to display math.
    const inline = !tag.test(text) && parts.some(l => l.prose && l.group?.length > 1)
    return { ...bounds(parts), text, parts, inline, fence: parts.some(l => l.kind) }
  })
}

function syntax(row) {
  const s = row.text
  const number = lineNumber(s)
  const body = number ? s.slice(number[0].length) : s
  const line = { body, number: number?.[1], header: algorithm(s), io: io.test(body) }
  const controls = control.test(body) && !/[。.!?]$/.test(body)
  line.program = program.test(body)
  line.statement = controls || assignment.test(body) && (!!number || ordinary(body) < 5) || line.program
  line.strong = line.header || line.io || line.statement || !!number
  return line
}

function programEnd(rows, start, em) {
  if (!rows[start].syntax.strong) return
  let code = 0, numbered = 0, statements = 0, end = start
  const first = rows[start].syntax
  for (; end < rows.length; end++) {
    const row = rows[end], line = row.syntax
    const gap = end === start ? 0 : row.y - rows[end - 1].bottom
    if (row.fence || (end !== start && line.header) || gap > em * (rows[end - 1]?.syntax.header ? 2 : 1.1)) break
    if (!line.strong) {
      // A long input or instruction may wrap. Require a continuation to
      // sit inside the numbered list, never after its final step.
      const last = rows[end - 1], next = rows[end + 1]
      const wrapped = last?.syntax.number && next?.syntax.number && !next.fence &&
        parseInt(next.syntax.number, 10) === parseInt(last.syntax.number, 10) + 1 &&
        row.x > last.x + em * .4 && next.y - row.bottom < em * .8
      // An assignment using plain "=" or a call may appear between control
      // lines. Do not treat a following mathematical display as part of code.
      if (gap > em * .8 || !wrapped && (tag.test(line.body) ||
        !/^(?:[\w.]+(?:\[.*?\])?\s*=[^=]|[\w.]+\(.*\)\s*$|[}{]|[▹▷])/u.test(line.body))) break
    }
    if (line.program) code++
    if (line.number) numbered++
    if (line.statement) statements++
  }
  if (end - start < 2 || !statements && (numbered < 2 || !first.header && !first.io)) return
  if (!first.header && !first.io && numbered < 2 && statements < 2) return
  return { end, kind: !first.io && !numbered && code && (!first.header || /^listing/i.test(first.body)) ? 'code' : 'algorithm' }
}

function formalEnd(rows, start, em) {
  const first = rows[start].text
  if (!grammar.test(first) && (rows[start].inline || !rule(first))) return
  let end = start + 1
  while (!tag.test(rows[end - 1].text) && end < rows.length && !rows[end].fence && rows[end].y - rows[end - 1].bottom < em * 1.1) {
    const next = rows[end].text
    if (tag.test(next) || !grammar.test(next) && !/^[|/∣]/u.test(next) && (rows[end].inline || !rule(next))) break
    end++
  }
  return { end, kind: 'formal' }
}

// Math can have no readable operator on the topmost baseline (limits, a
// numerator or cases). Grow an isolated cluster, then require a math signal.
function displayEnd(rows, start, page, area) {
  const { em } = page
  let end = start, signal = false, numbered = false
  for (; end < rows.length; end++) {
    const row = rows[end]
    if (row.fence || row.inline || row.syntax.header || row.syntax.io || row.syntax.number || grammar.test(row.text)) break
    const s = row.text
    const marker = tag.test(s)
    const math = op.test(s) || logic.test(s) || functional.test(s)
    const words = ordinary(s)
    if (words > (math ? 1 : 0) || /[。！？]$/.test(s)) break
    if (end > start) {
      const previous = rows[end - 1]
      if (row.y - previous.bottom > em * .85 || numbered && marker ||
        numbered && row.y - previous.bottom > em * .35 && row.bottom - row.y >= em * .95 && math) break
    }
    numbered ||= marker
    signal ||= math
  }
  if (end === start || !signal) return
  const group = rows.slice(start, end)
  const first = group[0], last = group.at(-1)
  const left = Math.min(...group.map(r => r.x))
  const right = Math.max(...group.map(r => r.right))
  const centered = Math.abs(left + right - area.x - area.right) < (area.right - area.x) * .38
  const gap = Math.min(first.y - (rows[start - 1]?.bottom ?? page.top), (rows[end]?.y ?? page.end) - last.bottom)
  // Embedded math at the end of a paragraph should remain inline.
  if (!numbered && ((!centered || gap < .38 * em) && group.length === 1 ||
    !centered && gap < .35 * em || right - left < 2 * em)) return
  return { end, kind: group.some(r => rule(r.text)) ? 'formal' : 'equation' }
}

function plainText(rows, em) {
  const numbers = rows.map(r => r.syntax.number || '')
  const labelWidth = Math.max(...numbers.map(n => n.length))
  // Poppler sometimes puts the number in a separate block, sometimes in
  // the first word. Preserve indentation relative to the actual first token.
  const xs = rows.map((r, i) => {
    if (!numbers[i]) return r.x
    const words = r.parts.flatMap(l => l.words || [])
    if (words[0]?.text === numbers[i] && words[1]) return words[1].x
    return r.parts[1]?.x ?? r.x
  })
  const base = Math.min(...xs.filter((x, i) => !labelWidth || numbers[i]))
  return rows.map((row, i) => {
    if (row.syntax.header) return row.text
    const prefix = labelWidth && xs[i] >= base ? numbers[i].padStart(labelWidth) + ' ' : ''
    const indent = Math.max(0, Math.min(48, Math.round((xs[i] - base) / (em * .58))))
    return prefix + ' '.repeat(indent) + row.syntax.body
  }).join('\n')
}

function visual(rows, start, end, kind, page, area, image, helpers) {
  const { bounds, ink } = helpers
  const { em } = page
  const group = rows.slice(start, end)
  const parts = group.flatMap(row => row.parts)
  const raw = bounds(parts)
  const code = kind === 'algorithm' || kind === 'code'
  const limit = code ? 2.2 : .9
  // Search a narrow band delimited by the neighbouring text baselines.
  // Only listings need a full-column search for outer rules. For formulas
  // stay close to the math so a stray descender cannot widen the crop.
  const band = {
    x: code ? area.x : Math.max(area.x, raw.x - 2 * em),
    right: code ? area.right : Math.min(area.right, raw.right + 2 * em),
    y: Math.max(0, page.top, raw.y - em * limit, (rows[start - 1]?.bottom ?? 0) + em * .1),
    bottom: Math.min(page.end, raw.bottom + em * limit, (rows[end]?.y ?? page.end) - em * .1),
  }
  const inked = image && band.bottom > band.y && ink(page, band, image)
  const rect = inked ? bounds([raw, inked]) : raw
  return {
    x: Math.max(area.x, rect.x - em * .28), right: Math.min(area.right, rect.right + em * .28),
    y: Math.min(raw.y, Math.max(band.y, rect.y - em * .24)),
    bottom: Math.max(raw.bottom, Math.min(band.bottom, rect.bottom + em * .24)),
    kind, text: plainText(group, em),
  }
}

export function detectTechnical(page, image, helpers) {
  const { side, lane } = helpers
  const used = new Set(), blocks = []
  for (const column of page.split ? [-1, 1, 0] : [0]) {
    const area = lane(page, column)
    const lines = page.lines.filter(l => !column || side(page, l) === column || !side(page, l))
    const rows = baselines(lines, page, helpers)
    for (const row of rows) {
      row.syntax = syntax(row)
      // A full-width display on a two-column page may have a detached
      // right-aligned tag. Keep other lines in the opposite lane untouched.
      row.fence ||= !row.parts.some(l => side(page, l) === column) ||
        row.parts.some(l => side(page, l) !== column && (column || !/^[（(]/u.test(l.text) || !tag.test(l.text)))
    }
    for (let i = 0; i < rows.length;) {
      if (rows[i].fence) { i++; continue }
      const block = formalEnd(rows, i, page.em) || programEnd(rows, i, page.em) || displayEnd(rows, i, page, area)
      if (!block) { i++; continue }
      blocks.push(visual(rows, i, block.end, block.kind, page, area, image, helpers))
      for (let j = i; j < block.end; j++) for (const part of rows[j].parts) used.add(part)
      i = block.end
    }
  }
  if (blocks.length) page.lines = [...page.lines.filter(l => !used.has(l)), ...blocks].sort((a, b) => a.y - b.y || a.x - b.x)
}
