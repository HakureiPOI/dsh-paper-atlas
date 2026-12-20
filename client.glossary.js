window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.glossary.js',
  factory(require) {
    const { createElement: h, useState, useLayoutEffect, useRef } = require('react')
    const styles = `
    .paper-atlas .pa-terms{margin:auto;inset:0;color:var(--ink);background:var(--base);padding:0;width:min(94vw,620px);max-height:88dvh;border:1px solid var(--edge);border-radius:15px;box-shadow:0 18px 85px #03252035}
    .paper-atlas .pa-terms[open]{display:flex;flex-direction:column}
    .paper-atlas .pa-terms::backdrop{background:#071d2059}
    .paper-atlas .pa-terms .pa-bar{margin:0;padding:12px 18px;border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-terms-scroll{padding:14px 18px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
    .paper-atlas .pa-terms .pa-row{margin:0;gap:6px}
    .paper-atlas .pa-terms form{padding:12px;background:var(--pad);border-radius:9px;margin:0 0 12px}
    .paper-atlas .pa-terms form label{font-size:12px;flex:1 1 140px}
    .paper-atlas .pa-terms form input{min-width:0;width:100%;margin-top:4px;background:var(--base)}
    .paper-atlas .pa-terms .pa-term-tools{justify-content:space-between;margin-top:10px}
    .paper-atlas .pa-terms .pa-item{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-block:11px}
    .paper-atlas .pa-terms .pa-item>div:first-child{min-width:0;flex:1 1 155px}
    .paper-atlas .pa-terms .pa-item .pa-muted{font-size:12px}
    .paper-atlas .pa-terms .pa-term-caption{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:14px 0 3px;font-size:13px;color:var(--teal);font-weight:600}
    .paper-atlas .pa-terms .pa-term-caption input{width:46%;font-size:13px;padding:4px 9px}
    .paper-atlas .pa-terms .pa-notice{margin-bottom:0}
    `
    const blank = { en: '', zh: '' }
    function Glossary({ state, error, working, send, close, jump, ui }) {
      const { btn, icon, muted } = ui
      const dialog = useRef(), scroll = useRef(), form = useRef()
      const [draft, edit] = useState(blank)
      const [filter, search] = useState('')
      const [confirm, ask] = useState('')
      const { approved = [], suggestions = [], conflicts = 0 } = state.glossary || {}
      const running = state.translation?.status === 'running'
      const disabled = working || running
      const matches = t => [t.en, t.zh, t.expansion].some(s => s?.toLowerCase().includes(filter.trim().toLowerCase()))
      const target = { paper: state.doc.paper.id }
      useLayoutEffect(() => { dialog.current.showModal() }, [])
      function change(term) {
        ask('')
        edit({ id: term.id, revision: term.revision, en: term.en, zh: term.zh || '' })
        scroll.current.scrollTop = 0
        form.current.elements.zh.focus()
      }
      async function save(e) {
        e.preventDefault()
        if (disabled) return
        if (await send({ ...target, ...draft, action: 'save-term' })) {
          edit(blank)
          search('')
          ask('')
        }
      }
      async function remove(id) {
        if (await send({ ...target, action: 'remove-term', id, revision: confirm.revision })) {
          if (draft.id === id) edit(blank)
          ask('')
        }
      }
      function input(name, label, placeholder, maxLength) {
        return h('label', null, label, h('input', { name, placeholder, maxLength, required: true,
          value: draft[name], onChange: e => edit({ ...draft, [name]: e.target.value }) }))
      }
      const row = (...children) => h('div', { className: 'pa-row' }, ...children)
      const cancel = () => btn('取消', () => ask(''))
      function entry(t) {
        const detail = t.id ? t.count + ' 处匹配' + (t.missing ? ' · ' + t.missing + ' 段待更新' : '') :
          t.learned ? '译文中发现' : t.expansion || (t.zh ? '原文中发现' : '出现 ' + t.count + ' 次')
        return h('div', { className: 'pa-item', key: t.id || t.en },
          h('div', { title: t.example }, h('strong', null, t.en), t.zh && ' · ' + t.zh,
            muted(h('span', null, detail, t.page && ' · ', t.page && btn('第 ' + t.page + ' 页',
              () => { dialog.current.close(); jump(t.page, t.quote || t.en) }, { className: 'pa-link' })))),
          t.id && confirm.id === t.id ? row(cancel(), btn('确认移除', () => remove(t.id), { disabled })) :
            row(btn(t.id ? '编辑' : '选用', () => change(t), { disabled }),
              t.id && btn('移除', () => ask(t), { className: 'pa-quiet', disabled })))
      }
      return h('dialog', { ref: dialog, className: 'pa-terms', 'aria-label': '术语管理', onClose: close },
        h('div', { className: 'pa-bar' }, h('strong', null, '术语管理'), icon('close', '关闭术语管理', () => dialog.current.close())),
        h('div', { className: 'pa-terms-scroll', ref: scroll },
          h('form', { ref: form, onSubmit: save },
            row(input('en', '英文术语', '如 LoRA', 80), input('zh', '中文译法', '如 低秩适配', 48)),
            h('div', { className: 'pa-row pa-term-tools' },
              muted('仅用于本文，保存后用于新译文。'),
              row((draft.id || draft.en || draft.zh) && btn('取消', () => edit(blank)),
                h('button', { className: 'pa-main', disabled: disabled || !draft.en.trim() || !draft.zh.trim(), type: 'submit' },
                  draft.id ? '保存修改' : '指定译法')))),
          error && h('div', { role: 'alert', className: 'pa-notice pa-warn' }, error),
          running ? row(muted(state.translation.refreshTerms ? '正在更新相关译文…' : '翻译进行中，暂停后可以编辑。'),
            btn('暂停翻译', () => send({ ...target, action: 'pause-translation' }), { disabled: working })) :
            !!conflicts && h('div', { className: 'pa-notice' },
              row(conflicts + ' 段已有译文未使用指定译法。', confirm === 'apply' ?
                row(cancel(), btn('确认更新', () => {
                  ask('')
                  send({ ...target, action: 'translate-article', refreshTerms: true })
                }, { disabled: !state.ai || disabled })) :
                btn('更新相关译文', () => ask('apply'), { disabled: !state.ai || disabled })),
              !state.ai ? muted('请先在伴读设置中开启会话模型。') :
                confirm === 'apply' && muted('仅重译受影响的段落，可能产生模型费用。全部成功后替换旧译文。'),
              state.translation?.refreshTerms && state.translation.error),
          h('div', { className: 'pa-term-caption' }, '已指定 · ' + approved.length + ' / 80',
            h('input', { type: 'search', value: filter, 'aria-label': '筛选术语', placeholder: '筛选术语',
              onChange: e => search(e.target.value) })),
          ...approved.filter(matches).map(entry),
          !approved.some(matches) && muted(filter ? '未找到匹配的词条。' : '可以手动添加，也可以从下方选用。'),
          h('div', { className: 'pa-term-caption' }, '候选术语 · ' + suggestions.length),
          muted('从原文和已有译文提取。候选词需确认后生效。'),
          ...suggestions.filter(matches).map(entry)))
    }
    return { styles, Glossary }
  },
})
