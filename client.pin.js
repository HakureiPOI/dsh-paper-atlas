window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.pin.js',
  factory(require) {
    const { createElement: h, useRef, useState, useLayoutEffect, Fragment } = require('react')
    const styles = `
    .paper-atlas .pa-pin{position:absolute;z-index:4;display:flex;flex-direction:column;min-height:0;min-width:0;border-radius:12px;border:1px solid var(--edge);background:var(--base);box-shadow:0 8px 42px #0319162b,0 1px 4px #03191615;overflow:hidden}
    .paper-atlas .pa-pin .pa-ref-head{flex-wrap:nowrap;padding:6px 8px;gap:2px}
    .paper-atlas .pa-grip{display:flex;align-items:center;min-width:0;flex:1;gap:7px;color:var(--teal);padding:4px;user-select:none;touch-action:none;cursor:move}
    .paper-atlas .pa-grip svg{flex-shrink:0}
    .paper-atlas .pa-pin .pa-ref-tabs button{max-width:150px;text-overflow:ellipsis;overflow:hidden;display:block}
    .paper-atlas .pa-pin .pa-ref-actions{padding-right:21px;gap:2px}
    .paper-atlas .pa-pin .pa-ref-actions button{padding-inline:6px}
    .paper-atlas .pa-pin.is-small .pa-ref-head{border:none}
    .paper-atlas .pa-pin .pa-resize{position:absolute;bottom:2px;right:2px;cursor:nwse-resize;touch-action:none;padding:1px;min-width:18px;min-height:18px}
    .paper-atlas .pa-pin .pa-dock{display:none}
    .paper-atlas .pa-outline~.pa-pin{z-index:2}
    @container (min-width:1100px){
      .paper-atlas .pa-pin .pa-dock{display:inline-flex}
      .paper-atlas .pa-pin.is-docked{position:relative;flex:0 0 clamp(315px,26cqi,490px);height:100%;width:auto;top:auto;left:auto;border:0;border-left:1px solid var(--edge);border-radius:0;box-shadow:none}
      .paper-atlas .pa-pin.is-docked .pa-grip{cursor:default}
      .paper-atlas .pa-pin.is-docked .pa-resize{display:none}
    }
    `
    // One panel per mounted paper. A pin is an ID, never a copy of page data.
    function usePins({ preserve, flash, closeOverlays }) {
      const [ids, list] = useState([])
      const [current, choose] = useState(null)
      const [collapsed, fold] = useState(false)
      const [docked, dock] = useState(false)
      const side = !!current && docked && !collapsed
      function pin(id) {
        if (!ids.includes(id)) {
          if (ids.length >= 4) return flash('已固定 4 项。请先关闭一项再固定新的内容。')
          list([...ids, id])
        }
        if (docked && !side) preserve()
        closeOverlays()
        choose(id)
        fold(false)
      }
      function remove() {
        const next = ids.filter(id => id !== current)
        if (side && !next.length) preserve()
        list(next)
        choose(next[Math.min(ids.indexOf(current), next.length - 1)] || null)
      }
      function reposition(adjust, byId) {
        if (!current) return
        const update = id => {
          const [number, i] = id.split('-').map(Number)
          return number + '-' + adjust({ number, i }).i
        }
        const next = [...new Set(ids.map(update))].filter(id => byId.has(id))
        list(next)
        choose(next.includes(update(current)) ? update(current) : next[0] || null)
      }
      return { pin, current, ids, choose, collapsed, side, remove, reposition,
        toggleDock() { preserve(); dock(!docked) },
        toggleFold() { if (docked) preserve(); fold(!collapsed) },
      }
    }

    const clamp = (v, low, high) => Math.min(high, Math.max(low, v))
    function bounds(width, height, box, collapsed) {
      const w = clamp(collapsed ? 260 : box.w || 408, collapsed ? 230 : 294, Math.max(1, width - 16))
      const h = clamp(collapsed ? 44 : box.h || 364, collapsed ? 44 : 220, Math.max(1, height - 16))
      return { width: w, height: h,
        left: clamp(box.x ?? width - w - 18, 8, width - w - 8),
        top: clamp(box.y ?? (collapsed ? height - h - 14 : 18), 8, height - h - 8) }
    }
    function components({ btn, icon, glyph, cards }) {
      function Panel({ api, model }) {
        const { current, collapsed, ids, side, toggleDock, toggleFold, remove, choose } = api
        const item = model.byId.get(current)
        const ref = useRef(), drag = useRef()
        const [area, size] = useState([0, 0])
        const [box, update] = useState({})
        const docked = side && area[0] >= 1100
        const rect = bounds(...area, box, collapsed)
        const floating = collapsed || box.h ? rect : { ...rect, height: 'auto', maxHeight: rect.height }
        const measured = () => ({ ...rect, height: ref.current.offsetHeight })
        useLayoutEffect(() => {
          const stage = ref.current.parentElement
          const measure = () => size([stage.clientWidth, stage.clientHeight])
          measure()
          const observer = new ResizeObserver(measure)
          observer.observe(stage)
          return () => observer.disconnect()
        }, [])
        useLayoutEffect(() => {
          ref.current.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }, [current, collapsed])
        function gesture(resize) {
          function adjust(start, dx, dy) {
            const { top, left, width, height } = start
            update(prev => resize ?
              { x: left, y: top, w: clamp(width + dx, 294, area[0] - left - 8), h: clamp(height + dy, 220, area[1] - top - 8) } :
              { ...prev, x: left + dx, y: top + dy })
          }
          return {
            onKeyDown(e) {
              if (docked || e.altKey || e.ctrlKey || e.metaKey) return
              const move = { ArrowUp: [0, -16], ArrowDown: [0, 16], ArrowLeft: [-16, 0], ArrowRight: [16, 0] }[e.key]
              if (!move) return
              e.stopPropagation()
              e.preventDefault()
              adjust(measured(), ...move)
            },
            onPointerDown(e) {
              if (docked || e.button || !e.isPrimary) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { rect: measured(), x: e.clientX, y: e.clientY, id: e.pointerId }
            },
            onPointerMove(e) {
              const d = drag.current
              if (!d || e.pointerId !== d.id) return
              adjust(d.rect, e.clientX - d.x, e.clientY - d.y)
            },
            onLostPointerCapture() { drag.current = null },
          }
        }
        const name = id => {
          const row = model.byId.get(id)
          return model.targets[id]?.label || '段落 ' + row.number + '.' + (row.i + 1)
        }
        const label = name(current)
        return h('aside', { ref, className: 'pa-pin' + (collapsed ? ' is-small' : '') + (docked ? ' is-docked' : ''),
          style: docked ? {} : floating, 'aria-label': '固定参考窗口' },
          h('div', { className: 'pa-ref-head' },
            h('div', { className: 'pa-grip', ...gesture(false), tabIndex: docked ? undefined : 0,
              title: docked ? label : '拖动或按方向键移动参考窗口' },
              glyph('pin'), h('strong', null, label), h('small', null, '第 ' + item.number + ' 页')),
            !collapsed && icon(docked ? 'float' : 'dock', docked ? '切换为浮窗' : '停靠右侧', toggleDock, { className: 'pa-icon pa-dock' }),
            icon(collapsed ? 'plus' : 'minus', collapsed ? '展开参考窗口' : '收起参考窗口', toggleFold),
            icon('close', '取消固定当前项', remove)),
          !collapsed && h(Fragment, null,
            ids.length > 1 && h('div', { className: 'pa-ref-tabs', role: 'group', 'aria-label': '已固定的内容' },
              ...ids.map(id => btn(name(id), () => choose(id), { key: id, className: 'pa-quiet',
                title: name(id) + ' · 第 ' + model.byId.get(id).number + ' 页', 'aria-pressed': id === current }))),
            h('div', { className: 'pa-ref-content', key: current }, h(cards.Body, { item, model })),
            h(cards.Actions, { item, model, pinned: true, jump: () => model.jump(current) }),
            !docked && icon('resize', '调整参考窗口大小', e => { if (e.detail === 2 || !e.detail) update({}) },
              { className: 'pa-icon pa-resize', title: '拖动或按方向键调整大小，双击或按回车复位', ...gesture(true) })))
      }
      return { Panel }
    }
    return { styles, components, usePins, bounds }
  },
})
