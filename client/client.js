// DSH loads client bundles as named factories. Use the host's React instance.
window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas',
  deps: ['./client.notes.js', './client.annotations.js', './client.layout.js', './client.glossary.js',
    './client.models.js', './client.center.js', './client.search.js', './client.pin.js',
    './client.index.js', './client.preview.js', './client.styles.js', './client.controls.js',
    './client.pages.js', './client.reader.js'],
  factory(require) {
    const { createElement: h, useState, useEffect, useLayoutEffect, useRef, Fragment } = require('react')
    const noteTools = require('./client.notes.js')
    const annotations = require('./client.annotations.js')
    const correction = require('./client.layout.js')
    const terms = require('./client.glossary.js')
    const models = require('./client.models.js')
    const center = require('./client.center.js')
    const bookSearch = require('./client.search.js')
    const pins = require('./client.pin.js')
    const indexView = require('./client.index.js')
    const previews = require('./client.preview.js')
    const baseStyles = require('./client.styles.js')
    const { btn, line, muted, tick, tag, tabs, BookIcon, api, glyph, icon, actions, choices, preference, remember, saveFile } = require('./client.controls.js')
    const { typeset, StructureStatus } = require('./client.pages.js')
    const { ReadingPane, AnnotationEditor, AnnotationList } = require('./client.reader.js')

    const name = 'dsh-paper-atlas'
    const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight']
    const kinds = { personal: '个人笔记', idea: '灵感', question: '待解决', discussion: '讨论' }
    const ranks = [2, 4, 8, 16, 32, 64, 128]
    const styles = `
    ${annotations.styles}
    ${noteTools.styles}
    ${correction.styles}
    ${center.styles}
    ${models.styles}
    ${terms.styles}
    ${previews.styles}
    ${indexView.styles}
    ${pins.styles}
    ${bookSearch.styles}
    ${baseStyles}
    `

    function Header({ sessionId, open, visible }) {
      const [status, setStatus] = useState({})
      const last = useRef('')
      useEffect(() => {
        let disposed = false
        async function check() {
          if (document.hidden || !visible()) return
          try {
            const value = await api(sessionId, { action: 'state', summary: true })
            if (disposed || !visible()) return
            setStatus(value)
            const next = value.candidate || value.autoOpened || ''
            const show = next && next !== last.current
            last.current = next
            if (show) open()
          } catch { /* A just-created session may not have reached the Host yet. */ }
        }
        check()
        const timer = setInterval(check, 2500)
        return () => { disposed = true; clearInterval(timer) }
      }, [sessionId, open, visible])
      const running = models.active(status)
      const style = { fontSize: '13px', cursor: 'pointer', background: 'transparent', display: 'inline-flex', alignItems: 'center',
        padding: '4px 6px', gap: '4px', color: 'inherit', border: 'none', whiteSpace: 'nowrap' }
      const stop = async () => {
        try {
          setStatus(await api(sessionId, { action: 'settings', scope: 'off', ai: false, summary: true }))
        } catch { open() }
      }
      return h(Fragment, null, btn(h(Fragment, null, h(BookIcon), status.candidate ? '发现论文' : '伴读'), open, {
        title: '打开 Paper Atlas 论文伴读', 'aria-label': '打开论文伴读',
        style,
      }), (running || status.record) && btn(running ? '停止模型与记录' : '暂停记录', stop, {
        title: '停止伴读的全部模型任务并暂停记录', 'aria-label': '停止伴读任务与记录', style,
      }))
    }

    function fileData(file) {
      if (!file || file.size > 20 * 1024 * 1024) throw new Error('请选择小于 20 MiB 的 PDF。')
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('无法读取文件。'))
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.readAsDataURL(file)
      })
    }

    function Importer({ state, busy, send, done, fail }) {
      const oldSource = !state.doc?.paper.pdf && state.doc?.paper.source || ''
      const [kind, mode] = useState(!state.candidate && /\.pdf$/i.test(oldSource) ? 'pdf' : 'arxiv')
      const [arxiv, setArxiv] = useState(state.candidate || (oldSource.startsWith('https://arxiv.org/abs/') ? oldSource : ''))
      const [file, setFile] = useState()
      const [smart, setSmart] = useState(state.smart !== false)
      const [attach, setAttach] = useState(false)
      const [extra, setExtra] = useState()
      const [text, setText] = useState('')
      const [scope, setScope] = useState(state.active || state.auto ? state.scope : 'paper')
      const record = scope !== 'off'
      const [auto, setAuto] = useState(state.auto)
      const [reading, setReading] = useState(false)
      const data = kind === 'pdf' ? file : kind === 'arxiv' ? arxiv.trim() : text.trim()
      async function submit(event) {
        event.preventDefault()
        setReading(true)
        try {
          const value = kind === 'pdf' ? await fileData(file) : data
          let companion
          if (kind === 'pdf' && attach && extra) {
            if (extra.size > 2 * 1024 * 1024 || !/\.(html?|tex)$/i.test(extra.name)) {
              throw Error('请选择 2 MiB 以内的 HTML 或 .tex 文件，也可移除后只导入 PDF。')
            }
            companion = { format: /\.tex$/i.test(extra.name) ? 'LaTeX' : 'HTML', data: await fileData(extra) }
          }
          if (await send({ action: 'open', kind, name: kind === 'pdf' ? file.name : undefined,
            data: value, scope, auto: record && auto, smart, companion })) done()
        } catch (e) { fail(e.message) }
        finally { setReading(false) }
      }
      return h('form', { onSubmit: submit },
        h('h2', null, state.active ? '切换论文' : '这次想读哪篇论文？'),
        muted(state.active ? '之前的笔记保存在本机，重新导入同一篇可恢复。' : '在右侧读原文、拆解方法，并把会话中的追问整理成笔记。'),
        tabs({ arxiv: 'arXiv', pdf: '本地 PDF', text: '粘贴正文' }, kind, mode),
        kind === 'pdf' ? h('label', { className: 'pa-drop', onDrop: e => {
          e.preventDefault(); setFile(e.dataTransfer.files[0])
        }, onDragOver: e => e.preventDefault() },
        h('input', { type: 'file', accept: '.pdf,application/pdf', onChange: e => setFile(e.target.files[0]) }),
        file?.name || '选择或拖入 PDF', muted('最大 20 MiB · 保留原版图片与公式'))
          : kind === 'arxiv' ? h('input', { value: arxiv, placeholder: 'arXiv 链接或编号，如 2106.09685', 'aria-label': 'arXiv 链接或编号',
            onChange: e => setArxiv(e.target.value) })
            : h('textarea', { value: text, rows: 8, placeholder: '首行写论文标题，其余粘贴摘要或正文。', 'aria-label': '论文正文', onChange: e => setText(e.target.value) }),
        kind === 'arxiv' && h(Fragment, null,
          tick('智能解析论文结构', smart, setSmart),
          muted(smart ? '优先匹配 arXiv HTML，其次尝试 LaTeX。未匹配的内容保留 PDF 原版。' : '仅下载 PDF，按原版布局解析。')),
        kind === 'pdf' && (attach ? h('div', null,
          line(h('strong', null, '补充同一版本的源文件'), tag('移除', () => { setAttach(false); setExtra() })),
          h('label', { className: 'pa-drop pa-companion' },
            h('input', { type: 'file', accept: '.html,.htm,.tex', 'aria-label': '补充源文件', onChange: e => setExtra(e.target.files[0]) }),
            extra?.name || '选择 HTML 或 .tex 文件'),
          muted('限 2 MiB。只在 DSH 主机核对标题和结构，不联网查找来源。'))
          : line(tag('＋ 补充 HTML 或 LaTeX', () => setAttach(true)), muted('可选'))),
        h('div', { className: 'pa-box' },
          h('strong', null, '导入不会调用模型'),
          kind === 'arxiv' && muted(smart ? '将从 arXiv 获取论文和可用的配套源文件。' : '将从 arXiv 获取论文。'),
          muted('文件和笔记保存在 DSH 主机。生成导读、翻译或用模型整理笔记需另行确认，可能产生费用。'),
          h(models.Scope, { value: scope, change: setScope }),
          record && tick('提到新的 arXiv 论文时自动导入并切换', auto, setAuto)),
        line(h('button', { className: 'pa-main', type: 'submit', disabled: busy || reading || !data },
          busy || reading ? '正在导入…' : '开始伴读'), state.active && btn('取消', done)),
        !state.active && kind === 'arxiv' && !data && (record && auto
            ? btn('等待下一条 arXiv 链接', () => send({ action: 'settings', scope, auto: true, smart }), { disabled: busy })
            : muted('也可以在对话中提供 arXiv 链接，伴读会自动识别。')))
    }

    function Reader({ sessionId, append, visible }) {
      const [state, set] = useState(null)
      const [error, fail] = useState('')
      const [message, notify] = useState('')
      const [working, setWorking] = useState(false)
      const [importing, change] = useState(false)
      const root = useRef()
      const current = useRef(null)
      const requests = useRef(0)
      const timer = useRef()
      function flash(text) {
        clearTimeout(timer.current)
        notify(text)
        timer.current = setTimeout(() => notify(''), 3900)
      }
      function accept(next) {
        if (next.session !== sessionId) return
        if (next.doc && next.doc.paper.id !== current.current?.doc?.paper.id) {
          clearTimeout(timer.current)
          notify('')
        }
        const merged = { ...current.current, ...next }
        current.current = merged
        set(merged)
      }
      async function send(input, report = fail) {
        const id = ++requests.current
        fail('')
        setWorking(true)
        try {
          const result = await api(sessionId, input)
          if (id === requests.current) {
            accept(result)
            const info = input.action === 'open' && result.doc?.layout?.structure
            if (info) flash(info.formats.length ? '已匹配 ' + info.formats.join('、') + ' 结构，可在伴读设置中查看详情。'
              : '已使用 PDF 版面解析。' + info.notes.join('。'))
          }
          return true
        } catch (err) { report(err.message); return false }
        finally { if (id === requests.current) setWorking(false) }
      }
      useEffect(() => {
        let stop = false, poll
        async function update() {
          const id = requests.current
          try {
            if (document.hidden || working || !visible()) return
            const value = await api(sessionId, { action: 'state', since: current.current?.version })
            if (!stop && id === requests.current && value.version !== current.current?.version) accept(value)
          } catch (err) { if (!stop) fail(err.message) }
          finally { if (!stop) poll = setTimeout(update, current.current?.busy || current.current?.importing || current.current?.translation?.status === 'running' ? 950 : 2600) }
        }
        update()
        return () => { stop = true; clearTimeout(poll) }
      }, [sessionId, working, visible])
      useEffect(() => () => clearTimeout(timer.current), [])
      const doc = state?.doc
      const [expanded, setExpanded] = useState(false)
      const [size, setSize] = useState(() => {
        const saved = preference('size', 18)
        return Number.isFinite(saved) ? Math.max(14, Math.min(28, Math.round(saved))) : 18
      })
      const [warm, setWarm] = useState(() => preference('warm', false) === true)
      useEffect(() => { remember('size', size); remember('warm', warm) }, [size, warm])
      function closeWide() {
        const node = root.current
        if (node?.hasAttribute('popover')) {
          node.hidePopover()
          node.removeAttribute('popover')
        }
        setExpanded(false)
      }
      useEffect(() => {
        if (!expanded) return
        const onKey = e => {
          const panel = root.current
          if (!panel || e.defaultPrevented || e.isComposing || !['Tab', 'Escape'].includes(e.key) || panel.querySelector('dialog[open]')) return
          // A manual popover leaves the host tabbable behind the full-screen
          // reader. Loop only at its boundaries, including in immersive mode.
          if (e.key === 'Tab') {
            if (e.ctrlKey || e.altKey || e.metaKey) return
            const controls = [...panel.querySelectorAll('button,input,textarea,select,[tabindex],summary,a[href]')]
            const shown = node => node.tabIndex >= 0 && !node.disabled && node.getClientRects().length
            const first = controls.find(shown), last = controls.findLast(shown)
            if (first && (e.target === (e.shiftKey ? first : last) || e.target === document.body)) {
              e.preventDefault()
              const destination = e.shiftKey ? last : first
              destination.focus()
            }
            return
          }
          if (panel.querySelector('.pa-search,.pa-preview')) return
          const settings = panel.querySelector('.pa-head [aria-label="伴读设置"][aria-pressed=true]')
          if (settings) {
            e.preventDefault()
            e.stopPropagation()
            settings.click()
            settings.focus({ preventScroll: true })
            return
          }
          if (panel.querySelector('.pa-head.is-immersive')) return
          e.preventDefault()
          e.stopPropagation()
          const cancel = root.current?.querySelector('.pa-reader:not([hidden]) .pa-annotate [aria-label="退出划词"]')
          if (cancel) cancel.click()
          else closeWide()
        }
        const focus = setInterval(() => { if (!visible()) closeWide() }, 250)
        document.addEventListener('keydown', onKey, true)
        return () => { clearInterval(focus); document.removeEventListener('keydown', onKey, true) }
      }, [expanded, visible])
      const swap = value => {
        if (value) { clearTimeout(timer.current); notify('') }
        closeWide()
        change(value)
        if (root.current) root.current.scrollTop = 0
        fail('')
      }
      const ready = doc?.layout && !importing && !(state.importing && !working)
      return h('div', { className: 'paper-atlas' + (ready ? ' pa-ready' : '') + (expanded ? ' pa-wide' : '') + (warm ? ' pa-warm' : ''), ref: root },
        h('style', null, styles),
        !ready && h('div', { className: 'pa-brand' }, h(BookIcon), 'Paper Atlas'),
        (error || state?.error) && h('div', { className: 'pa-notice pa-warn', role: 'alert' },
          error || state.error, ' ', tag('刷新', () => send({ action: 'state' }))),
        message && h('div', { className: 'pa-notice', role: 'status', style: { position: 'sticky', top: 0, zIndex: 1 } }, message),
        !state ? muted('正在连接当前会话…')
          : state.importing && !working ? line(muted('正在获取论文…'),
              state.auto && tag('停止自动导入', () => send({ action: 'settings', auto: false })))
            : !doc && state.auto && !state.candidate ? h('div', { className: 'pa-box' },
                h('strong', null, '等待对话中的 arXiv 链接'),
                h('p', null, '在对话里发送论文链接或 arXiv:2106.09685 这样的编号。论文会按设置自动导入。'),
                muted('仅在本地记录，不额外调用模型。'),
                tag('停止等待', () => send({ action: 'settings', ai: false, auto: false, record: false })))
            : doc && !doc.layout && !importing ? muted('正在整理文章结构…')
            : !doc || importing ? h(Importer, { key: String(state.auto) + state.candidate, state, busy: working, send, done: () => swap(false), fail })
              : h(Fragment, null,
                state.candidate && h('div', { className: 'pa-notice' }, '对话提到 arXiv ' + state.candidate + ' ', tag('查看', () => swap(true))),
                h(Paper, { key: doc.paper.id + String(doc.paper.pdf), doc, state, send, flash, fail, append, root, working, expanded, setExpanded, closeWide,
                  size, setSize, warm, setWarm, error, change: () => swap(true) })))
    }

    function Steps({ items }) {
      const [count, set] = useState(1)
      return h('div', { className: 'pa-box' },
        ...items.slice(0, count).map((s, i) => h('p', { key: i }, h('strong', null, (i + 1) + '. '), s)),
        items.length > 1 && line(muted(count + ' / ' + items.length),
          tag(count < items.length ? '下一步 →' : '从头推演', () => set(count < items.length ? count + 1 : 1))))
    }

    function Quiz({ item, jump }) {
      const [choice, choose] = useState(null)
      return h('div', { className: 'pa-item' }, h('strong', null, item.question),
        h('div', { className: 'pa-questions' }, ...item.choices.map((v, i) =>
          btn(String.fromCharCode(65 + i) + '. ' + v, () => choose(i), { key: i, 'aria-pressed': choice === i }))),
        choice !== null && h('div', { className: 'pa-notice', role: 'status' },
          choice === item.answer ? '答对了。' : '参考答案 ' + String.fromCharCode(65 + item.answer) + '。', item.explanation,
          ' ', tag('第 ' + item.page + ' 页', () => jump(item.page))))
    }

    function Lab({ rank, setRank, ask, take, page }) {
      const count = 8192 * rank
      const detail = '对于单个 4096 × 4096 的权重矩阵，秩 r = ' + rank + ' 时，两个低秩矩阵共有 ' +
        count.toLocaleString() + ' 个可训练参数，占原矩阵参数量的 1/' + (2048 / rank) + '。'
      return h('div', { className: 'pa-box' },
        h('strong', null, 'LoRA · 低秩更新算例'), muted('教学示例，固定单层维度，不含偏置。'),
        h('div', { className: 'pa-math' }, 'ΔW = B × A'),
        h('div', { style: { textAlign: 'center' } }, '(4096 × ' + rank + ') × (' + rank + ' × 4096)'),
        h('label', null, '秩 r = ' + rank, h('input', { type: 'range', min: 0, max: 6, step: 1, value: ranks.indexOf(rank),
          'aria-valuetext': '秩 ' + rank, onChange: e => setRank(ranks[e.target.value]) })),
        h('div', { className: 'pa-bar' }, h('strong', { className: 'pa-stat' }, count.toLocaleString() + ' 个'),
          h('span', { className: 'pa-badge' }, '原矩阵的 1/' + (2048 / rank))),
        muted('可训练参数量 = 2 × 4096 × ' + rank),
        line(btn('追问这个算例', () => ask(detail + ' 这个比例能否直接用于估算显存？', page, rank)),
          tag('记下算例', () => take({ title: 'LoRA 算例 · r = ' + rank, body: detail, rank, page }))))
    }

    function Editor({ note, draftKey, working, save, cancel }) {
      const [cached, setCached] = useState(() => noteTools.readDraft(draftKey))
      const [temporary, setTemporary] = useState(false)
      const [discard, confirm] = useState(false)
      const draft = cached || note
      const field = key => ({ disabled: working, value: draft[key] || '', onChange: e => {
        const next = { ...draft, [key]: e.target.value }
        setTemporary(!noteTools.writeDraft(draftKey, next))
        setCached(next)
        confirm(false)
      } })
      return h('form', { className: 'pa-box', onSubmit: e => { e.preventDefault(); if (!working) save(draft) } },
        h('strong', null, draft.id ? '编辑笔记' : '新笔记'),
        cached && muted(temporary ? '无法暂存到浏览器。请在刷新或离开页面前保存。'
          : '草稿仅暂存于当前浏览器标签页。切回原文不会丢失，请在关闭标签页前保存。'),
        h('select', { ...field('kind'), 'aria-label': '笔记类型' },
          ...Object.entries(kinds).map(([value, label]) => h('option', { key: value, value }, label))),
        h('input', { ...field('title'), 'aria-label': '笔记标题', placeholder: '标题', maxLength: 160, required: true }),
        h('textarea', { ...field('body'), 'aria-label': '笔记正文', placeholder: '写下你的理解…', rows: 6, maxLength: 8000, required: true }),
        draft.page && muted('关联原文第 ' + draft.page + ' 页'),
        line(h('button', { type: 'submit', className: 'pa-main', disabled: working }, '保存笔记'),
          discard ? h(Fragment, null, btn('继续编辑', () => confirm(false)), btn('确认舍弃草稿', cancel, { disabled: working }))
            : btn('取消', () => cached ? confirm(true) : cancel(), { disabled: working })))
    }

    function Paper({ doc, state, send: dispatch, flash, fail, append, root, working, expanded, setExpanded, closeWide, size, setSize, warm, setWarm, error, change }) {
      const { paper, notes, guide } = doc
      const { pages } = paper
      const [tab, setTab] = useState('source')
      const [requested, request] = useState(null)
      function send(input, report) {
        if (input.action === 'usage' || models.actions.includes(input.action)) {
          request(input)
          return Promise.resolve(true)
        }
        return dispatch(input, report)
      }
      // Only persist deliberate layout choices. Entering and leaving a wide
      // focus view must not overwrite the sidebar's automatic single column.
      const layoutKey = paper.id + ':page:mode'
      const [choice, setMode] = useState(() => {
        const saved = preference(layoutKey)
        return ['pdf', 'pair', 'read'].includes(saved) ? saved : null
      })
      useEffect(() => { if (choice && paper.pdf) remember(layoutKey, choice) }, [layoutKey, choice, paper.pdf])
      const [space, setSpace] = useState('sidebar')
      useLayoutEffect(() => {
        const el = root.current
        const measure = () => {
          const width = el.clientWidth
          if (width) setSpace(width < 560 ? 'compact' : width < 850 ? 'sidebar' : 'columns')
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(el)
        return () => observer.disconnect()
      }, [root])
      const compact = space === 'compact'
      const sidebar = space !== 'columns'
      const mode = !paper.pdf ? 'read' : choice || (!doc.layout.characters ? 'pdf' : sidebar ? 'read' : 'pair')
      const [target, locate] = useState(null)
      const [config, setConfig] = useState(false)
      const [glossary, setGlossary] = useState(false)
      // Independent of the host's full-width popover. Only deliberate scrolling
      // of the paper dismisses temporarily revealed controls.
      const [immersion, setImmersion] = useState('')
      const quiet = immersion === 'quiet'
      const enter = () => { setConfig(false); setImmersion('quiet') }
      const exit = () => setImmersion('')
      const wasImmersed = useRef(false)
      useLayoutEffect(() => {
        const node = root.current
        if (tab === 'source' && (immersion || wasImmersed.current)) {
          node?.querySelector(quiet ? '.pa-locator button' : '.pa-head .pa-immerse,[aria-label="更多工具"]')?.focus({ preventScroll: true })
        }
        wasImmersed.current = !!immersion
      }, [immersion, tab])
      useEffect(() => {
        if (!immersion) return
        const node = root.current
        const escape = e => {
          if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !node.clientHeight ||
            !expanded && !node.contains(e.target) && !node.matches(':hover') ||
            node.querySelector('dialog[open],.pa-preview,.pa-search') ||
            e.target.closest?.('input,textarea,select,[contenteditable=true]')) return
          e.preventDefault()
          e.stopPropagation()
          exit()
        }
        const onRead = e => {
          if (quiet || config || e.ctrlKey || e.metaKey || !e.target.closest?.('.pa-paper-view,.pa-text-view') ||
            node.querySelector('dialog[open],.pa-preview,.pa-find,.pa-outline,.pa-type,.pa-annotate,.pa-reader>.pa-options:not(.pa-progress)')) return
          enter()
        }
        document.addEventListener('keydown', escape, true)
        node.addEventListener('wheel', onRead, { passive: true })
        node.addEventListener('touchmove', onRead, { passive: true })
        return () => {
          document.removeEventListener('keydown', escape, true)
          node.removeEventListener('wheel', onRead)
          node.removeEventListener('touchmove', onRead)
        }
      }, [immersion, expanded, config])
      const [offerPdf, offer] = useState(!paper.pdf && (/\.pdf$/i.test(paper.source) || /^https:\/\/arxiv\.org/.test(paper.source)))
      const [sharing, setSharing] = useState(noteTools.defaults)
      const [rank, setRank] = useState(8)
      const draftKey = noteTools.draftKey(state.session, paper.id)
      const [draft, edit] = useState(() => noteTools.readDraft(draftKey))
      function clearDraft() {
        noteTools.clearDraft(draftKey)
        edit(null)
      }
      const [annotation, setAnnotation] = useState(null)
      const editAnnotation = (entry, done) => setAnnotation({ entry, done })
      const [removeId, remove] = useState('')
      const top = useRef(), guideScroll = useRef(0)
      const [visitedGuide, rememberGuide] = useState(false)
      useLayoutEffect(() => {
        if (tab === 'guide') top.current.scrollTop = guideScroll.current
      }, [tab])
      const lora = /2106\.09685/.test(paper.source) || /\bLoRA\b/i.test(paper.title)
      const labPage = pages.find(p => /low.rank.parametrized update|W0\s*\+\s*BA|ΔW\s*=\s*BA/i.test(p.text))?.number
      const go = next => {
        if (next !== 'source') exit()
        if (next === 'guide') rememberGuide(true)
        setTab(next)
        setConfig(false)
        if (tab === 'guide') guideScroll.current = top.current.scrollTop
      }
      function sourceAnchor(number, quote) {
        if (!quote) return
        const rows = doc.layout.pages.find(p => p.number === number)?.rows || []
        const found = noteTools.resolve(rows, { quote, structure: true }) || noteTools.resolve(rows, { quote })
        if (!found) return
        const row = rows[found.i]
        const text = found.excerpt.structure ? row.structured.text : row.text
        const [start, end] = found.excerpt.marks[0]
        return noteTools.anchor(found.i, row, text.slice(start, end), start)
      }
      function jump(number, quote = '', anchor) {
        locate({ number, quote, anchor: anchor || sourceAnchor(number, quote) })
        go('source')
      }
      const take = (seed = {}) => {
        if (draft) { go('notes'); flash('请先保存或取消正在编辑的笔记。'); return }
        edit(noteTools.fields({ kind: 'personal', title: '', body: '', ...seed }))
        go('notes')
      }
      const settings = options => send({ action: 'settings', ...options })
      async function ask(question, number, r, quoted, notice) {
        wasImmersed.current = false
        exit()
        if (expanded) closeWide()
        const source = pages.find(p => p.number === number)
        const text = quoted || source?.text.slice(0, 1100) || guide.overview
        const marker = '[PaperAtlas:' + paper.id + ':p' + (number || 0) + (r ? ':r' + r : '') + ']'
        const prompt = ['','论文《' + paper.title + '》' + (number ? ' 第 ' + number + ' 页' : '') + ' ' + marker,
          number ? '原文节选' : '导读节选', '「' + text.slice(0, 2500) + '」', notice ? notice + '\n' + question : question].join('\n')
        try {
          if (append(prompt)) return flash(notice || '已附上出处并加入输入框，确认后发送。')
          await navigator.clipboard.writeText(prompt)
          flash('当前输入框不可用，已复制问题和出处。')
        } catch { fail('请回到当前会话，等输入框可用后重试。') }
      }
      const origin = (n, quote, anchor) => n && tag('原文 · 第 ' + n + ' 页 ↗', () => jump(n, quote, anchor))
      function guidePanel() {
        const { coverage, fallback } = guide
        const quoteOf = s => fallback ? s.body.replace(/…$/, '') : s.quote
        const structuredCitation = (page, quote) => {
          const anchor = sourceAnchor(page, quote)
          if (!anchor?.structure) return
          const rows = doc.layout.pages.find(p => p.number === page).rows
          const row = rows[anchor.i]
          const cellRow = row.structured.text.slice(0, anchor.start).split('\n').length - 1
          const cells = row.structured.cells
          const tableRow = cellRow > 0 && cells?.[cellRow] && !anchor.quote.includes('\n')
          return { row, cellRow, following: rows[anchor.i + 1],
            grid: tableRow && [cells[0], cells[cellRow]] }
        }
        const questionExcerpt = (page, quote) => {
          const c = structuredCitation(page, quote)
          return c ? previews.passage(c.row, '', c.cellRow, c.following).text : quote
        }
        const showQuote = s => {
          if (!s.quote) return muted('缺少直接引文，页码仅供核对。')
          const c = structuredCitation(s.page, s.quote)
          const block = c?.row.structured
          if (c?.grid) return h('div', { className: 'pa-evidence' },
            h('strong', null, '原文引文 · 表 ' + (block.num || '') + '（含表头）'),
            h('div', { className: 'pa-data' }, h('table', null, h('tbody', null,
              ...c.grid.map((row, i) => h('tr', { key: i },
                ...row.map((cell, j) => h(i ? 'td' : 'th', { key: j, scope: i ? undefined : 'col' }, cell))))))))
          if (block?.kind === 'equation') return evidence('引文所在公式', typeset(block.text, state.math, ''))
          return evidence('原文引文', s.quote)
        }
        const save = (s, onlyQuote) => {
          const quote = quoteOf(s)
          const body = onlyQuote ? quote : ['讲解　' + s.body,
            s.steps?.length && '推演\n' + s.steps.map((v, i) => (i + 1) + '. ' + v).join('\n'),
            s.example && '教学示例　' + s.example, s.inference && '模型推断　' + s.inference,
            quote ? '原文（第 ' + s.page + ' 页）\n' + quote : '缺少可核对的直接引文，请核对原文。'].filter(Boolean).join('\n\n')
          take({ title: s.title.slice(0, 160), page: s.page, body, anchor: sourceAnchor(s.page, quote) })
        }
        const follow = (q, i) => {
          const source = guide.questionSources?.[i]
          if (!source && fallback) {
            const s = guide.sections[[0, Math.floor(guide.sections.length / 2), guide.sections.length - 1][i]]
            if (s) return ask(q, s.page, null, questionExcerpt(s.page, quoteOf(s)))
          }
          if (source?.quote) return ask(q, source.page, null, questionExcerpt(source.page, source.quote))
          const section = guide.sections[source?.index]
          return ask(section ? q + '　请核对第 ' + section.page + ' 页。' : q, null, null, section?.body)
        }
        const evidence = (label, value) => value && h('div', { className: 'pa-evidence' },
          h('strong', null, label), h('p', null, value))
        return h(Fragment, null,
          (fallback || state.guiding) && h('div', { className: 'pa-notice' },
            state.guiding ? '正在生成导读，可以先读原文。' : guide.reason + '。 ',
            state.guiding ? tag('停止生成', () => send({ action: 'stop-guide', paper: paper.id })) :
              btn('生成导读和自测', () => send({ action: 'analyze', paper: paper.id }))),
          !fallback && (coverage ? h('details', null,
            h('summary', null, (coverage.partial ? '节选' : '取材') + ' · ' + coverage.pages.length + ' / ' + coverage.total +
              ' 页 · ' + coverage.characters.toLocaleString() + ' 字符' + (coverage.images ? ' · 未含原图' : '')),
            muted('取材页码　' + coverage.pages.join('、')),
            muted('含 ' + coverage.structured + ' 个已匹配的公式、表格或算法。' +
              (coverage.images ? '另有 ' + coverage.images + ' 处图片未发送，需核对原图。' : '未发送图片。')),
            coverage.partial && muted('只选取了部分内容，未提及的结果和限制请回原文核实。'))
            : muted('模型依据论文文本生成，请对照原文核实。')),
          guide.warnings?.length > 0 && h('div', { className: 'pa-notice' }, guide.warnings.join(''),
            !state.guiding && !!guide.repair?.length && tag('补全缺失内容', () => send({ action: 'supplement', paper: paper.id }))),
          h('div', { className: 'pa-lead' }, h('strong', null, fallback ? '原文速览' : '核心思路'), h('p', null, guide.overview)),
          lora && h(Lab, { rank, setRank, ask, take, page: labPage }),
          ...guide.sections.map((s, i) => h('details', { key: s.title + i, open: i === 0 },
            h('summary', null, String(i + 1).padStart(2, '0') + '　' + s.title), h('p', null, s.body),
            s.steps?.length > 0 && h(Steps, { items: s.steps }),
            evidence('教学示例 · 非论文实验数据', s.example), evidence('模型推断 · 有待核实', s.inference),
            !fallback && showQuote(s),
            line(origin(s.page, quoteOf(s)), tag('加入追问', () => ask('请结合原文逐步解释「' + s.title + '」。', s.page, null, questionExcerpt(s.page, quoteOf(s)))),
              !fallback && tag('保存讲解和出处', () => save(s, false)),
              quoteOf(s) && tag('只摘原文', () => save(s, true))))),
          !!guide.questions.length && h('h3', null, '可以继续追问'),
          h('div', { className: 'pa-questions' }, ...guide.questions.map((q, i) => btn(q + ' ↗', () => follow(q, i), { key: i }))),
          guide.quiz?.length > 0 && h('div', null, h('h3', null, '理解自测'),
            ...guide.quiz.map(q => h(Quiz, { key: q.question, item: q, jump }))),
          !fallback && muted('模型基于论文节选生成，引用与推断请对照原文。'))
      }
      function notesPanel() {
        return h(Fragment, null,
          draft ? h(Editor, { note: draft, draftKey, working, cancel: clearDraft, save: async value => {
            if (await send({ ...value, action: 'save', paper: paper.id })) { clearDraft(); flash('笔记已保存。') }
          } }) : btn('＋ 新笔记', () => take({ origin: 'manual' })),
          h(AnnotationList, { entries: doc.annotations, edit: editAnnotation, jump: a => {
            locate({ number: a.page, annotation: a })
            go('source')
          } }),
          !doc.annotations?.length && muted('在原版点底栏的铅笔划词，或直接选中一段正文添加批注。'),
          !notes.length && muted(state.record ? state.scope === 'paper' ? '从本文追问并发送后，在这里查看讨论笔记。' : '后续完整问答将记录在这里。' : '记录已暂停，仍可手动写笔记。'),
          ...[...notes].reverse().map(n => h('div', { className: 'pa-item', key: n.id },
            line(h('span', { className: 'pa-badge' }, kinds[n.kind]), muted([n.turn != null && '对话第 ' + n.turn + ' 轮',
              n.edited ? '手动编辑' : n.fallback ? '本地摘录' : '模型整理'].filter(Boolean).join(' · '))),
            h('strong', null, n.title), h('p', null, n.body),
            n.quote && h('blockquote', null, n.quote),
            n.question && h('details', null, h('summary', null, '查看这轮问答'), h('p', null, n.question), h('p', null, n.answer)),
            line(origin(n.page, n.quote, n.anchor),
              n.snapshot && lora && tag('回放 r = ' + n.snapshot.rank, () => { setRank(n.snapshot.rank); go('guide') }),
              tag('编辑', () => take(n)),
              n.fallback && !n.edited && tag('重新整理', () => send({ action: 'retry', paper: paper.id, id: n.id })),
              tag('删除', () => remove(n.id), { disabled: draft?.id === n.id })),
            removeId === n.id && draft?.id !== n.id && line(btn('确认删除这条笔记', () => send({ action: 'remove', paper: paper.id, id: n.id })),
              btn('取消', () => remove(''))))),
          h(noteTools.Share, { doc, options: sharing, change: setSharing, draft: !!draft, fail, saveFile,
            load: options => api(state.session, { action: 'export', paper: paper.id, ...options }),
            ui: { btn, line, muted, tick } }))
      }
      const wide = () => {
        if (expanded) {
          closeWide()
          return
        }
        const node = root.current
        if (node.showPopover) {
          node.setAttribute('popover', 'manual')
          node.showPopover()
        }
        setExpanded(true)
      }
      const pause = state.record ? '暂停记录' : '继续记录'
      const noteJobs = state.busy - Number(state.guiding)
      const toggleRecord = async () => {
        if (!await settings({ scope: state.record ? 'off' : 'paper' })) return
        if (state.record && (state.guiding || state.translation?.status === 'running')) {
          flash('问答记录和整理已暂停。导读或翻译仍会继续，可在伴读设置中停止。')
        }
      }
      const navigation = h('div', { className: 'pa-switch' },
        tabs({ source: '原文', guide: '讲解', notes: '笔记 ' + (notes.length + (doc.annotations?.length || 0)) }, tab, go),
        tab === 'source' && paper.pdf ?
          choices('阅读版式', { pdf: '原版', pair: '对照', read: '正文' }, mode, setMode) :
          tab === 'source' ? tag('换一篇', change) : tag('返回原文', () => go('source')))
      const recordLabel = !state.record ? '未记录' : (state.scope === 'paper' ? '论文' : '全部') +
        (noteJobs > 0 ? ' · 整理中' : state.noteAI ? ' · AI 整理' : ' · 本地记录')
      const recordButton = btn(h(Fragment, null, h('span', { className: 'pa-dot' + (state.record ? ' is-on' : '') }), recordLabel), toggleRecord,
        { className: 'pa-quiet pa-record', 'aria-label': pause, 'aria-description': recordLabel, title: recordLabel + ' · ' + pause })
      const toolkit = { compact, sidebar, glossary: () => setGlossary(true), change, recordButton,
        immersed: !!immersion, immerse: immersion ? exit : enter }
      return h(Fragment, null,
        h('div', { className: 'pa-head' + (immersion ? ' is-immersive' : '') + (quiet ? ' is-quiet' : '') },
          h('div', { className: 'pa-symbol', title: 'Paper Atlas' }, h(BookIcon)),
          h('span', { className: 'pa-doc-title', title: paper.title + ' · ' + paper.source }, paper.title),
          actions(recordButton,
            tab === 'source' && immersion && icon('chrome', '收起阅读工具栏', enter, { 'aria-expanded': true }),
            tab === 'source' && (!compact || immersion) && btn(h(Fragment, null, glyph('quiet'), h('span', { className: 'pa-extra' }, immersion ? '退出沉浸' : '沉浸')),
              immersion ? exit : enter, { className: 'pa-quiet pa-immerse', 'aria-pressed': !!immersion,
                'aria-label': immersion ? '退出沉浸' : '沉浸阅读', title: immersion ? '退出沉浸 · Esc' : '沉浸阅读' }),
            (!compact || tab !== 'source') && icon('terms', '术语管理', toolkit.glossary, { 'aria-haspopup': 'dialog' }),
            icon('settings', '伴读设置', () => setConfig(!config), { 'aria-pressed': config }),
            btn(h(Fragment, null, glyph(expanded ? 'exit' : 'focus'), expanded ? '退出专注' : h('span', { className: 'pa-extra' }, '专注')), wide,
              { className: expanded ? 'pa-quiet pa-exit' : 'pa-quiet', 'aria-label': expanded ? '退出专注阅读' : '专注阅读',
                title: expanded ? (immersion ? '退出专注阅读' : '退出专注阅读 · Esc') : '专注阅读' }))),
        offerPdf && !config && tab === 'source' && h('div', { className: 'pa-options' },
          muted('旧版只保存了文字，重新导入同一文件可恢复图表。'),
          actions(tag('补充原版 PDF', change), icon('close', '暂不补充', () => offer(false)))),
        glossary && h(terms.Glossary, { state, send, working, error, close: () => setGlossary(false), jump, ui: { btn, icon, muted } }),
        config && h('div', { className: 'pa-settings' },
          h('div', { className: 'pa-bar' }, h('strong', null, 'Paper Atlas · 伴读设置'), tag('换一篇', change)),
          muted(paper.source + ' · ' + (paper.pageCount || pages.length) + ' 页'),
          !paper.pdf && (/\.pdf$/i.test(paper.source) || /^https:\/\/arxiv\.org/.test(paper.source)) &&
            muted('这是旧版提取的文字。重新导入相同 PDF 可恢复图表和版式，保留原笔记。'),
          paper.pdf && !doc.layout.geometry && muted('未取得可靠的版面坐标。可查看原版，或安装支持 TSV 的 Poppler 后重新导入。'),
          doc.layout.structure && h(StructureStatus, { info: doc.layout.structure }),
          paper.truncated && muted('导读只使用已提取的前 10 万字符。'),
          h(models.Scope, { value: state.scope, change: scope => settings({ scope }) }),
          state.record && line(state.noteAI ? muted('自动整理 · ' + state.noteModel + ' · 剩余 ' + state.allowance + ' 次') :
            muted('后续问答仅保存在本地'),
            state.noteAI ? tag('停止自动整理', () => send({ action: 'stop-notes', paper: paper.id })) :
              tag('开启模型整理', () => send({ action: 'enable-notes', paper: paper.id }))),
          noteJobs > 0 && line(muted('笔记整理中 · 含排队 ' + noteJobs + ' 条'),
            !state.noteAI && tag('停止笔记整理', () => send({ action: 'stop-notes', paper: paper.id }))),
          state.guiding && line(muted('正在生成导读'), tag('停止导读', () => send({ action: 'stop-guide', paper: paper.id }))),
          state.record && tick('提到新 arXiv 论文时自动切换', state.auto, auto => settings({ auto })),
          tick('下次导入 arXiv 时智能解析', state.smart, smart => settings({ smart })),
          line(btn(guide.fallback ? '生成导读' : '重新生成导读', () => send({ action: 'analyze', paper: paper.id }), { disabled: state.guiding }),
            btn('模型用量', () => request({ action: 'usage' })),
            models.active(state) && tag('停止全部模型任务', () => send({ action: 'stop-models', paper: paper.id })))),
        requested && h(models.ModelDialog, { input: requested, state, api, send: dispatch,
          close: () => request(null), ui: { icon, btn, muted } }),
        tab !== 'source' && navigation,
        h(ReadingPane, { state, doc, send, active: tab === 'source', navigation: tab === 'source' && navigation, mode, setMode, size, setSize, warm, setWarm, wide: expanded,
          ask, take, target, settings, fail, flash, toolkit, editAnnotation, listAnnotations: () => go('notes'),
          immersion: { quiet, reveal: () => setImmersion('tools'), exit } }),
        annotation && h(AnnotationEditor, { entry: annotation.entry, close: () => setAnnotation(null), save: async data => {
          if (!await send({ ...data, action: 'annotate', paper: paper.id })) return false
          setAnnotation(null)
          annotation.done?.()
          flash(data.remove ? '批注已删除。' : '批注已保存，可在「笔记」中查看。')
          return true
        } }),
        // Keep the steps, disclosure state, and quiz answers mounted during source checks.
        visitedGuide && h('div', { className: 'pa-essay pa-guide', ref: top, hidden: tab !== 'guide', style: { '--reading-size': size + 'px' } },
          h('section', { key: guide.overview }, h('h2', null, paper.title), guidePanel())),
        tab === 'notes' && h('div', { className: 'pa-essay', style: { '--reading-size': size + 'px' } },
          h('section', null, h('h2', null, paper.title), notesPanel())))
    }

    function apply(ctx) {
      ctx.effect(() => ctx.sidebarRightTabs.register({
        id: name, kind: name, title: () => '论文伴读',
        guide: [{ id: 'read', order: 24, title: () => '论文伴读', description: () => '导入论文，查看交互讲解，整理讨论笔记', icon: BookIcon }],
      }), 'paper-atlas: tab')
      const seat = (key, spec, Component) => ctx.effect(() => ctx.slots.inject(key, () =>
        ctx.slots.register({ name: key, ...spec }, Component)), 'paper-atlas: ' + key)
      seat('conversation.session.header.actions', {
        id: name, order: 40,
        inject: id => ({
          open: () => ctx.sidebarRight.openTabIn(id, name),
          visible: () => ctx.sidebarRight.mounted.getSnapshot() === id,
        }),
      }, Header)
      seat('sidebar.right.pane.tab', {
        key: name,
        inject: id => ({
          visible: () => ctx.sidebarRight.mounted.getSnapshot() === id,
          append: prompt => {
            const binding = ctx.sessions.binding(id)
            return !!binding && binding.ctx.get('conversation')?.input.requestDraftInitialization(binding, {
              prompt, whenDraftExists: 'append',
            }) === 'applied'
          },
        }),
      }, props => h(Reader, { key: props.sessionId, ...props }))
    }

    return { name, inject, apply }
  },
})
