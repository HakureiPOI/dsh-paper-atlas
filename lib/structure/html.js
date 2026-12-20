// Parse only the inert fields we can use. No browser DOM, URLs, event handlers,
// styles or author markup are passed to the reader.
const entities = new Map(Object.entries({
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', thinsp: ' ', ndash: '–', mdash: '—', minus: '−',
}))
const decode = s => s.replace(/&(#[0-9]{1,7}|#x[0-9a-fA-F]{1,6}|\w{2,12});/g, (raw, code) => {
  if (!code.startsWith('#')) return entities.get(code) ?? raw
  const n = code[1] === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ''
})
const empty = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/
const ignore = /^(?:script|style|svg|nav|template|noscript|iframe|footer|button)$/
const space = text => text.replace(/\s+/g, ' ').trim()

function documentTree(input) {
  const root = { nodes: [] }, stack = [root]
  const tag = /<\/?([a-zA-Z][\w:-]{0,60})(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/y
  let count = 0
  for (let i = 0; i < input.length;) {
    if (++count > 350000 || stack.length > 96) throw Error('HTML 结构过大')
    if (input.startsWith('<!--', i)) {
      const end = input.indexOf('-->', i + 4)
      if (end < 0) break
      i = end + 3
      continue
    }
    const parent = stack.at(-1)
    tag.lastIndex = i
    const match = tag.exec(input)
    if (!match) {
      const next = input.indexOf('<', i + 1)
      parent.nodes.push(decode(input.slice(i, next < 0 ? input.length : next)))
      i = next < 0 ? input.length : next
      continue
    }
    const raw = match[0], name = match[1].toLowerCase()
    i = tag.lastIndex
    if (raw.startsWith('</')) {
      const index = stack.findLastIndex(node => node.name === name)
      if (index > 0) stack.length = index
      continue
    }
    if (ignore.test(name) && !raw.endsWith('/>')) {
      const end = new RegExp('</' + name + '\\s*>', 'ig')
      end.lastIndex = i
      if (!end.exec(input)) break
      i = end.lastIndex
      continue
    }
    const attr = Object.create(null)
    for (const [, key, a, b, c] of raw.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      if (/^(class|name|content|alttext|display|encoding|rowspan|colspan)$/i.test(key)) {
        attr[key.toLowerCase()] = decode(a ?? b ?? c)
      }
    }
    const node = { name, attr, nodes: [] }
    parent.nodes.push(node)
    if (!empty.test(name) && !raw.endsWith('/>')) stack.push(node)
  }
  return root
}

function* inside(node) {
  for (const child of node.nodes) if (typeof child !== 'string') {
    yield child
    yield* inside(child)
  }
}
const first = (node, test) => inside(node).find(test)
const has = (node, cls) => node.attr?.class?.split(/\s+/).includes(cls)
function mathText(node) {
  const annotation = first(node, n => n.name === 'annotation' && /^(?:application\/x-tex|text\/latex)$/i.test(n.attr.encoding))
  return (node.attr.alttext || (annotation && content(annotation)) || '').trim()
}
function content(node, skip) {
  if (typeof node === 'string') return node
  if (skip?.test(node.name) || has(node, 'ltx_note')) return ''
  if (node.name === 'br') return '\n'
  if (node.name === 'math') return mathText(node)
  return node.nodes.map(n => content(n, skip)).join('')
}

function grid(node) {
  const rows = []
  for (const row of inside(node)) if (row.name === 'tr') {
    const cells = []
    for (const cell of row.nodes) if (/^(td|th)$/.test(cell.name)) {
      if (Number(cell.attr.colspan ?? 1) !== 1 || Number(cell.attr.rowspan ?? 1) !== 1) return
      cells.push(space(content(cell)))
    }
    if (cells.length) rows.push(cells)
  }
  return rows
}

function algorithm(node) {
  const pre = first(node, n => n.name === 'pre')
  if (pre) return content(pre).trim()
  const lines = []
  function walk(n, depth) {
    if (n.name === 'li' || has(n, 'ltx_listingline')) {
      const text = space(content(n, /^(ol|ul)$/))
      if (text) lines.push('  '.repeat(Math.max(0, depth - 1)) + text)
    }
    for (const child of n.nodes) if (child.name) walk(child, depth + Number(/^(ol|ul)$/.test(child.name)))
  }
  walk(node, 0)
  return lines.join('\n')
}

export function parseHtml(input) {
  const root = documentTree(input)
  const result = { blocks: [] }
  for (const node of inside(root)) {
    if (node.name === 'meta' && /^citation_arxiv_id$/i.test(node.attr.name)) result.id = node.attr.content
    if (node.name === 'meta' && /^citation_title$/i.test(node.attr.name)) result.title = node.attr.content
  }
  function walk(node) {
    if (result.blocks.length > 2500) throw Error('HTML 结构过大')
    if (node.name === 'h1') {
      if (!result.title || has(node, 'ltx_title_document')) result.title = space(content(node))
    } else if (/^h[2-6]$/.test(node.name)) {
      result.blocks.push({ kind: 'heading', text: space(content(node)), level: Math.min(3, Number(node.name[1]) - 1) })
    } else if (has(node, 'ltx_equation') || node.name === 'math' && node.attr.display === 'block') {
      const maths = node.name === 'math' ? [node] : inside(node).filter(n => n.name === 'math').take(2).toArray()
      if (maths.length !== 1) return
      const tag = first(node, n => has(n, 'ltx_tag_equation'))
      const num = tag && space(content(tag)).replace(/[()]/g, '')
      result.blocks.push({ kind: 'equation', text: mathText(maths[0]), num })
    } else if (node.name === 'figure' || node.name === 'table' || has(node, 'ltx_float_algorithm')) {
      const caption = first(node, n => /^(figcaption|caption)$/.test(n.name))
      const label = caption && space(content(caption))
      if (/^(?:Algorithm|算法)\s*\d/i.test(label)) {
        result.blocks.push({ kind: 'algorithm', label, text: algorithm(node) })
      } else if (/^(?:Table|表)\s*\d/i.test(label)) {
        result.blocks.push({ kind: 'table', label, cells: grid(node) })
      } else if (!caption) {
        for (const child of node.nodes) if (child.name) walk(child)
      }
    } else if (node.name !== 'math') {
      for (const child of node.nodes) if (child.name) walk(child)
    }
  }
  walk(root)
  return result
}
