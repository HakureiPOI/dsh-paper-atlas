import temml from './vendor/temml/temml.mjs'

// Only explicit TeX input is typeset. A PDF's visual symbols are not TeX.
const forbidden = /\\(?:[egx]?def|newcommand|renewcommand|providecommand|html\w*|href|url|style|includegraphics|class|id|require|label|tag|color|textcolor|cssId|unicode|rule)\b/i
const elements = /<\/?(?:math|mrow|mspace|mstyle|mphantom|mpadded|menclose|mi|mo|mn|ms|mtext|msqrt|mroot|mfrac|msub|msup|msubsup|munder|mover|munderover|mtable|mtr|mtd|mmultiscripts|mprescripts|none)(?:\s+[a-z][a-z-]*="[^"<>]*")*\s*\/?>/g

export function mathHtml(tex, display = false) {
  if (typeof tex !== 'string' || !tex.trim() || tex.length > 4096 || forbidden.test(tex)) return null
  try {
    const xml = temml.renderToString(tex, {
      displayMode: display, throwOnError: true, trust: false, xml: true,
      maxExpand: 250, maxSize: [12, 200],
    })
    if (xml.length > 150000 || !xml.startsWith('<math') || !xml.endsWith('</math>') ||
      xml.replace(elements, '').includes('<') || /\s(?:on\w+|href|src|id)="|url\s*\(|@import/i.test(xml)) return null
    return xml
  } catch { return null }
}

export function mathParts(text) {
  const parts = []
  let end = 0
  // Currency and escaped dollars remain literal. Unsupported TeX stays readable.
  const math = /(?<!\\)(?:\$\$([\s\S]{1,4096}?)\$\$|\\\[([\s\S]{1,4096}?)\\\]|\\\(([^\n]{1,4096}?)\\\)|\$(?![\s$])([^\n$]{1,1024}?)(?<![\\\s])\$(?![\d$]))/g
  for (const match of text.matchAll(math)) {
    if (parts.length >= 128) break
    const html = mathHtml(match.slice(1).find(Boolean), !!(match[1] || match[2]))
    if (!html) continue
    if (match.index > end) parts.push({ text: text.slice(end, match.index) })
    parts.push({ text: match[0], html })
    end = match.index + match[0].length
  }
  if (end < text.length || !parts.length) parts.push({ text: text.slice(end) })
  return parts
}

// Typeset at the host boundary. Never consume stored HTML or a model-supplied
// markup field. The sidebar receives a small dictionary of known expressions.
export function articleMath(doc) {
  const output = Object.create(null)
  let remaining = 2_000_000
  for (const page of doc?.layout?.pages || []) {
    for (const [i, row] of page.rows.entries()) {
      if (row.structured?.kind === 'equation') {
        const { text } = row.structured
        const html = mathHtml(text, true)
        if (html) {
          remaining -= html.length + 2 * text.length
          if (remaining < 0) return output
          output[text] = [{ text, html }]
        }
      }
      if (row.crop || ['algorithm', 'formal', 'code'].includes(row.kind)) continue
      const pair = doc.translations?.[page.number]?.[i]
      for (const text of [row.text, pair?.[row.source === 'zh' ? 'en' : 'zh']]) {
        if (!text || output[text] || !(row.tex || /[$\\]/.test(text))) continue
        const parts = row.tex ? [{ text, html: mathHtml(text, true) }] : mathParts(text)
        if (!parts.some(p => p.html)) continue
        remaining -= text.length + JSON.stringify(parts).length
        if (remaining < 0) return output
        output[text] = parts
      }
    }
  }
  return output
}
