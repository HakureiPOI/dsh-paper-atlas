window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.layout.js',
  factory(require) {
    const { createElement: h, useState, useRef, useEffect, useLayoutEffect, Fragment } = require('react')
    const styles = `
    .paper-atlas dialog.pa-correct{width:min(1160px,96vw);max-width:100%;height:min(940px,94dvh);max-height:100%;margin:auto;padding:0;border:0;border-radius:14px;overflow:hidden;color:var(--ink);background:var(--base);box-shadow:0 12px 68px #07171650;font:14px/1.6 system-ui}
    .paper-atlas .pa-correct[open]{display:flex;flex-direction:column}
    .paper-atlas .pa-correct::backdrop{background:#0f232b70}
    .paper-atlas .pa-correct .pa-bar{padding:10px 16px;border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-correct .pa-bar strong{font-size:16px}
    .paper-atlas .pa-correct .pa-bar select{width:auto;padding:5px 8px;margin:0 0 0 8px;font-size:13px}
    .paper-atlas .pa-correct-grid{display:grid;grid-template-columns:minmax(0,1fr) clamp(320px,34%,400px);min-height:0;flex:1}
    .paper-atlas .pa-correct-view{display:flex;flex-direction:column;min-height:0;background:var(--pad)}
    .paper-atlas .pa-correct-view .pa-bar{padding:5px 14px;border:0;color:var(--sub);font-size:12px}
    .paper-atlas .pa-correct-scroll,.paper-atlas .pa-correct-form{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
    .paper-atlas .pa-correct-scroll{padding:0 12px 12px;flex:1;container-type:size}
    .paper-atlas .pa-correct-sheet{position:relative;background:white;margin:auto;touch-action:none;user-select:none;cursor:crosshair;overflow:hidden;box-shadow:0 2px 12px #03182717}
    .paper-atlas .pa-correct-sheet img{display:block;width:100%;height:auto;pointer-events:none}
    .paper-atlas .pa-correct-sheet span{position:absolute}
    .paper-atlas .pa-correct-hit:hover{background:#3873a01c}
    .paper-atlas .pa-correct-hit.is-active{background:#10b89222;outline:1px solid #00785c80}
    .paper-atlas .pa-correct-box{pointer-events:none;outline:2px solid #e66713;box-shadow:0 0 0 150vmax #0b272a3b}
    .paper-atlas .pa-correct-box i{pointer-events:auto;position:absolute;width:13px;height:13px;border-radius:50%;background:#fff;border:3px solid #cf5408;transform:translate(-50%,-50%)}
    .paper-atlas .pa-correct-form{border-left:1px solid var(--edge);padding:18px}
    .paper-atlas .pa-correct-form fieldset{padding:0;border:0;margin:0;min-width:0}
    .paper-atlas .pa-correct-form section{margin-top:16px;padding-top:16px;border-top:1px solid var(--edge)}
    .paper-atlas .pa-correct-form .pa-actions{flex-wrap:wrap;margin-top:10px}
    .paper-atlas .pa-correct-form .pa-actions select{flex:1;margin:0;padding:6px 8px;font-size:13px}
    .paper-atlas .pa-correct-form textarea{display:block;font:16px/1.55 var(--prose);height:clamp(94px,18vh,185px);resize:vertical;cursor:text}
    .paper-atlas .pa-correct-form details{margin-top:10px;font-size:13px}
    .paper-atlas .pa-correct-form summary{cursor:pointer;color:var(--teal)}
    .paper-atlas .pa-correct-fields{display:grid;grid-template-columns:1fr 1fr;gap:0 10px;margin-top:8px}
    .paper-atlas .pa-correct-form .pa-crop{position:relative;overflow:hidden;margin:10px auto}
    .paper-atlas .pa-correct-preview{padding:10px 12px;margin:8px 0;background:var(--touch);max-height:190px;overflow:auto;border-radius:8px;white-space:pre-line}
    @media(max-width:760px){
      .paper-atlas .pa-correct-grid{grid-template-columns:1fr;grid-template-rows:44% minmax(0,1fr)}
      .paper-atlas .pa-correct .pa-bar{padding:5px 10px;gap:4px}
      .paper-atlas .pa-correct .pa-bar strong{font-size:14px}
      .paper-atlas .pa-correct .pa-bar select{margin:0}
      .paper-atlas .pa-correct-form{padding:12px;border:0}
      .paper-atlas .pa-correct-form textarea{height:105px}
    }
    `
    const names = { body: '正文', title: '论文标题', h1: '一级标题', h2: '二级标题', h3: '三级标题', caption: '图表说明',
      meta: '作者信息', figure: '图表', algorithm: '算法', code: '代码', equation: '公式', formal: '形式化语言' }
    const operations = { split: '拆分', merge: '合并', replace: '替换', crop: '裁图', role: '类型修改', undo: '撤销' }
    const type = row => row.kind === 'heading' ? 'h' + (row.level || 1) : row.kind
    const label = (r, i) => i + 1 + ' · ' + names[type(r)] + (r.text ? '　' + r.text.slice(0, 36) : '')
    const clamp = n => Math.min(1, Math.max(0, n))
    const pct = n => n * 100 + '%'
    const style = b => ({ left: pct(b.x), top: pct(b.y), width: pct(b.w), height: pct(b.h) })

    function bounds(boxes) {
      const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y))
      return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y }
    }
    function point(e) {
      const b = e.currentTarget.getBoundingClientRect()
      return { x: clamp((e.clientX - b.left) / b.width), y: clamp((e.clientY - b.top) / b.height) }
    }
    function Sheet({ page, index, asset, zoom, select, rect, draw, busy, pan }) {
      const drag = useRef(), canvas = useRef()
      useLayoutEffect(() => {
        const el = canvas.current, row = page.rows[index]
        if (!el || !row || zoom <= 100) return
        const box = bounds(row.boxes)
        const view = el.parentElement
        view.scrollLeft = el.clientWidth * (box.x + box.w / 2) - view.clientWidth / 2
        view.scrollTop = el.clientHeight * (box.y + box.h / 2) - view.clientHeight / 2
      }, [asset, zoom, index])
      if (!asset?.image) return h('div', { className: 'pa-muted' }, asset?.error || '正在载入原版…')
      const ratio = asset.width / asset.height
      const start = e => {
        if (busy || pan || e.button || !e.isPrimary) return
        const corner = e.target.dataset.corner
        const from = corner ? { x: rect.x + (corner.includes('l') ? rect.w : 0), y: rect.y + (corner.includes('t') ? rect.h : 0) } : point(e)
        drag.current = { from, pointer: e.pointerId, index: e.target.dataset.index, previous: rect,
          start: corner ? null : [e.clientX, e.clientY] }
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const move = e => {
        const d = drag.current
        if (!d || d.pointer !== e.pointerId) return
        if (d.start && Math.hypot(e.clientX - d.start[0], e.clientY - d.start[1]) < 4) return
        const { x, y } = point(e)
        const w = Math.abs(x - d.from.x), h = Math.abs(y - d.from.y)
        if (w < .002 || h < .002) return
        d.moved = true
        draw({ x: Math.min(d.from.x, x), y: Math.min(d.from.y, y), w, h })
      }
      const end = e => {
        const d = drag.current
        if (!d || d.pointer !== e.pointerId) return
        drag.current = null
        if (e.type === 'pointercancel') draw(d.previous)
        else if (!d.moved && d.index != null) select(Number(d.index))
      }
      return h('div', { className: 'pa-correct-sheet', ref: canvas,
        style: { width: 'min(' + zoom + '%, ' + ratio * zoom + 'cqh)', touchAction: pan ? 'auto' : 'none', cursor: pan ? 'auto' : 'crosshair' },
        onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end,
        onLostPointerCapture: () => { drag.current = null } },
        h('img', { src: asset.image, draggable: false, alt: '纠错原版第 ' + page.number + ' 页' }),
        ...page.rows.flatMap((row, i) => (row.boxes || []).map((b, j) =>
          h('span', { key: i + '-' + j, title: label(row, i), 'data-index': i, style: style(b),
            className: 'pa-correct-hit' + (i === index && !rect ? ' is-active' : '') }))),
        rect && h('span', { className: 'pa-correct-box', style: style(rect) },
          ...['tl', 'tr', 'bl', 'br'].map(c => h('i', { key: c, 'data-corner': c, style: {
            top: c[0] === 't' ? 0 : '100%', left: c[1] === 'l' ? 0 : '100%', cursor: ['tl', 'br'].includes(c) ? 'nwse-resize' : 'nesw-resize' } }))))
    }

    function components({ btn, icon, muted, actions, api, cropImage }) {
      function Paragraph({ row, next, save, draw }) {
        const [role, change] = useState(type(row))
        const [at, setAt] = useState(0)
        const valid = row.text.slice(0, at).trim() && row.text.slice(at).trim()
        const heading = /^h[123]$/.test(role)
        const locate = e => setAt(e.currentTarget.selectionStart)
        // Some browsers scroll a read-only field without moving its caret.
        function step(e) {
          if (!['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(e.key) || e.altKey || e.shiftKey) return
          e.preventDefault()
          const field = e.currentTarget
          const granularity = e.ctrlKey || e.metaKey ? 'word' : 'grapheme'
          const parts = [...new Intl.Segmenter(undefined, { granularity }).segment(row.text)]
          const pos = field.selectionStart
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? row.text.length :
            e.key === 'ArrowLeft' ? parts.findLast(p => p.index < pos)?.index ?? 0 :
              parts.find(p => p.index > pos)?.index ?? row.text.length
          field.setSelectionRange(next, next)
          setAt(next)
        }
        return h(Fragment, null,
          h('strong', null, '段落类型'),
          actions(h('select', { 'aria-label': '段落类型', value: role, onChange: e => change(e.target.value) },
            ...['body', 'title', 'h1', 'h2', 'h3', 'caption', 'meta'].map(key => h('option', { key, value: key }, names[key]))),
            btn('应用类型', () => save('role', heading ? { kind: 'heading', level: Number(role[1]) } : { kind: role }),
              { disabled: role === type(row), className: 'pa-main' })),
          h('section', null, h('strong', null, '拆分与合并'),
            muted('在原文中点击或用方向键定位拆分点。'),
            h('textarea', { readOnly: true, value: row.text, 'aria-label': '原文拆分位置',
              onKeyDown: step, onClick: locate, onSelect: locate }),
            actions(btn('从光标拆分', () => save('split', { at }), { disabled: !valid }),
              valid && muted('后段设为正文')),
            valid && h('div', { className: 'pa-correct-preview' },
              row.text.slice(Math.max(0, at - 28), at), h('strong', null, ' ┃ '), row.text.slice(at, at + 28)),
            next && !next.crop && h('div', null,
              actions(btn('与下段合并', () => save('merge'))),
              muted('保留当前类型。下段为「' + next.text.slice(0, 42) + (next.text.length > 42 ? '…' : '') + '」'))),
          h('section', null, h('strong', null, '框选原文'),
            muted('在原版上拖出矩形，预览框内文字后可替换当前段落。'),
            actions(btn('调整提取范围', () => draw(bounds(row.boxes))))))
      }

      function Region({ asset, row, rect, draw, preview, extract, save }) {
        const ratio = rect.w / rect.h * (asset?.width || 1) / (asset?.height || 1)
        const valid = rect.w >= .002 && rect.h >= .002 && rect.x + rect.w <= 1.000001 && rect.y + rect.h <= 1.000001
        const crop = !!row.crop
        const changed = crop && ['x', 'y', 'w', 'h'].some(key => rect[key] !== row.crop[key])
        return h(Fragment, null,
          h('strong', null, crop ? '调整图片边界' : '框选原文'),
          muted('拖动橙框四角微调，或在原版上重新框选。'),
          crop && asset?.image && valid && h('div', { className: 'pa-crop', style: { aspectRatio: ratio, maxWidth: ratio * 210 + 'px' } },
            cropImage({ image: asset.image, crop: rect, label: '裁图预览' })),
          !crop && h(Fragment, null,
            muted('当前段落'), h('div', { className: 'pa-correct-preview' }, row.text),
            preview && h(Fragment, null, muted('提取结果'), h('div', { className: 'pa-correct-preview', role: 'status' }, preview.text))),
          h('details', null, h('summary', null, '微调选区（占页面的百分比）'),
            h('div', { className: 'pa-correct-fields' },
              ...Object.entries({ x: '左边距', y: '上边距', w: '宽度', h: '高度' }).map(([key, title]) => h('label', { key }, title,
                h('input', { type: 'number', min: 0, max: 100, step: .1, value: Number((rect[key] * 100).toFixed(3)),
                  onChange: e => draw({ ...rect, [key]: clamp(Number(e.target.value) / 100) }) }))))),
          !valid && muted('请检查选区大小和边距，避免超出页面。'),
          actions(crop ? btn('保存图片边界', () => save('crop', { rect }), { className: 'pa-main', disabled: !valid || !changed || !asset?.image }) :
            preview ? btn('替换当前段落', () => save('replace', { preview: preview.text, rect }), { className: 'pa-main' }) :
              btn('预览框内文字', extract, { className: 'pa-main', disabled: !valid }),
            btn(crop ? '重置选框' : '取消框选', () => draw(row.crop || null), { disabled: crop && !changed })),
          crop && row.text && muted('只调整原图，不改提取文本。'))
      }

      function Workspace({ page, index, asset, zoom, magnify, select, save, request, session, busy, process, report, running }) {
        const row = page.rows[index]
        const [rect, change] = useState(row?.crop || null)
        const [preview, show] = useState(null)
        const [panning, togglePan] = useState(false)
        const pan = zoom > 100 && panning
        const draw = area => { change(area); show(null); report('') }
        async function extract() {
          process(true)
          report('')
          try { show(await api(session, { action: 'layout-preview', ...request, rect })) }
          catch (e) { report(e.message) }
          finally { process(false) }
        }
        return h('div', { className: 'pa-correct-grid' },
          h('div', { className: 'pa-correct-view' },
            h('div', { className: 'pa-bar' }, pan ? '滑动查看原版' : '单击换段 · 拖动框选',
              actions(zoom > 100 && btn(pan ? '返回框选' : '滑动浏览', () => togglePan(!pan), { className: 'pa-quiet' }),
                icon('minus', '缩小纠错原版', () => magnify(zoom - 25), { disabled: zoom <= 100 }),
                btn(zoom + '%', () => magnify(100), { className: 'pa-quiet', title: '适应窗口' }),
                icon('plus', '放大纠错原版', () => magnify(zoom + 25), { disabled: zoom >= 300 }))),
            h('div', { className: 'pa-correct-scroll' }, h(Sheet, { page, index, asset, zoom, select, rect, draw, busy, pan }))),
          h('div', { className: 'pa-correct-form' },
            !row ? muted('此页没有可纠错的段落或原图。') : h('fieldset', { disabled: busy },
              h('strong', null, '段落或原图'),
              h('select', { 'aria-label': '段落或原图', value: index, onChange: e => select(+e.target.value) },
                ...page.rows.map((r, i) => h('option', { key: i, value: i }, label(r, i)))),
              running && h('div', { className: 'pa-notice' }, '请返回阅读器暂停翻译后再修改。'),
              h('fieldset', { disabled: running },
                h('section', null, rect ? h(Region, { asset, row, rect, draw, preview, extract, save }) :
                  h(Paragraph, { row, next: page.rows[index + 1], save, draw }))),
              h('section', null, muted('修改仅保存在当前论文中。原 PDF 和笔记不变。文字改动会清除对应译文，可稍后继续翻译。')))))
      }

      function Editor({ doc, target, pick, session, send, fetchPage, running, close }) {
        const ref = useRef()
        const [asset, set] = useState(null)
        const [zoom, magnify] = useState(100)
        const [busy, process] = useState(false)
        const [error, report] = useState('')
        const [message, notify] = useState('')
        const { pages, edit } = doc.layout
        const page = pages.find(p => p.number === target.number)
        const index = page.rows[target.i] ? target.i : 0
        const request = { paper: doc.paper.id, page: page.number, index, revision: edit?.revision ?? null }
        useLayoutEffect(() => { ref.current.showModal() }, [])
        useEffect(() => {
          let active = true
          set(null)
          const load = () => fetchPage(page.number, () => active)
          // A shared request can be dropped when its first viewer scrolls away.
          load().then(image => !image && active ? load() : image).then(image => { if (active) set(image) },
            e => { if (active) set({ error: e.message }) })
          return () => { active = false }
        }, [page.number, fetchPage])
        const select = (i, number = page.number) => { report(''); notify(''); pick({ number, i }) }
        async function save(operation, params) {
          process(true)
          report('')
          notify('')
          const ok = await send({ action: 'layout-edit', ...request, operation, ...params }, report)
          if (ok) notify(operation === 'undo' ? '已撤销上次修改' : '已保存 · ' + operations[operation])
          process(false)
        }
        const undo = edit?.undo
        return h('dialog', { className: 'pa-correct', ref, 'aria-label': '版面纠错', onClose: close,
          onCancel: e => { if (busy) e.preventDefault() } },
          h('div', { className: 'pa-bar' },
            actions(h('strong', null, '版面纠错'), h('select', { disabled: busy, value: page.number, 'aria-label': '纠错页码',
              onChange: e => select(0, +e.target.value) }, ...pages.map(p => h('option', { key: p.number, value: p.number }, '第 ' + p.number + ' 页')))),
            actions(h('span', { role: 'status', className: 'pa-muted' }, busy ? '处理中…' : message),
              btn(undo ? '撤销第 ' + undo.page + ' 页' + operations[undo.operation] : '撤销', () => save('undo', { page: undo.page, index: undo.index }),
                { disabled: !undo || busy || running, 'aria-label': '撤销上次版面修改' }),
              icon('close', '关闭版面纠错', () => ref.current.close(), { disabled: busy }))),
          error && h('div', { role: 'alert', className: 'pa-notice pa-warn' }, error),
          h(Workspace, { key: [page.number, index, request.revision].join('/'), page, index, asset, zoom, magnify, select, save, request, session, busy, process, report, running }))
      }
      return { Editor }
    }

    function reposition(edit, pos) {
      if (!pos || pos.number !== edit.page || pos.i < edit.index) return pos
      const i = pos.i < edit.index + edit.removed ? edit.index : pos.i + edit.added - edit.removed
      return { ...pos, i }
    }
    return { styles, components, reposition }
  },
})
