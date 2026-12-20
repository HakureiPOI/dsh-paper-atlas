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
    .paper-atlas .pa-fold-tools{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;margin:7px 0 -4px}
    .paper-atlas .pa-toc-row{display:flex;align-items:baseline;gap:2px}
    .paper-atlas .pa-toc-row button.pa-toc-item{flex:1;min-width:0;padding-left:5px;gap:5px}
    .paper-atlas .pa-toc-row .pa-toc-item:first-child{margin-left:26px}
    .paper-atlas .pa-toc-row .pa-fold{align-self:flex-start;margin-top:3px}
    .paper-atlas .pa-para.has-fold{display:grid;grid-template-columns:24px minmax(0,1fr);column-gap:5px}
    .paper-atlas .pa-para.has-fold .pa-translation{grid-column:2}
    .paper-atlas .pa-para.has-fold .pa-fold{align-self:start;margin-top:.13em}
    .paper-atlas .pa-para.has-fold.level-3 .pa-fold{margin-top:0}
    .paper-atlas button.pa-fold{width:24px;min-width:24px;min-height:25px;padding:3px}
    .paper-atlas .pa-fold[aria-expanded=true] svg{transform:rotate(90deg)}
    .paper-atlas .pa-fold[aria-expanded=false]{background:var(--touch);color:var(--teal)}
    `
    const titles = { outline: '大纲', visual: '图表', math: '公式', algorithm: '算法', marks: '书签' }
    const groups = { figure: 'visual', table: 'visual', equation: 'math', formal: 'math', code: 'algorithm', algorithm: 'algorithm' }
    // Use original page/row IDs throughout. A section can span columns, pages
    // (even pages with no extracted rows) and several translated batches.
    function sectionTree(pages) {
      const parents = new Map(), branches = new Set(), subsections = new Set()
      let path = [], count = 0
      for (const page of pages) {
        for (let i = 0; i < Math.max(page.rows.length, 1); i++) {
          const row = page.rows[i], id = page.number + '-' + i
          const heading = row?.kind === 'heading', level = row?.level || 1
          if (row?.kind === 'title') path = []
          if (heading) path = path.filter(parent => parent.level < level)
          if (path.length) {
            parents.set(id, path)
            const owner = path.at(-1)
            branches.add(owner.id)
            if (owner.level > 1) subsections.add(owner.id)
          }
          if (heading) {
            count++
            path = [...path, { id, level, number: page.number, i }]
          }
        }
      }
      return {
        count, branches, subsections,
        restore(ids) { return new Set(Array.isArray(ids) ? ids.filter(id => branches.has(id)) : []) },
        cover(id, folded) { return folded.size ? parents.get(id)?.find(p => folded.has(p.id)) : undefined },
        reveal(id, folded) {
          if (!folded.has(id) && !this.cover(id, folded)) return folded
          const next = new Set(folded)
          for (const parent of parents.get(id) || []) next.delete(parent.id)
          next.delete(id)
          return next
        },
      }
    }
    function components({ btn, icon, cards, muted }) {
      function Navigator({ rail, model, outline, marks, category, choose, counts, close, folding }) {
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
          return [model.targets[item.id].label, item.row.text, item.row.structured?.text, caption.row.text, caption.pair?.zh, caption.pair?.en]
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
            category === 'outline' && folding.tree.branches.size > 0 && h('div', { className: 'pa-fold-tools' },
              btn('全部折叠', () => folding.set(folding.tree.branches), { className: 'pa-quiet',
                disabled: folding.ids.size === folding.tree.branches.size }),
              folding.tree.subsections.size > 0 && btn('折叠小节', () => folding.set(folding.tree.subsections),
                { className: 'pa-quiet', title: '展开一级章节，收起二、三级小节' }),
              btn('全部展开', () => folding.set(new Set()), { className: 'pa-quiet', disabled: !folding.ids.size })),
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
    return { styles, components, sectionTree }
  },
})
