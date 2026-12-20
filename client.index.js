window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.index.js',
  factory(require) {
    const { createElement: h, useState, useMemo, useLayoutEffect, Fragment } = require('react')
    const styles = `
    .paper-atlas .pa-outline .pa-categories{position:sticky;top:0;z-index:2;padding:8px 0;margin-bottom:7px;background:var(--base);border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-categories>.pa-bar{padding:0 3px 6px;margin:0}
    .paper-atlas .pa-categories .pa-cluster{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))}
    .paper-atlas .pa-categories .pa-cluster button{display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.4;padding:5px 0;font-size:12px}
    .paper-atlas .pa-categories small{font:11px/1.3 system-ui;color:var(--sub);font-variant-numeric:tabular-nums}
    .paper-atlas .pa-outline .pa-categories input{padding:6px 9px;margin:9px 0 1px;font-size:13px}
    .paper-atlas .pa-entry{padding:8px 3px 9px;border-bottom:1px solid var(--edge);scroll-margin-top:145px}
    .paper-atlas .pa-entry:last-child{border-bottom:0}
    .paper-atlas .pa-entry .pa-ref-head,.paper-atlas .pa-entry .pa-ref-actions{padding:0;border:none;background:none}
    .paper-atlas .pa-entry .pa-ref-content{padding:7px 0 9px;overflow:visible}
    .paper-atlas .pa-entry .pa-ref-copy{font:13px/1.55 system-ui;color:var(--sub)}
    .paper-atlas .pa-entry .pa-ref-actions{gap:1px}
    .paper-atlas .pa-entry .pa-ref-actions button{padding-inline:5px;min-width:24px}
    .paper-atlas .pa-entry .pa-ref-actions .pa-main{background:var(--touch);color:var(--teal);border:none}
    .paper-atlas .pa-entry .pa-ref-actions .pa-main:hover{background:var(--teal);color:var(--base)}
    `
    const titles = { outline: '大纲', visual: '图表', math: '公式', algorithm: '算法', marks: '书签' }
    const groups = { figure: 'visual', table: 'visual', equation: 'math', formal: 'math', code: 'algorithm', algorithm: 'algorithm' }
    function components({ btn, icon, cards, muted }) {
      function Navigator({ rail, model, outline, marks, category, choose, counts, close }) {
        const [query, search] = useState('')
        const lists = useMemo(() => {
          const result = { visual: [], math: [], algorithm: [] }
          for (const item of model.byId.values()) {
            const group = groups[model.targets[item.id]?.kind]
            if (group) result[group].push(item)
          }
          return result
        }, [model.byId, model.targets])
        const items = lists[category]
        const q = query.trim().toLowerCase()
        const rows = !items || !q ? items : items.filter(item => {
          const caption = cards.copyOf(item, model)
          return [model.targets[item.id].label, item.row.text, caption.row.text, caption.pair?.zh, caption.pair?.en]
            .some(s => s?.toLowerCase().includes(q))
        })
        useLayoutEffect(() => {
          const current = rail.current?.querySelector('[aria-current]')
          if (rail.current) rail.current.scrollTop = current ? Math.max(0, current.offsetTop - rail.current.clientHeight / 3) : 0
        }, [category, query, rail])
        return h('aside', { ref: rail, className: 'pa-outline', 'aria-label': '文章导航' },
          h('div', { className: 'pa-categories' },
            h('div', { className: 'pa-bar' }, h('strong', null, '文章导航'), icon('close', '关闭大纲', close)),
            h('div', { className: 'pa-cluster', role: 'group', 'aria-label': '导航分类' },
              ...Object.entries(titles).map(([key, text]) => btn(h(Fragment, null, text,
                h('small', null, lists[key]?.length ?? counts[key])), () => { search(''); choose(key) },
                { key, 'aria-label': text, 'aria-pressed': key === category }))),
            items && h('input', { type: 'search', value: query, maxLength: 200, onChange: e => search(e.target.value),
              'aria-label': '筛选条目', placeholder: '按编号、图注或内容筛选' })),
          category === 'marks' ? marks : category === 'outline' ? outline :
            !rows.length ? muted(q ? '没有符合条件的条目。' : '本文未识别到' + titles[category] + '。') :
            rows.map(item => h('section', { key: item.id, className: 'pa-entry', 'aria-label': model.targets[item.id].label },
              h('div', { className: 'pa-ref-head' }, h('strong', null, model.targets[item.id].label), h('small', null, '第 ' + item.number + ' 页')),
              h('div', { className: 'pa-ref-content' }, h(cards.Body, { item, model, compact: true })),
              h(cards.Actions, { item, model, jump: () => { model.jump(item.id); close() } }))))
      }
      return { Navigator }
    }
    return { styles, components }
  },
})
