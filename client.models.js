window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.models.js',
  factory(require) {
    const { createElement: h, useRef, useState, useLayoutEffect, Fragment } = require('react')
    const styles = `
      .paper-atlas dialog.pa-model{max-width:min(480px,94vw)}
      .paper-atlas .pa-model .pa-actions{justify-content:flex-end;padding:12px 18px;border-top:1px solid var(--edge);flex-wrap:wrap}
      .paper-atlas .pa-model .pa-model-choice{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:14px 0}
      .paper-atlas .pa-model .pa-model-choice select{width:auto;margin:0}
      .paper-atlas .pa-model .pa-pair-stat{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;justify-content:space-between}
      .paper-atlas .pa-model .pa-item{padding-block:10px}
      .paper-atlas .pa-model .pa-center-scroll{padding:14px 20px 18px}
      .paper-atlas .pa-record-options{margin:8px 0}
      .paper-atlas .pa-record-options select{font-size:13px;margin:4px 0}
    `
    const names = { guide: '导读和自测', notes: '讨论笔记', translation: '翻译', repairs: '自动补译' }
    const active = state => state.noteAI || state.busy > 0 || state.translation?.status === 'running'
    const actions = ['analyze', 'supplement', 'retry', 'enable-notes', 'translate-article']
    const tasks = { analyze: '生成导读和自测', supplement: '补全缺失内容', retry: '重新整理这条笔记', 'enable-notes': '自动整理后续问答' }
    const labels = { paper: '仅保存带本文引用的追问', all: '保存本会话后续全部问答', off: '不保存问答' }

    function Scope({ value, change }) {
      return h('div', { className: 'pa-record-options' },
        h('label', null, '记录范围', h('select', { 'aria-label': '记录范围', value, onChange: e => change(e.target.value) },
          ...Object.keys(labels).map(id => h('option', { key: id, value: id }, labels[id])))),
        value !== 'off' && h('div', { className: 'pa-muted' }, value === 'all'
          ? '包括与论文无关的问答。关闭侧栏后仍会记录，内容保存在 DSH 主机。'
          : '只记录由本文发起、保留引用标记的完整问答。关闭侧栏后仍生效。'))
    }

    function Usage({ state, muted }) {
      const stats = Object.entries(names).map(([key, title]) => ({ title, ...state.usage?.[key] }))
      const count = stats.reduce((n, item) => n + (item.calls || 0), 0)
      const recent = stats.flatMap(row => (row.recent || []).map(c => ({ ...c, title: row.title })))
        .sort((a, b) => b.at - a.at).slice(0, 20)
      const amounts = row => row.input == null || row.reported === 0 ? '用量未知' :
        '输入 ' + row.input.toLocaleString() + ' · 输出 ' + row.output.toLocaleString() + ' Token'
      return h(Fragment, null, h('strong', null, '本文插件调用 ' + count + ' 次'),
        muted('仅统计新版在本会话的额外请求，不含主聊天。中止和失败的请求也可能计费。'),
        ...stats.map(row => h('div', { key: row.title, className: 'pa-item' },
          h('div', { className: 'pa-pair-stat' }, row.title, h('strong', null, (row.calls || 0) + ' 次')),
          !!row.calls && muted(amounts(row) + (row.reported && row.reported < row.calls ? ' · 另有 ' + (row.calls - row.reported) + ' 次未知' : '')))),
        !!recent.length && h('details', null, h('summary', null, '最近 ' + recent.length + ' 次请求'),
          ...recent.map((row, i) => h('div', { key: i, className: 'pa-item' },
            row.title, ' · ', row.model, muted(new Date(row.at).toLocaleString() + ' · ' + amounts(row))))))
    }

    function ModelDialog({ input, state, api, send, close, ui }) {
      const { icon, btn, muted } = ui
      const ref = useRef()
      const [plan, show] = useState(null)
      const [error, warn] = useState('')
      const [working, wait] = useState(false)
      const [maxRepairs, repair] = useState(0)
      const [limit, allow] = useState(5)
      const usage = input.action === 'usage'
      const notes = input.action === 'enable-notes'
      const translation = input.action === 'translate-article'
      useLayoutEffect(() => {
        let gone = false
        ref.current.showModal()
        if (!usage) api(state.session, { ...input, action: 'model-plan', task: input.action })
          .then(p => { if (!gone) show(p) }).catch(e => { if (!gone) warn(e.message) })
        return () => { gone = true }
      }, [])
      const title = usage ? '模型用量' : '确认模型调用'
      const task = tasks[input.action] || (input.refreshTerms ? '更新术语相关译文' :
        input.chapter ? (input.replace ? '重译' : '翻译') + ' · ' + plan?.section : '翻译全文中未完成的部分')
      const option = (label, value, set, choices) => h('label', { className: 'pa-model-choice' },
        label, h('select', { value, 'aria-label': label, onChange: e => set(Number(e.target.value)) },
          ...choices.map(v => h('option', { key: v, value: v }, v ? '最多 ' + v + ' 次' : '不自动补译'))))
      async function execute() {
        wait(true)
        const ok = await send(usage ? { action: 'stop-models', paper: state.doc.paper.id } :
          { ...input, consent: plan.consent, maxRepairs, limit }, warn)
        if (ok) close()
        else wait(false)
      }
      return h('dialog', { ref, className: 'pa-center pa-model', 'aria-label': title,
        onCancel: e => { e.preventDefault(); if (!working) close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, title), icon('close', '关闭' + title, close, { disabled: working })),
        h('div', { className: 'pa-center-scroll' },
          usage ? h(Usage, { state, muted }) : plan ? h(Fragment, null,
            h('strong', null, task), muted(plan.title),
            h('div', { className: 'pa-box' }, h('strong', null, plan.model),
              muted(plan.provider + ' · 使用当前会话模型，可能产生费用')),
            translation ? h(Fragment, null,
              h('p', null, plan.paragraphs + ' 段 · 约 ' + plan.characters.toLocaleString() + ' 字符 · 预计 ' + plan.batches + ' 批'),
              muted('发送选定正文、论文标题、大纲、术语及最多两段双语上下文。关栏后继续，可在翻译管理中暂停。'),
              (input.replace || input.refreshTerms) && muted('全部校验通过后才替换已有译文。'),
              option('自动补译上限', maxRepairs, repair, [0, 1, 2, 4]),
              h('strong', null, '本任务最多 ' + (plan.batches ? plan.batches + maxRepairs : 0) + ' 次请求'),
              muted('仅授权本次翻译，问答记录和自动整理保持原设置。')) :
            notes ? h(Fragment, null, h('p', null, labels[plan.scope]),
              muted('每轮额外调用一次，发送提问、回复、标题和相关论文或导读节选。关闭侧栏仍会整理。'),
              option('后续问答整理上限', limit, allow, [1, 5, 10, 20]),
              muted('仅当前论文和模型有效。切换论文、修改记录范围或重启服务后需再次授权。')) :
            h(Fragment, null, h('p', null, '本次 1 次请求'),
              muted(input.action === 'retry' ? '发送这一轮的提问、回复、标题和相关论文或导读节选，不开启自动整理。' :
                input.action === 'supplement' ? '发送论文和讲解小节标题、待核对的讲解（每条最多 300 字）及最多约 3.6 万字符的论文节选。只补缺失内容，保留有效讲解。' :
                '发送标题和最多约 3.6 万字符的论文节选，可含已匹配的公式、表格和算法。不会发送图片。仅生成本次导读。'))) :
          !error && muted('正在核对模型与请求范围…'),
          error && h('div', { role: 'alert', className: 'pa-notice pa-warn' }, error)),
        h('div', { className: 'pa-actions' }, btn(usage ? '完成' : '取消', close, { disabled: working }),
          (!usage || active(state)) && btn(usage ? '停止全部模型任务' : notes ? '确认开启' : '确认调用', execute,
            { className: 'pa-main', disabled: working || !!error || !usage && !plan })))
    }
    return { styles, ModelDialog, Scope, actions, active }
  },
})
