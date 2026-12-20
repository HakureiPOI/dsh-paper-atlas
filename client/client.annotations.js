window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.annotations.js',
  factory(require) {
    const { createElement: h, useState, useLayoutEffect, useRef, Fragment } = require('react')
    const colors = {
      yellow: ['黄色', '#ffe17e'], mint: ['绿色', '#93e6bd'],
      blue: ['蓝色', '#98ceff'], pink: ['粉色', '#ffaac5'],
    }
    const styles = `
    .paper-atlas .pa-word-layer{position:absolute;inset:0;user-select:none}
    .paper-atlas .pa-word-layer span,.paper-atlas .pa-ink{position:absolute;display:block;border-radius:2px}
    .paper-atlas .pa-word-layer span{cursor:text;touch-action:none}
    .paper-atlas .pa-word-layer span:hover{outline:1px solid #047768}
    .paper-atlas .pa-word-layer .is-word{background:#208fe348}
    .paper-atlas .pa-ink{mix-blend-mode:multiply;pointer-events:none;opacity:.84}
    .paper-atlas .pa-ink.is-target,.paper-atlas .pa-mark.is-target{outline:2px solid #09806d;outline-offset:1px}
    .paper-atlas .pa-mark{color:#172e2a;border-radius:2px;box-decoration-break:clone}
    .paper-atlas .pa-word-info{position:sticky;top:10px;margin:0 9px;padding:5px 10px;width:fit-content;color:#245046;background:#e7f5ef;border-radius:6px;font-size:12px}
    .paper-atlas .pa-annotate{display:flex;align-items:center;gap:9px;padding:5px 12px;border-top:1px solid var(--edge);background:var(--touch);font-size:13px;color:var(--teal)}
    .paper-atlas .pa-annotate>span{flex:1;min-width:0;line-height:1.5}
    .paper-atlas .pa-annotate .pa-clipped{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .paper-atlas .pa-annotate button{flex-shrink:0}
    .paper-atlas dialog.pa-annotation{color:var(--ink);background:var(--base);width:min(440px,95vw);max-height:90dvh;overflow:auto;overscroll-behavior:contain;margin:auto;border:1px solid var(--edge);border-radius:12px;padding:16px 20px;box-shadow:0 10px 48px #0004}
    .paper-atlas .pa-annotation::backdrop{background:#08161570}
    .paper-atlas .pa-annotation blockquote{font:16px/1.6 var(--prose);max-height:24vh;overflow:auto;padding-left:9px;user-select:text;color:var(--ink);margin:12px 0}
    .paper-atlas .pa-annotation label{font-size:13px}
    .paper-atlas .pa-palette{display:flex;align-items:center;gap:10px;margin:14px 3px}
    .paper-atlas .pa-palette button{width:23px;height:23px;border-radius:50%;border-color:transparent;padding:0}
    .paper-atlas .pa-palette button[aria-pressed=true]{outline:2px solid var(--teal);outline-offset:2px}
    .paper-atlas .pa-annotation-list{margin:16px 0;border-block:1px solid var(--edge)}
    .paper-atlas .pa-annotation-list .pa-entry{padding:11px 0}
    .paper-atlas .pa-annotation-list blockquote{user-select:text;color:var(--ink);line-height:1.65;margin-top:2px}
    .paper-atlas .pa-annotation-list p{font:14px/1.6 system-ui}
    .paper-atlas .pa-annotation-list small{font-size:12px;color:var(--sub);margin-right:auto}
    `
    const tone = a => colors[a.color]?.[1] || colors.yellow[1]
    const position = b => ({ left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' })

    // Use the actual DOM boundaries, including nested search hits and links.
    // A translation, a multi-paragraph selection or typeset math cannot be
    // treated as verbatim source merely because its text appears elsewhere.
    function textRange(range, node, item) {
      const el = node.querySelector('[data-pa-source]')
      if (!el || !item || !el.contains(range.startContainer) || !el.contains(range.endContainer) ||
        el.textContent !== item.row.text || el.querySelector('.pa-math')) return
      const raw = range.toString(), quote = raw.trim()
      if (!quote || quote.length > 2500) return
      const prefix = range.cloneRange()
      prefix.selectNodeContents(el)
      prefix.setEnd(range.startContainer, range.startOffset)
      const start = prefix.toString().length + raw.length - raw.trimStart().length
      if (item.row.text.slice(start, start + quote.length) !== quote) return
      return { source: 'text', page: item.number, i: item.i, start, end: start + quote.length, quote }
    }

    // Preserve references and search markup by painting only the current
    // plain-text run. Overlapping annotations keep independent anchors.
    function paint(text, start, marks, target, display) {
      const end = start + text.length
      const hits = marks?.filter(a => a.textStart < end && a.textStart + a.quote.length > start)
      if (!hits?.length) return display(text, start)
      const cuts = new Set([start, end])
      for (const a of hits) {
        cuts.add(Math.max(start, a.textStart))
        cuts.add(Math.min(end, a.textStart + a.quote.length))
      }
      const sorted = [...cuts].sort((a, b) => a - b)
      return sorted.slice(1).map((right, i) => {
        const left = sorted[i]
        const covering = hits.filter(a => a.textStart <= left && a.textStart + a.quote.length >= right)
        const active = covering.find(a => a.id === target)
        const mark = active || covering.at(-1)
        const part = display(text.slice(left - start, right - start), left)
        return mark ? h('mark', { key: left, className: 'pa-mark' + (active ? ' is-target' : ''),
          title: mark.comment || undefined, style: { background: tone(mark) } }, part) : h(Fragment, { key: left }, part)
      })
    }

    function Ink({ entries, target }) {
      return entries?.flatMap(a => (a.boxes || []).map((box, i) =>
        h('span', { 'aria-hidden': true, key: a.id + '-' + i, className: 'pa-ink' + (a.id === target ? ' is-target' : ''),
          style: { ...position(box), background: tone(a) } }))) || null
    }

    // The layer exists only on mounted rasters in selection mode. Capture
    // the pointer on the page so a drag can cross gaps and line endings.
    function Words({ words, page, selection, pick }) {
      const [preview, set] = useState(null)
      const drag = useRef()
      if (!words?.length) return h('div', { className: 'pa-word-info' }, '本页没有可选文字。扫描件需要先做 OCR。')
      const span = preview || (selection?.source === 'pdf' && selection.page === page && selection)
      function begin(e) {
        const index = Number(e.target.dataset.word)
        if (e.button || !e.isPrimary || !Number.isInteger(index)) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { pointer: e.pointerId, index, last: index }
        set({ start: index, end: index + 1 })
      }
      function update(e, finish) {
        const d = drag.current
        if (!d || d.pointer !== e.pointerId) return
        const r = e.currentTarget.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
        const last = d.last
        let distance = Infinity
        for (const [i, w] of words.entries()) {
          const dx = Math.max(w.x - x, 0, x - w.x - w.w) * r.width
          const dy = Math.max(w.y - y, 0, y - w.y - w.h) * r.height
          const dist = dx * dx + dy * dy
          if (dist < distance) { distance = dist; d.last = i }
          if (!distance) break
        }
        if (!finish && last === d.last) return
        const start = Math.min(d.index, d.last), end = Math.max(d.index, d.last) + 1
        if (!finish) return set({ start, end })
        drag.current = null
        set(null)
        const quote = words.slice(start, end).map((w, i) => (i && !w.joined ? ' ' : '') + w.text).join('')
        pick({ source: 'pdf', page, start, end, quote }, words[start])
      }
      return h('div', { className: 'pa-word-layer', 'aria-hidden': true, onPointerDown: begin,
        onPointerMove: e => update(e, false), onPointerUp: e => update(e, true),
        onLostPointerCapture: () => { drag.current = null; set(null) } },
        words.map((w, i) => h('span', { key: i, 'data-word': i, style: position(w),
          className: span && i >= span.start && i < span.end ? 'is-word' : undefined })))
    }

    function components({ btn, icon, tag, line, muted }) {
      function Bar({ range, pdf, edit, list, close, flash }) {
        const copy = async () => {
          try { await navigator.clipboard.writeText(range.quote); flash('已复制原文。') }
          catch { flash('浏览器未允许复制。可打开批注，手动选择引文复制。') }
        }
        return h('div', { className: 'pa-annotate', role: 'group', 'aria-label': '划词操作' },
          range ? h('span', { className: 'pa-clipped', title: range.quote }, '第 ' + range.page + ' 页 · ' + range.quote)
            : h('span', null, pdf ? '在原版点选单词或拖选一段文字' : '在同一段原文中选择文字'),
          range && icon('copy', '复制选中原文', copy),
          range && btn('添加批注', () => edit(range), { className: 'pa-main' }),
          tag('全部批注', list), icon('close', '退出划词', close))
      }
      function Editor({ entry, save, close }) {
        const ref = useRef()
        const [color, choose] = useState(entry.color || 'yellow')
        const [comment, type] = useState(entry.comment || '')
        const [confirm, ask] = useState(false)
        const [working, wait] = useState(false)
        const [failed, fail] = useState(false)
        useLayoutEffect(() => { ref.current.showModal() }, [])
        async function submit(remove) {
          wait(true)
          const { id, revision, page, source, start, end, i, quote } = entry
          const data = id ? { id, revision, page, remove } : { page, source, start, end, i, quote }
          if (!await save({ ...data, color, comment })) { wait(false); fail(true) }
        }
        const title = entry.id ? '编辑批注' : '高亮与批注'
        return h('dialog', { className: 'pa-annotation', ref, 'aria-label': title, onClose: close,
          onCancel: e => { if (working) e.preventDefault() } },
          h('div', { className: 'pa-bar' }, h('strong', null, title + ' · 第 ' + entry.page + ' 页'),
            icon('close', '取消编辑批注', close, { disabled: working })),
          h('blockquote', { style: { borderColor: colors[color][1] } }, entry.quote),
          h('div', { className: 'pa-palette', role: 'group', 'aria-label': '高亮颜色' },
            ...Object.entries(colors).map(([key, [name, value]]) => btn(null, () => choose(key), {
              key, title: name, 'aria-label': name, 'aria-pressed': color === key, style: { background: value } }))),
          h('label', null, '批注内容', h('textarea', { placeholder: '不填写则只保存高亮', maxLength: 4000, rows: 3,
            value: comment, onChange: e => type(e.target.value) })),
          failed && h('p', { role: 'alert' }, '未能保存，请检查连接或重新打开批注。'),
          confirm ? line(btn('确认删除批注', () => submit(true), { disabled: working }), btn('取消删除', () => ask(false))) :
            h('div', { className: 'pa-bar' }, entry.id ? tag('删除批注', () => ask(true)) : muted('仅保存在当前论文中'),
              btn('保存批注', () => submit(false), { className: 'pa-main', disabled: working })))
      }
      function List({ entries, edit, jump }) {
        const [query, search] = useState('')
        if (!entries?.length) return null
        const q = query.trim().toLowerCase()
        const visible = !q ? entries : entries.filter(a =>
          [a.quote, a.comment, colors[a.color]?.[0], '第 ' + a.page + ' 页'].some(value => value?.toLowerCase().includes(q)))
        return h('details', { className: 'pa-annotation-list', open: true, 'aria-label': '全部批注' },
          h('summary', null, '划词批注 · ' + entries.length),
          (entries.length > 1 || query) && h('input', { type: 'search', 'aria-label': '筛选批注', placeholder: '按引文、批注、页码或颜色筛选',
            value: query, maxLength: 200, onChange: e => search(e.target.value) }),
          !visible.length && muted('没有符合条件的批注。'),
          visible.map(a => h('div', { key: a.id, className: 'pa-entry' },
            h('blockquote', { style: { borderColor: tone(a) } }, a.quote),
            a.comment && h('p', null, a.comment),
            h('div', { className: 'pa-bar' }, h('small', null, colors[a.color]?.[0] + ' · 第 ' + a.page + ' 页'),
              tag(a.source === 'pdf' ? '定位原版' : '定位正文', () => jump(a)), tag('编辑批注', () => edit(a))))))
      }
      return { Bar, Editor, List }
    }
    return { styles, components, textRange, paint, Ink, Words }
  },
})
