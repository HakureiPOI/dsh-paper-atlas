window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.pages.js',
  deps: ['./client.annotations.js', './client.search.js', './client.controls.js'],
  factory(require) {
    const { createElement: h, useState, useEffect, useLayoutEffect, useMemo, useRef, Fragment } = require('react')
    const annotations = require('./client.annotations.js')
    const bookSearch = require('./client.search.js')
    const { btn, line, muted, tag, icon, actions, preference, remember } = require('./client.controls.js')

    function highlighted(text, query, offset = 0) {
      if (Array.isArray(query)) return bookSearch.marked(text, query, offset)
      const literal = query.trim().slice(0, 320)
      if (!literal) return text
      const pattern = literal.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
      const m = new RegExp(pattern, 'iu').exec(text)
      return !m ? text : h(Fragment, null, text.slice(0, m.index), h('mark', null, m[0]), text.slice(m.index + m[0].length))
    }
    // Keep the page dimensions even when a raster is evicted. Image requests
    // are shared by the full page and any figures on that page.
    function usePageImage(ref, number, fetchPage) {
      const [asset, set] = useState(null)
      const [retry, tryAgain] = useState(0)
      useEffect(() => {
        let timer, pending = false
        // Fast resizes can enqueue both exit and re-entry before a delivery.
        const observer = new IntersectionObserver(entries => {
          if (!entries.at(-1).isIntersecting) {
            pending = false
            clearTimeout(timer)
            set(null)
          } else if (!pending) {
            pending = true
            timer = setTimeout(() => {
              fetchPage(number, () => pending).then(value => {
                if (pending && value) set(value)
                else if (pending) tryAgain(n => n + 1)
              }).catch(error => { if (pending) set({ error: error.message }) })
            }, 45)
          }
        }, { rootMargin: '420px 0px', scrollMargin: '420px 0px' })
        observer.observe(ref.current)
        return () => { pending = false; clearTimeout(timer); observer.disconnect() }
      }, [number, fetchPage, retry])
      return [asset, () => { set(null); tryAgain(retry + 1) }]
    }

    function PaperPage({ page, fetchPage, selected, pick, zoom, read, references, referenceProps, entries, target, range, pickWords }) {
      const ref = useRef()
      const [asset, retry] = usePageImage(ref, page.number, fetchPage)
      return h('div', { ref, className: 'pa-leaf', 'data-page': page.number, 'aria-label': '原版第 ' + page.number + ' 页',
        style: { width: zoom + '%', '--zoom': zoom / 100, aspectRatio: asset?.width ? asset.width / asset.height : page.aspect } },
        asset?.image ? h(Fragment, null,
          h('img', { src: asset.image, alt: 'PDF 第 ' + page.number + ' 页', draggable: false }),
          h(annotations.Ink, { entries, target }),
          pickWords ? h(annotations.Words, { page: page.number, words: asset.words, selection: range, pick: pickWords }) :
          h(Fragment, null, ...page.rows.flatMap((row, i) => (row.boxes || []).map((b, j) => btn('', () => pick(i), {
            key: i + '-' + j, className: 'pa-overlay' + (selected === i ? ' is-current' : ''),
            'data-row': i, 'aria-hidden': j ? true : undefined, 'aria-label': j ? undefined : '对照这段原文 · ' + (row.text || '图表').slice(0, 48),
            tabIndex: j ? -1 : 0,
            style: { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' },
          }))),
          ...(asset.anchors || []).flatMap(({ i, start, end, boxes }) => {
            const row = page.rows[i]
            const link = references?.links[page.number + '-' + i]?.[row.source]?.find(l => l.start === start && l.end === end)
            return !link ? [] : boxes.map((b, j) => h('button', {
              key: 'ref-' + i + '-' + start + '-' + j, type: 'button', className: 'pa-hit',
              ...referenceProps(link, row.text.slice(start, end)), tabIndex: j ? -1 : 0, 'aria-hidden': !!j,
              style: { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' },
            }))
          })))
          : h('div', { className: 'pa-info' }, asset?.error ? h(Fragment, null, asset.error, ' ', tag('重试', retry), ' ', tag('阅读文字', read))
            : '第 ' + page.number + ' 页'))
    }

    // Only the host's freshly typeset MathML goes into the math container.
    // Prose, code and unsupported expressions always remain React text nodes.
    function typeset(text, math, query, links, referenceProps, marks, target) {
      const parts = math && Object.hasOwn(math, text) ? math[text] : null
      const display = (value, offset) => marks?.length
        ? annotations.paint(value, offset, marks, target, (s, start) => highlighted(s, query, start)) : highlighted(value, query, offset)
      if (!parts && !links?.length) return display(text, 0)
      let offset = 0
      const nodes = []
      const plain = (str, start) => {
        let last = 0
        for (const link of links || []) {
          const a = link.start - start, b = link.end - start
          if (a < last || b > str.length) continue
          if (a > last) nodes.push(display(str.slice(last, a), start + last))
          const label = str.slice(a, b)
          nodes.push(btn(display(label, start + a), undefined,
            { key: link.start, className: 'pa-ref', ...referenceProps(link, label) }))
          last = b
        }
        if (last < str.length) nodes.push(display(str.slice(last), start + last))
      }
      for (const part of parts || [{ text }]) {
        if (part.html) nodes.push(h('span', { key: offset, className: 'pa-math', title: part.text, dangerouslySetInnerHTML: { __html: part.html } }))
        else plain(part.text, offset)
        offset += part.text.length
      }
      return h(Fragment, null, ...nodes)
    }
    const blockLabels = { figure: '图表', equation: '公式', algorithm: '伪代码', formal: '形式化语言', code: '代码' }

    function cropImage({ image, crop, label }) {
      const { x, y, w, h: height } = crop
      return h('img', { src: image, alt: label, draggable: false,
        style: { left: -100 * x / w + '%', top: -100 * y / height + '%', width: 100 / w + '%', height: 100 / height + '%' } })
    }

    function paragraphCrop(row) {
      if (row?.crop) return row.crop
      if (!row?.boxes?.length) return
      let left = 1, right = 0, top = 1, bottom = 0
      for (const b of row.boxes) {
        left = Math.min(left, b.x)
        right = Math.max(right, b.x + b.w)
        top = Math.min(top, b.y)
        bottom = Math.max(bottom, b.y + b.h)
      }
      if (left >= right || top >= bottom) return
      const x = Math.max(0, left - .01), y = Math.max(0, top - .005)
      return { x, y, w: Math.min(1, right + .01) - x, h: Math.min(1, bottom + .005) - y }
    }

    function Detail({ detail, close }) {
      const ref = useRef()
      const [scale, change] = useState(100)
      const [image, setImage] = useState(detail.image)
      const [error, warn] = useState(false)
      const [attempt, retry] = useState(0)
      useEffect(() => {
        if (!detail.load) return
        let active = true
        warn(false)
        detail.load(() => active).then(asset => {
          if (active && asset?.image) setImage(asset.image)
          else if (active) warn(true)
        }, () => { if (active) warn(true) })
        return () => { active = false }
      }, [detail, attempt])
      useLayoutEffect(() => { ref.current.showModal() }, [])
      return h('dialog', { ref, className: 'pa-detail' + (detail.load ? ' is-passage' : ''), 'aria-label': detail.label, onClose: close,
        onClick: e => { if (e.target === ref.current) ref.current.close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, detail.label),
          actions(icon('minus', '缩小', () => change(Math.max(50, scale - 25)), { disabled: scale <= 50 }),
            btn(scale + '%', () => change(100), { className: 'pa-quiet', title: '适应窗口' }),
            icon('plus', '放大', () => change(Math.min(400, scale + 25)), { disabled: scale >= 400 }),
            icon('close', '关闭大图', () => ref.current.close()))),
        !image ? h('div', { className: 'pa-info', role: 'status' }, error
          ? line('原版载入失败', tag('重试', () => retry(attempt + 1))) : '正在载入原版…') :
          h('div', { className: 'pa-scroll' }, h('div', { className: 'pa-crop',
            style: { width: scale + '%', maxWidth: 75 * detail.ratio * scale / 100 + 'vh', aspectRatio: detail.ratio } },
            cropImage({ ...detail, image }))))
    }

    function Illustration({ page, row, fetchPage, expand }) {
      const ref = useRef()
      const [asset, retry] = usePageImage(ref, page.number, fetchPage)
      const { crop, kind } = row
      const label = '第 ' + page.number + ' 页' + blockLabels[kind]
      const ratio = page.aspect * crop.w / crop.h
      const detail = { label, crop, ratio, image: asset?.image }
      const title = asset?.error ? '图片加载失败，点击重试' : '放大' + label
      // Size small equations to the surrounding type. Tables and algorithms
      // tend to use finer print, so let them take more of the column.
      const width = useMemo(() => {
        const sizes = page.rows.flatMap(r => r.kind === 'body' ? (r.boxes || []).map(b => b.h) : [])
          .filter(v => v > .004 && v < .035).sort((a, b) => a - b)
        const em = sizes[Math.floor(sizes.length / 2)] || .013
        const large = ['figure', 'algorithm', 'code'].includes(kind)
        return Math.max(10, crop.w * page.aspect / em * (large ? 1.15 : 1))
      }, [page, kind, crop])
      return h('figure', { ref, className: 'pa-figure', style: { width: 'min(100%, ' + width + 'em)' } },
        btn(asset?.image ? cropImage(detail) : asset?.error ? title : '正在加载原图…',
          asset?.error ? retry : () => expand(detail),
          { className: 'pa-crop', disabled: !asset, style: { aspectRatio: ratio }, title, 'aria-label': title }))
    }

    function StructureStatus({ info }) {
      const { formats, counts, origin, notes, id } = info
      const title = formats.length ? origin + ' · ' + formats.join(' + ') : 'PDF 版面解析'
      const summary = Object.entries({ heading: '章节', equation: '公式', table: '表格', algorithm: '算法' })
        .filter(([key]) => counts[key]).map(([key, name]) => name + ' ' + counts[key]).join(' · ')
      return h('div', { className: 'pa-box' },
        line(h('strong', null, '解析来源'), h('span', { className: 'pa-badge' }, title)),
        id && muted('arXiv ' + id),
        summary && h('div', null, summary),
        notes.length > 0 && muted(notes.join('。') + '。'),
        summary && muted('只在对应位置补充源文件内容，未匹配处保留 PDF。请对照原图核对数值与符号。'))
    }

    function Structured({ row, children, view, math, query, captionQuery }) {
      const { kind, text, cells, num, format, stacked } = row.structured
      const [copied, setCopied] = useState('')
      const copy = async () => {
        try { await navigator.clipboard.writeText(text); setCopied('已复制') }
        catch { setCopied('请选中文本复制') }
      }
      const label = kind === 'table' ? '表格' : blockLabels[kind]
      const equation = kind === 'equation'
      // The searchable table source is TSV. Tabs and newlines each occupy one offset.
      let offset = 0
      function tableCell(cell, key) {
        const result = h('td', { key }, highlighted(cell, query, offset))
        offset += cell.length + 1
        return result
      }
      const raw = h('pre', null, h('code', null, highlighted(text, query)))
      return h('div', { className: 'pa-technical pa-structured' },
        h('div', { className: 'pa-legend' },
          h('strong', null, label, num && ' ' + num, ' · ', format),
          tag('定位原版', view), tag(copied || (cells ? '复制表格' : equation || format === 'LaTeX' ? '复制源码' : '复制文本'), copy)),
        kind === 'algorithm' && h('div', { className: 'pa-procedure' }, highlighted(row.text.split('\n')[0], captionQuery)),
        cells ? h('div', { className: 'pa-data' }, h('table', { 'aria-label': '表格 ' + num },
          h('tbody', null, ...cells.map((line, i) => h('tr', { key: i },
            ...line.map(tableCell)))))) :
          equation && math && Object.hasOwn(math, text) ? h(Fragment, null,
            typeset(text, math, query), h('details', null, h('summary', null, '查看公式源码'), raw)) : raw,
        children && (stacked ? h(Fragment, null, muted('分式按符号和编号匹配，请对照原图核实。'), children)
          : h('details', null, h('summary', null, '对照 PDF 原图'), children)))
    }

    function Technical({ row, children, view, math, query }) {
      const [copied, setCopied] = useState('')
      const typesetMath = row.kind === 'equation' && !row.crop && math && Object.hasOwn(math, row.text)
      const copy = async () => {
        try { await navigator.clipboard.writeText(row.text); setCopied('已复制') }
        catch { setCopied('请选中文本复制') }
      }
      const source = h('pre', null, h('code', null, highlighted(row.text, query)))
      return h('div', { className: 'pa-technical' },
        h('div', { className: 'pa-legend' }, h('strong', null, blockLabels[row.kind]),
          row.crop && tag('定位原版', view), tag(copied || (typesetMath ? '复制源码' : '复制文本'), copy)),
        children, typesetMath && typeset(row.text, math, query),
        children || typesetMath ? h('details', null, h('summary', null, typesetMath ? '查看公式源码' : '查看提取文本（以原图为准）'), source) : source)
    }

    // Search among real layout positions. Large documents do not require a
    // bounding-box read for every paragraph on every mouse wheel event.
    function atHeight(items, y) {
      let l = 0, r = items.length
      while (l < r) {
        const m = (l + r) >>> 1
        if (items[m].getBoundingClientRect().top <= y) l = m + 1
        else r = m
      }
      return items[Math.max(0, l - 1)]
    }

    // Each pane may be reading a different page when synchronized scrolling
    // is off. Keep a point on its own page/paragraph in view during reflow.
    function holdPane(view, pane, guard) {
      const line = () => view.getBoundingClientRect().top + Math.min(110, view.clientHeight * .26)
      const y = line()
      const page = atHeight(view.children, y)
      const target = pane === 'text' ? atHeight(page.children, y) || page : page
      const bounds = target.getBoundingClientRect()
      const fraction = (y - bounds.top) / (bounds.height || 1)
      const left = view.scrollLeft / view.scrollWidth
      const atStart = view.scrollTop === 0
      return () => {
        const r = target.getBoundingClientRect()
        view.scrollTop = atStart ? 0 : view.scrollTop + r.top + fraction * r.height - line()
        if (pane === 'pdf') view.scrollLeft = left * view.scrollWidth
        guard.current[pane] = { top: view.scrollTop, left: view.scrollLeft }
      }
    }

    // Keep resize state here so dragging doesn't rerender the entire paper.
    function ReaderCanvas({ viewport, text, guard, reflow }) {
      const pair = !!(viewport && text)
      const panes = useRef(), handle = useRef(), drag = useRef(), restore = useRef()
      const defaults = { columns: 50, rows: 41 }
      const clamp = n => Math.max(30, Math.min(70, Math.round(n)))
      const [sizes, resize] = useState(() => {
        const saved = preference('split', {}) || {}
        const get = key => Number.isFinite(saved[key]) ? clamp(saved[key]) : defaults[key]
        return { columns: get('columns'), rows: get('rows') }
      })
      const [columns, orient] = useState(false)
      const onResize = useRef()
      useLayoutEffect(() => { onResize.current = reflow })
      const axis = columns ? 'columns' : 'rows'
      const value = sizes[axis]
      useLayoutEffect(() => {
        const grid = panes.current
        let width = grid.clientWidth
        const measure = () => {
          if (!grid.clientWidth) return
          const node = handle.current
          if (node?.clientWidth) orient(node.clientHeight > node.clientWidth)
          if (width && grid.clientWidth !== width) onResize.current()
          width = grid.clientWidth
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(grid)
        return () => observer.disconnect()
      }, [pair])
      useLayoutEffect(() => {
        restore.current?.forEach(apply => apply())
        restore.current = null
      }, [sizes])
      function anchors() {
        const node = handle.current
        return [holdPane(node.previousElementSibling, 'pdf', guard), holdPane(node.nextElementSibling, 'text', guard)]
      }
      function change(n) {
        const next = clamp(n)
        if (next === value) return
        restore.current = drag.current?.anchors || anchors()
        const result = { ...sizes, [axis]: next }
        resize(result)
        if (!drag.current) remember('split', result)
      }
      function start(e) {
        if (e.button !== 0 || !e.isPrimary) return
        const node = e.currentTarget
        const space = columns ? node.parentElement.clientWidth - node.clientWidth : node.parentElement.clientHeight - node.clientHeight
        if (space <= 0) return
        node.setPointerCapture(e.pointerId)
        node.focus({ preventScroll: true })
        drag.current = { id: e.pointerId, axis, value, space, start: columns ? e.clientX : e.clientY, anchors: anchors() }
      }
      function slide(e) {
        const d = drag.current
        if (!d || d.id !== e.pointerId || axis !== d.axis) return
        change(d.value + 100 * ((columns ? e.clientX : e.clientY) - d.start) / d.space)
      }
      function finish(e) {
        if (drag.current?.id !== e.pointerId) return
        drag.current = null
        remember('split', sizes)
      }
      function keydown(e) {
        if (e.altKey || e.metaKey || e.ctrlKey) return
        const step = e.shiftKey ? 10 : 2
        const delta = columns ? { ArrowLeft: -step, ArrowRight: step } : { ArrowUp: -step, ArrowDown: step }
        if (e.key.startsWith('Arrow')) e.stopPropagation()
        const next = { Home: 30, End: 70, Enter: defaults[axis] }[e.key] ?? value + delta[e.key]
        if (!Number.isFinite(next)) return
        e.preventDefault()
        e.stopPropagation()
        change(next)
      }
      const label = '原版 ' + value + '% · 正文 ' + (100 - value) + '%'
      return h('div', { className: 'pa-canvas' },
        h('div', { ref: panes, className: 'pa-panes' + (pair ? ' is-pair' : ''),
          style: { '--columns': sizes.columns / 100, '--rows': sizes.rows / 100 } },
          viewport, pair && h('div', {
            className: 'pa-divider', ref: handle, role: 'separator', tabIndex: 0,
            'aria-label': '调整原版和正文比例', 'aria-orientation': columns ? 'vertical' : 'horizontal',
            'aria-valuemin': 30, 'aria-valuemax': 70, 'aria-valuenow': value, 'aria-valuetext': label,
            title: '拖动或按方向键调整比例，双击或按回车复位',
            onPointerDown: start, onPointerMove: slide, onLostPointerCapture: finish,
            onDoubleClick: () => change(defaults[axis]), onKeyDown: keydown,
          }, h('span', { 'aria-hidden': true }, label)), text))
    }


    return { PaperPage, typeset, blockLabels, cropImage, paragraphCrop, Detail, Illustration, StructureStatus, Structured, Technical, atHeight, ReaderCanvas }
  },
})
