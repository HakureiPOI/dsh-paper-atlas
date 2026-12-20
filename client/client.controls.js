window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.controls.js',
  factory(require) {
    const { createElement: h, useLayoutEffect, useRef, Fragment } = require('react')

    const btn = (label, onClick, extra) => h('button', { type: 'button', onClick, ...extra }, label)
    const line = (...items) => h('div', { className: 'pa-row' }, ...items)
    const muted = text => h('div', { className: 'pa-muted' }, text)
    const tick = (text, checked, change) => h('label', { className: 'pa-check' },
      h('input', { type: 'checkbox', checked, onChange: e => change(e.target.checked) }), text)
    const tag = (text, onClick) => btn(text, onClick, { className: 'pa-link' })
    const tabs = (values, current, change) => h('nav', null, ...Object.entries(values).map(([key, title]) =>
      btn(title, () => change(key), { key, 'aria-pressed': current === key })))

    function BookIcon() {
      return h('svg', { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l3 1M6 13l3 1M18 9l-3 1' }))
    }

    async function api(session, input, signal) {
      const response = await fetch(new URL('paper-atlas/v1', document.baseURI), {
        method: 'POST', signal, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, session }),
      })
      if (response.ok && input.action === 'pdf' && response.headers.get('content-type')?.includes('application/pdf')) return response.blob()
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('未连接 Paper Atlas，请检查 Web 插件是否已生效。')
      const value = await response.json()
      if (!response.ok) throw new Error(value.error || '连接失败。')
      return value
    }

    const paths = {
      back: 'M21 12H3m8-8-8 8 8 8', forward: 'M3 12h18m-8-8 8 8-8 8',
      annotate: 'M4 15L15 4l5 5L9 20H4zM12 7l5 5M3 21h18',
      bookmark: 'M6 3h12v18l-6-4-6 4z',
      translation: 'M3 5h11M8 3v2m4 0c-1 6-5 10-9 11m2-8 5 6m1 7 5-12 5 12m-8-4h6',
      gallery: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
      pin: 'M14 3l7 7-4 1-4 4-1 5-8-8 5-1 4-4zM8 16l-6 6',
      dock: 'M3 4h18v16H3zM13 4v16m3-12h2m-2 4h2',
      float: 'M3 7V4h18v16h-3M3 11h11v9H3z',
      resize: 'M13 20l7-7M7 20L20 7',
      keyboard: 'M2 5h20v14H2zM5 9h.2M9.5 9h.2M14 9h.2M18.5 9h.2M5 12h.2M9.5 12h.2M14 12h.2M18.5 12h.2M8 15h8',
      copy: 'M8 8h12v13H8zM15 5V3H3v13h2',
      list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
      link: 'M10 14l4-4m-7 1-2 2a4 4 0 0 0 6 6l2-2m-2-10 2-2a4 4 0 0 1 6 6l-2 2',
      prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', minus: 'M5 12h14', plus: 'M12 5v14M5 12h14',
      focus: 'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
      exit: 'M4 8h4V4m12 4h-4V4M8 20v-4H4m12 4v-4h4',
      quiet: 'M3 4h18M3 20h18M7 9h10M7 12h10M7 15h6',
      chrome: 'M3 4h18v16H3zM3 9h18M3 15h18',
      settings: 'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m4 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      terms: 'M5 3h15v15H6a2 2 0 0 0 0 4h14M4 20V5a2 2 0 0 1 2-2m3 11 3-8 3 8m-5-2h4',
      find: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
      note: 'M5 4h11l3 3v13H5zM8 10h7m-7 4h5',
      ask: 'M4 5h16v12H9l-5 4V5zm5 5.9h.1m3 0h.1m3 0h.1',
      close: 'M6 6l12 12M18 6 6 18', save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
      more: 'M5 12h.3m6.7 0h.3m6.7 0h.3',
      open: 'M3 7V4h7l2 3h9v13H3zM3 11h18',
    }
    const glyph = key => h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[key] }))
    const icon = (name, title, onClick, extra = {}) => btn(glyph(name), onClick,
      { className: 'pa-icon', title, 'aria-label': title, ...extra })
    const actions = (...children) => h('div', { className: 'pa-actions' }, ...children)

    function ReaderTools({ close, groups, zoom }) {
      const ref = useRef()
      useLayoutEffect(() => { ref.current.showModal() }, [])
      return h('dialog', { ref, className: 'pa-keys pa-tools', 'aria-label': '阅读工具', onClose: close,
        onClick: e => { if (e.target === ref.current) ref.current.close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, '阅读工具'), icon('close', '关闭阅读工具', () => ref.current.close())),
        h('section', null,
          ...groups.map(([title, ...items]) => h(Fragment, { key: title },
            muted(title),
            h('div', { className: 'pa-tool-grid', role: 'group', 'aria-label': title },
              ...items.filter(Boolean).map(([key, label, run]) =>
                btn(h(Fragment, null, glyph(key), label), () => {
                  ref.current.close()
                  run()
                }, { key: label }))))),
          zoom && h('div', { className: 'pa-bar' }, muted('原版缩放'), zoom)))
    }

    function ReaderKeys({ commands, enabled, change, close }) {
      const ref = useRef()
      useLayoutEffect(() => { ref.current.showModal() }, [])
      const row = (name, ...keys) => h(Fragment, { key: name }, h('dt', null, name),
        h('dd', null, ...keys.map(key => h('kbd', { key }, key))))
      return h('dialog', { ref, className: 'pa-keys', 'aria-label': '阅读快捷键', onClose: close,
        onClick: e => { if (e.target === ref.current) ref.current.close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, glyph('keyboard'), '阅读快捷键'),
          icon('close', '关闭快捷键说明', () => ref.current.close())),
        h('section', null,
          tick('启用单键快捷键', enabled, change),
          muted('在原文区内聚焦，或进入专注阅读后使用。输入文字时暂停。'),
          h('dl', { 'aria-disabled': !enabled },
            ...Object.entries(commands).map(([key, [name]]) => row(name, key.toUpperCase()))),
          h('dl', null, row('原文翻页', '←', '→'), row('阅读历史', 'Alt', '← / →'), row('逐层关闭', 'Esc'))))
    }

    const choices = (name, labels, active, pick) => h('div', { className: 'pa-cluster', role: 'group', 'aria-label': name },
      ...Object.entries(labels).map(([key, label]) => btn(label, () => pick(key), { key, 'aria-pressed': key === active })))
    const condensed = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    function preference(key, fallback) {
      try { return JSON.parse(localStorage.getItem('paper-atlas:' + key)) ?? fallback } catch { return fallback }
    }
    function remember(key, value) {
      try { localStorage.setItem('paper-atlas:' + key, JSON.stringify(value)) } catch {}
    }
    const typeOptions = {
      face: { serif: '衬线', sans: '无衬线' },
      leading: { tight: '紧凑', normal: '标准', loose: '舒展' },
      gap: { small: '小', normal: '中', large: '大' },
      measure: { narrow: '窄', normal: '适中', full: '满栏' },
    }
    const defaultType = { face: 'serif', leading: 'normal', gap: 'normal', measure: 'normal' }
    function readType() {
      const saved = preference('typography', {}) || {}
      const result = { ...defaultType }
      for (const key of Object.keys(typeOptions)) {
        if (typeof saved[key] === 'string' && Object.hasOwn(typeOptions[key], saved[key])) result[key] = saved[key]
      }
      return result
    }
    function TypePanel({ format, size, change, warm, setWarm, download, editLayout, close }) {
      const field = (label, control) => h('div', { className: 'pa-type-field' }, label, control)
      const option = (label, key) => field(label, choices(label, typeOptions[key], format[key],
        value => change({ ...format, [key]: value }, size)))
      return h('section', { className: 'pa-type', 'aria-label': '阅读设置' },
        h('div', { className: 'pa-bar' }, h('strong', null, '正文排版'),
          actions(editLayout && btn('版面纠错', editLayout, { className: 'pa-quiet' }),
            download && btn('下载原 PDF', download, { className: 'pa-quiet' }),
            btn('重置排版', () => change(defaultType, 18), { className: 'pa-quiet', title: '恢复默认字号与排版，保留背景' }),
            icon('close', '关闭阅读设置', close))),
        h('div', { className: 'pa-type-grid' },
          field('字号', actions(icon('minus', '缩小字号', () => change(format, size - 1), { disabled: size <= 14 }),
            h('span', { className: 'pa-level' }, size + 'px'),
            icon('plus', '放大字号', () => change(format, size + 1), { disabled: size >= 28 }))),
          option('字体', 'face'), option('行距', 'leading'), option('段距', 'gap'), option('行宽', 'measure'),
          field('背景', choices('背景', { normal: '默认', warm: '暖纸' }, warm ? 'warm' : 'normal', v => setWarm(v === 'warm')))))
    }
    function saveFile(blob, filename) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = filename.replace(/[\\/:*?"<>|]/g, '-')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }

    return { btn, line, muted, tick, tag, tabs, BookIcon, api, glyph, icon, actions, ReaderTools, ReaderKeys, choices, condensed, preference, remember, readType, TypePanel, saveFile }
  },
})
