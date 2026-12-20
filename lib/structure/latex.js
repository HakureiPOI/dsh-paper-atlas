import { gunzip } from 'node:zlib'
import { promisify } from 'node:util'

const inflate = promisify(gunzip)
const limit = 2 * 1024 * 1024
const utf8 = new TextDecoder('utf-8', { fatal: true })
const comments = s => s.replace(/\\[%\\]|%[^\n]*/g, token => token.startsWith('%') ? '' : token)
const unsafePath = path => /(^\/|\\|(?:^|\/)\.\.(?:\/|$))/.test(path)
const invalid = () => { throw Error('无法读取 LaTeX 源码包') }

// arXiv serves gzip-compressed tar archives and single TeX documents. Collect
// regular .tex members only. Never extract files, follow links or run TeX.
function members(bytes) {
  const files = new Map()
  let total = 0, count = 0
  for (let i = 0; i < bytes.length;) {
    const header = bytes.subarray(i, i + 512)
    if (header.length !== 512 || ++count > 2048) invalid()
    if (header.every(byte => !byte)) break
    const field = (a, b) => header.toString('utf8', a, b).split('\0')[0].trim()
    const size = field(124, 136)
    const sum = header.reduce((s, byte, n) => s + (n >= 148 && n < 156 ? 32 : byte), 0)
    if (sum !== parseInt(field(148, 156), 8) || !/^[0-7]+$/.test(size)) invalid()
    const length = parseInt(size, 8)
    i += 512
    if (length > bytes.length - i) invalid()
    const prefix = field(345, 500)
    const path = ((prefix ? prefix + '/' : '') + field(0, 100)).replace(/^\.\//, '')
    if ([0, 48].includes(header[156]) && /\.tex$/i.test(path) && !unsafePath(path)) {
      total += length
      if (total > limit || files.size >= 128 || files.has(path)) invalid()
      files.set(path, comments(utf8.decode(bytes.subarray(i, i + length))))
    }
    i += Math.ceil(length / 512) * 512
  }
  return files
}

export async function sourceDocument(data) {
  const bytes = data[0] === 31 && data[1] === 139 ? await inflate(data, { maxOutputLength: 24 * 1024 * 1024 }) : data
  if (bytes.toString('ascii', 257, 262) !== 'ustar' && !bytes.subarray(0, 100).includes(0)) {
    if (bytes.length > limit) invalid()
    return comments(utf8.decode(bytes))
  }
  const files = members(bytes)
  const roots = [...files.keys()].filter(key => /\\begin\s*\{document\}/.test(files.get(key)))
  if (roots.length !== 1) invalid()
  const folder = roots[0].slice(0, roots[0].lastIndexOf('/') + 1)
  const used = new Set()
  function expand(path, depth) {
    if (depth > 12 || used.has(path) || !files.has(path)) return ''
    used.add(path)
    return files.get(path).replace(/\\(?:input|include)\s*\{([^{}]{1,180})\}/g, (_, name) => {
      if (unsafePath(name)) return ''
      const file = folder + name.trim().replace(/^\.\//, '')
      return '\n' + expand(/\.tex$/i.test(file) ? file : file + '.tex', depth + 1) + '\n'
    })
  }
  return expand(roots[0], 0)
}

function argument(text, start) {
  if (text[start] !== '{') return
  let depth = 1
  for (let i = start + 1; i < Math.min(start + 1024, text.length); i++) {
    if (text[i] === '\\') i++
    else if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return text.slice(start + 1, i)
  }
}

const clean = text => text.replace(/\\(?:textbf|textit|mathrm|emph|texttt|textsc)\s*\{([^{}]*)\}/g, '$1')
  .replace(/\\(?:label|thanks)\{[^{}]*\}/g, '').replace(/\\([%&_#])/g, '$1').replace(/~|\\\\/g, ' ').replace(/\s+/g, ' ').trim()
function tabular(body) {
  const start = /\\begin\{tabular\}\s*/.exec(body)
  if (!start) return
  const spec = argument(body, start.index + start[0].length)
  if (!spec) return
  const offset = start.index + start[0].length + spec.length + 2
  const end = body.indexOf('\\end{tabular}', offset)
  if (end < 0) return
  const grid = body.slice(offset, end).replace(/\\(?:toprule|bottomrule|midrule|hline)\b/g, '').trim()
  if (/\\(?:multirow|multicolumn|begin|input|include|cline|cmidrule|tabularnewline)\b/.test(grid)) return
  return grid.split(/\\\\(?:\[[^\]]*\])?/).filter(row => row.trim()).map(row => row.split(/(?<!\\)&/).map(clean))
}

function algorithm(body) {
  // Preserve algorithmic commands and nesting. Guessing arbitrary macro
  // semantics would change the procedure being read.
  return body.replace(/\\(?:caption|label)\{[^{}]*\}/g, '')
    .replace(/\\(?:begin|end)\{algorithmic\}(?:\[\d+\])?/g, '').trim()
}

export function parseLatex(input) {
  const result = { blocks: [] }
  const source = comments(input)
  const start = /\\begin\s*\{document\}/.exec(source)
  const title = /\\title\s*(?:\[[^\]]{0,512}\]\s*)?/.exec(source)
  const value = title && argument(source, title.index + title[0].length)
  if (value) result.title = clean(value)
  if (!start) return result
  const body = source.slice(start.index + start[0].length).split('\\end{document}', 1)[0]
  const tokens = /\\((?:sub){0,2}section)\*?\s*(?:\[[^\]]{0,512}\]\s*)?|\\begin\{(equation|displaymath|table|algorithm|verbatim|lstlisting)(\*?)\}|\\\[|\$\$/g
  let match
  while ((match = tokens.exec(body))) {
    if (result.blocks.length > 2500) invalid()
    if (match[1]) {
      const heading = argument(body, tokens.lastIndex)
      if (heading) {
        result.blocks.push({ kind: 'heading', text: clean(heading), level: 1 + (match[1].length - 7) / 3 })
        tokens.lastIndex += heading.length + 2
      }
      continue
    }
    const env = match[2]
    const close = env ? '\\end{' + env + match[3] + '}' : match[0] === '$$' ? '$$' : '\\]'
    const end = body.indexOf(close, tokens.lastIndex)
    if (end < 0) break
    const block = body.slice(tokens.lastIndex, end)
    tokens.lastIndex = end + close.length
    if (block.length > 24000 || env === 'verbatim' || env === 'lstlisting') continue
    if (env === 'table' || env === 'algorithm') {
      const caption = /\\caption\s*(?:\[[^\]]*\]\s*)?/.exec(block)
      const label = caption && argument(block, caption.index + caption[0].length)
      if (!label) continue
      result.blocks.push({ kind: env, label: clean(label),
        ...(env === 'table' ? { cells: tabular(block) } : { text: algorithm(block.replace(/^\s*\[[^\]]*\]/, '')) }) })
    } else {
      const num = /\\tag\{([\d.]+[a-z]?)\}/i.exec(block)?.[1]
      const text = block.replace(/\\(?:label|tag)\{[^{}]*\}/g, '').trim()
      result.blocks.push({ kind: 'equation', text, num })
    }
  }
  return result
}
