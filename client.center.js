window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.center.js',
  factory(require) {
    const { createElement: h, useRef, useState, useLayoutEffect } = require('react')
    const styles = `
    .paper-atlas dialog.pa-center{margin:auto;inset:0;width:min(590px,94vw);max-height:86dvh;color:var(--ink);background:var(--base);border:1px solid var(--edge);border-radius:15px;padding:0;box-shadow:0 18px 90px #03191636;font-variant-numeric:tabular-nums}
    .paper-atlas .pa-center[open]{display:flex;flex-direction:column}
    .paper-atlas .pa-center::backdrop{background:#071d2059}
    .paper-atlas .pa-center .pa-bar{padding:12px 18px;border-bottom:1px solid var(--edge);margin:0;flex-shrink:0}
    .paper-atlas .pa-center-scroll{overflow:auto;overscroll-behavior:contain;padding:14px 18px}
    .paper-atlas .pa-center-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;justify-content:space-between}
    .paper-atlas .pa-center-stats{background:var(--pad);padding:12px;border-radius:9px;margin:10px 0 4px}
    .paper-atlas .pa-center-stats strong{color:var(--teal)}
    .paper-atlas .pa-center .pa-item>div:first-child{flex:1 0 min(170px,100%);min-width:0}
    .paper-atlas .pa-center .pa-link{font-size:14px;overflow-wrap:anywhere;max-width:100%}
    .paper-atlas .pa-center progress{width:min(95px,33vw);margin-right:9px;height:7px;accent-color:var(--teal);vertical-align:middle}
    .paper-atlas .pa-center .pa-notice{margin-bottom:0}
    `
    const range = c => '第 ' + c.from + (c.from === c.to ? '' : '–' + c.to) + ' 页'
    const amounts = c => c.input === undefined ? 'Token 未返回' :
      '输入 ' + c.input.toLocaleString() + ' · 输出 ' + c.output.toLocaleString() + ' Token'

    function Center({ state, send, close, jump, ui }) {
      const { btn, icon, muted } = ui
      const ref = useRef()
      const [confirm, ask] = useState('')
      const [waiting, wait] = useState(false)
      const [error, warn] = useState(false)
      useLayoutEffect(() => { ref.current.showModal() }, [])
      const { doc, chapters = [], translation } = state
      const log = doc.translationLog
      const job = translation || log?.job
      const running = translation?.status === 'running'
      const disabled = waiting || running || !state.ai
      const sum = key => chapters.reduce((n, c) => n + c[key], 0)
      const done = sum('done'), total = sum('total')
      const label = job?.refreshTerms ? '术语关联段落' : chapters.find(c => c.id === job?.chapter)?.title || '全文'
      const message = running ? '正在翻译 · ' + label + (job.total ? ' · ' + job.done + '/' + job.total + ' 批' : '') :
        job?.status === 'error' ? label + ' · ' + job.error :
        job?.status === 'done' ? label + ' · 翻译完成' :
        job ? label + (job.replace ? ' · 重译暂停，旧译文已保留' : ' · 已暂停，可继续翻译') : ''
      async function request(chapter, replace = false) {
        wait(true)
        ask('')
        const action = running ? 'pause-translation' : 'translate-article'
        warn(!await send({ action, paper: doc.paper.id, chapter, replace }))
        wait(false)
      }
      const row = (...children) => h('div', { className: 'pa-center-row' }, ...children)
      return h('dialog', { className: 'pa-center', ref, 'aria-label': '翻译管理', onClose: close },
        h('div', { className: 'pa-bar' }, h('strong', null, '翻译管理'),
          icon('close', '关闭翻译管理', () => ref.current.close())),
        h('div', { className: 'pa-center-scroll' },
          row(h('strong', null, done + ' / ' + total + ' 段已译'),
            running ? btn('暂停翻译', () => request(), { disabled: waiting }) :
              done < total && btn(done ? '翻译剩余章节' : '翻译全文', () => request(), { className: 'pa-main', disabled })),
          h('div', { className: 'pa-center-stats' },
            row(h('strong', null, '翻译调用 ' + (log?.calls || 0) + ' 次'), muted('含补译 ' + (log?.repairs || 0) + ' 次')),
            log?.calls ? muted((log.reported ? amounts(log) : 'Token 未返回') +
              (log.reported < log.calls ? ' · ' + (log.calls - log.reported) + ' 次缺少用量' : '')) : muted('仅统计启用本功能后的翻译请求'),
            message && h('div', { role: 'status', className: job.status === 'error' ? 'pa-notice pa-warn' : '' }, message)),
          error && h('div', { role: 'alert' }, '操作失败，请关闭窗口查看提示。'),
          muted(!total ? '未找到可翻译的文字。' : !state.ai ? '请先在伴读设置中开启会话模型。' : '点击章节定位原文。翻译使用会话模型，可能产生费用。'),
          ...chapters.map(c => h('div', { className: 'pa-center-row pa-item', key: c.id },
            h('div', null,
              btn(c.title, () => { ref.current.close(); jump(c.anchor) }, { className: 'pa-link' }),
              muted(h('span', null, h('progress', { value: c.done, max: c.total, 'aria-label': c.title }),
                c.done + '/' + c.total + ' 段 · ' + range(c)))),
            c.done < c.total && btn(c.done ? '续译' : '翻译本章', () => request(c.id), { disabled }),
            c.done > 0 && (confirm === c.id && !running ?
              row(btn('取消', () => ask('')), btn('确认重译', () => request(c.id, true), { className: 'pa-main', disabled })) :
              btn('重译', () => ask(c.id), { disabled })),
            confirm === c.id && !running && muted('将重新翻译本章全部段落，全部通过校验后才替换旧译文。'))),
          !!log?.calls && h('details', null, h('summary', null, '最近 ' + log.recent.length + ' 次调用'),
            ...log.recent.map(c => h('div', { key: c.id, className: 'pa-item' },
              row(h('strong', null, '#' + c.id + (c.repairing ? ' 补译' : ' 翻译') + ' · ' + range(c)), muted(amounts(c))),
              muted(chapters.filter(ch => c.chapters.includes(ch.id)).map(ch => ch.title).join(' / ')))))))
    }
    return { styles, Center }
  },
})
