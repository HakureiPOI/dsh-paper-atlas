// Local search never requests a translation. The original offsets are UTF-16
// indices, shared by React slices, links and the MathML renderer.
window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.search.js',
  factory(require) {
    const { createElement: h, useState, useLayoutEffect, useRef, Fragment } = require('react')
    const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\s\u00ad]+/gu, '')
    const kinds = { title: 'heading', heading: 'heading', caption: 'caption',
      equation: 'technical', formal: 'technical', code: 'technical', algorithm: 'technical' }
    const filters = { all: '全部位置', heading: '章节标题', body: '正文', caption: '图表题注', technical: '公式与代码' }
    const sources = { all: '全部', source: '原文', translation: '译文' }
    function index(items) {
      const rows = []
      let heading = '', translated = false
      for (const item of items) {
        const { row, pair } = item
        const kind = row.structured?.text ? 'technical' : kinds[row.kind] || 'body'
        if (kind === 'heading') heading = row.text
        const parts = []
        function add(text, lang, type, field = type) {
          if (text) parts.push({ text, lang, type, field, key: normalize(text) })
        }
        add(row.text, row.source, 'source')
        if (row.structured?.text && row.structured.text !== row.text) {
          add(row.structured.text, row.source, 'source', 'structure')
        }
        const other = row.source === 'en' ? 'zh' : 'en'
        if (pair?.[other] && pair[other] !== row.text) {
          add(pair[other], other, 'translation')
          translated = true
        }
        if (parts.length) rows.push({ item, kind, heading, parts })
      }
      return { rows, translated }
    }

    // Bound per-paragraph markup for common one-letter queries. Rebuild the
    // character map only for hits which need it, including ligatures and CJK.
    function ranges(part, word) {
      const { text, key } = part
      const result = []
      let map
      if (text.length !== key.length || /[^\x00-\x7f]/.test(text)) {
        map = []
        let i = 0
        for (const ch of text) {
          const n = normalize(ch).length
          for (let j = 0; j < n; j++) map.push([i, i + ch.length])
          i += ch.length
        }
      }
      for (let i = 0; result.length < 100;) {
        const begin = key.indexOf(word, i)
        if (begin < 0) break
        i = begin + word.length
        const a = map?.[begin]?.[0] ?? begin, b = map?.[i - 1]?.[1] ?? i
        if (!result.length || a >= result.at(-1)[1]) result.push([a, b])
      }
      return result
    }

    function scan(book, query, scope, kind) {
      const word = normalize(query)
      const found = new Map()
      if (!word) return found
      for (const row of book.rows) {
        if (kind !== 'all' && kind !== row.kind) continue
        const parts = []
        for (const part of row.parts) {
          if (scope !== 'all' && scope !== part.type || !part.key.includes(word)) continue
          parts.push({ ...part, marks: ranges(part, word) })
        }
        if (parts.length) found.set(row.item.id, { ...row, parts })
      }
      return found
    }

    function marked(text, spans, offset = 0) {
      const out = []
      let last = 0
      for (const [start, end] of spans) {
        if (end <= offset) continue
        if (start >= text.length + offset) break
        const a = Math.max(0, start - offset), b = Math.min(text.length, end - offset)
        if (last < a) out.push(text.slice(last, a))
        out.push(h('mark', { key: a }, text.slice(a, b)))
        last = b
      }
      if (last < text.length) out.push(text.slice(last))
      return h(Fragment, null, ...out)
    }
    function snippet({ text, marks }) {
      const [start, end] = marks[0]
      const a = Math.max(0, start - 38), b = Math.min(text.length, end + 60)
      return h(Fragment, null, a ? '…' : '', marked(text.slice(a, b), marks, a), b < text.length ? '…' : '')
    }
    const styles = `
    .paper-atlas .pa-search{background:var(--base);max-height:39%;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-search .pa-find{position:sticky;top:0;background:var(--base);z-index:1;border-bottom:none;gap:8px;padding-block:7px}
    .paper-atlas .pa-find .pa-actions{gap:1px}
    .paper-atlas .pa-search .pa-find .pa-muted{font-variant-numeric:tabular-nums;min-width:3em;text-align:center;margin:0}
    .paper-atlas .pa-search .pa-options{justify-content:start;gap:6px;padding-block:0 8px}
    .paper-atlas .pa-search .pa-options select{margin:0;width:auto;padding:4px;background:var(--pad);border:none;border-radius:5px;font-size:12px}
    .paper-atlas .pa-jumps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:1px;background:var(--edge)}
    .paper-atlas .pa-jumps button{border:0;border-radius:0;display:block;padding:10px 16px;line-height:1.55;font-weight:400;scroll-margin-top:52px}
    .paper-atlas .pa-jumps button[aria-current]{background:var(--touch);box-shadow:inset 3px 0 var(--teal)}
    .paper-atlas .pa-jumps small{display:flex;gap:8px;align-items:baseline;color:var(--teal);margin-bottom:3px;font-size:12px;white-space:nowrap}
    .paper-atlas .pa-jumps small span{overflow:hidden;text-overflow:ellipsis;min-width:0;color:var(--sub)}
    .paper-atlas .pa-jumps button>span{display:block}
    .paper-atlas .pa-jumps button>span+span{margin-top:3px;color:var(--teal)}
    .paper-atlas .pa-result-pages{display:flex;align-items:center;justify-content:center;gap:8px;font-size:12px;color:var(--sub)}
    .paper-atlas .pa-search-hint{padding:8px 16px;color:var(--sub);font-size:12px}
    @container (max-width:454px){
      .paper-atlas .pa-search .pa-find,.paper-atlas .pa-search .pa-options{gap:4px;padding-inline:8px}
      .paper-atlas .pa-search .pa-icon{min-width:24px;padding:3px}
      .paper-atlas .pa-search .pa-find input{min-width:48px}
    }
    `
    const pageSize = 12
    function components({ btn, icon }) {
      function Panel({ query, change, scope, setScope, kind, setKind, translated, current, hits, visit, step, close }) {
        const [page, setPage] = useState(0)
        const [open, expand] = useState(true)
        const root = useRef()
        const count = hits.length, pages = Math.ceil(count / pageSize)
        const active = Math.max(0, Math.min(page, pages - 1))
        useLayoutEffect(() => {
          if (current >= 0) setPage(Math.floor(current / pageSize))
        }, [current])
        useLayoutEffect(() => {
          setPage(0)
          expand(true)
          root.current.scrollTop = 0
        }, [query, scope, kind])
        useLayoutEffect(() => {
          const row = root.current.querySelector('[aria-current]')
          if (row) row.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          else root.current.scrollTop = 0
        }, [current, active, open])
        const hasQuery = !!query.trim()
        function navigate(delta) {
          if (!count) return
          expand(false)
          step(delta)
        }
        function select(hit) {
          // Keep Enter / Shift+Enter and Escape available after removing the result buttons.
          root.current.querySelector('input').focus({ preventScroll: true })
          expand(false)
          visit(hit)
        }
        return h('section', { className: 'pa-search', ref: root, role: 'search', 'aria-label': '论文全文搜索' },
          h('div', { className: 'pa-find' },
            h('input', { type: 'search', 'aria-label': '搜索原文和已译文字', autoFocus: true, placeholder: '搜索原文和已译文字',
              maxLength: 250, value: query, onChange: e => change(e.target.value),
              onKeyDown: e => {
                if (e.nativeEvent.isComposing || e.key !== 'Enter') return
                e.preventDefault()
                navigate(e.shiftKey ? -1 : 1)
              } }),
            h('span', { className: 'pa-muted', role: 'status' }, current >= 0 ? (current + 1) + ' / ' + count : count + ' 段'),
            icon(open ? 'minus' : 'plus', open ? '收起结果' : '展开结果', () => expand(!open), { 'aria-expanded': open }),
            h('div', { className: 'pa-actions' },
              icon('prev', '上一处', () => navigate(-1), { disabled: !count }),
              icon('next', '下一处', () => navigate(1), { disabled: !count }), icon('close', '关闭搜索', close))),
          open && h(Fragment, null,
            h('div', { className: 'pa-options' },
              h('div', { className: 'pa-cluster', role: 'group', 'aria-label': '检索范围' },
                ...Object.entries(sources).map(([value, label]) => btn(label, () => setScope(value),
                  { key: value, 'aria-pressed': value === scope, disabled: value === 'translation' && !translated }))),
              h('select', { 'aria-label': '内容类型', value: kind, onChange: e => setKind(e.target.value) },
                ...Object.entries(filters).map(([key, text]) => h('option', { key, value: key }, text)))),
            !hasQuery || !count ? h('div', { className: 'pa-search-hint' }, hasQuery ?
              '没有匹配的段落，请更换关键词或调整筛选。' : translated ?
              '按 Enter 定位下一段，Shift + Enter 返回上一段。' : '可检索原文。已有译文后可一起检索。') :
              h('div', { className: 'pa-jumps' }, ...hits.slice(active * pageSize, (active + 1) * pageSize).map(({ item, heading, parts }, i) =>
                btn(h(Fragment, null,
                  h('small', null, '第 ' + item.number + ' 页 · ' + [...new Set(parts.map(p => sources[p.type]))].join(' / '),
                    h('span', null, heading)),
                  ...parts.map(p => h('span', { key: p.field, lang: p.lang }, snippet(p)))),
                () => select(hits[active * pageSize + i]), { key: item.id, 'aria-current': active * pageSize + i === current ? 'location' : undefined }))),
            pages > 1 && h('div', { className: 'pa-result-pages' },
              icon('prev', '上一组结果', () => setPage(active - 1), { disabled: !active }),
              (active + 1) + ' / ' + pages,
              icon('next', '下一组结果', () => setPage(active + 1), { disabled: active === pages - 1 }))))
      }
      return { Panel }
    }
    return { components, index, scan, marked, styles }
  },
})
