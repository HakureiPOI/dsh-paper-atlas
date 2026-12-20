// Position history is local to one paper. Wheel/trackpad movement only
// changes the departure point of the next explicit navigation.
window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.history.js',
  factory() {
    const same = (a, b) => a.number === b.number && a.i === b.i
    const bounded = values => values.slice(-80)
    function valid(pages, pos) {
      const page = pages.find(p => p.number === pos?.number)
      return !!page && Number.isInteger(pos.i) && pos.i >= 0 && pos.i < Math.max(1, page.rows.length)
    }
    function trail() {
      const back = [], forward = []
      let lastGroup
      const push = (stack, pos) => {
        if (stack.length >= 80) stack.shift()
        stack.push(pos)
      }
      return {
        back, forward,
        jump(from, to, group) {
          if (same(from, to) && from.mode === to.mode) return
          if (!group || lastGroup !== group) push(back, from)
          lastGroup = group
          forward.length = 0
        },
        travel(from, delta) {
          const pos = (delta < 0 ? back : forward).pop()
          if (!pos) return
          push(delta < 0 ? forward : back, from)
          lastGroup = null
          return pos
        },
      }
    }

    // Keep only coordinates and display settings in the browser, no excerpts.
    function useNavigation(React, { pages, key, preference, remember }) {
      const { useState } = React
      const [history] = useState(trail)
      const [, redraw] = useState(0)
      const [marks, setMarks] = useState(() => {
        const saved = preference(key + ':marks', [])
        return Array.isArray(saved) ? bounded(saved.filter(p => valid(pages, p))) : []
      })
      function toggle(pos) {
        const next = marks.some(m => same(m, pos)) ? marks.filter(m => !same(m, pos)) : bounded([...marks, pos])
        remember(key + ':marks', next)
        setMarks(next)
      }
      function jump(from, to, group) {
        history.jump(from, to, group)
        redraw(n => n + 1)
      }
      function travel(from, delta) {
        const pos = history.travel(from, delta)
        if (pos) redraw(n => n + 1)
        return pos
      }
      function reposition(adjust) {
        for (const stack of [history.back, history.forward]) {
          stack.splice(0, stack.length, ...stack.map(adjust).filter(p => valid(pages, p)))
        }
        const next = marks.map(adjust).filter((p, i, all) => valid(pages, p) && all.findIndex(m => same(m, p)) === i)
        remember(key + ':marks', next)
        setMarks(next)
      }
      return { marks, toggle, jump, travel, reposition, canBack: !!history.back.length, canForward: !!history.forward.length }
    }

    // Store offsets relative to a physical page or a reflowed paragraph. This
    // remains useful when the sidebar width changes between visits.
    function offsets(pos, pdf, text) {
      const result = {}
      for (const [key, view] of [['pdf', pdf], ['text', text]]) {
        if (!view?.clientHeight) continue
        const page = view.querySelector('[data-page="' + pos.number + '"]')
        const el = key === 'pdf' ? page : page?.querySelector('[data-row="' + pos.i + '"]')
        if (!el?.clientHeight) continue
        const r = el.getBoundingClientRect()
        const y = view.getBoundingClientRect().top - r.top
        if (y < -view.clientHeight || y > r.height) continue
        result[key] = y < 0 ? y / view.clientHeight : y / r.height
        if (key === 'pdf') result.left = view.scrollLeft / view.scrollWidth
      }
      return result
    }
    // Pages use column reading order. When zoomed, a row in a different
    // column can be vertically aligned but completely outside the viewport.
    function rowAt(rows, y, left, right) {
      let fallback, last
      for (const [i, row] of rows.entries()) {
        const boxes = row.crop ? [row.crop] : row.boxes || []
        const end = boxes.at(-1)
        if (!end) continue
        if (end.y + end.h >= y) fallback ??= i
        if (boxes.some(b => b.x < right && b.x + b.w > left)) {
          if (end.y + end.h >= y) return i
          last = i
        }
      }
      return last ?? fallback ?? Math.max(0, rows.length - 1)
    }
    return { valid, same, trail, useNavigation, offsets, rowAt }
  },
})
