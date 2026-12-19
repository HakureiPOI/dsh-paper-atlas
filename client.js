// DSH loads client bundles as named factories. Use the host's React instance.
window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas',
  factory(require) {
    const { createElement: h, useState, useEffect, useRef, Fragment } = require('react')
    const name = 'dsh-paper-atlas'
    const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight']
    const kinds = { personal: '个人笔记', idea: '灵感', question: '待解决', discussion: '讨论' }
    const ranks = [2, 4, 8, 16, 32, 64, 128]
    const btn = (label, onClick, extra) => h('button', { type: 'button', onClick, ...extra }, label)
    const line = (...items) => h('div', { className: 'pa-row' }, ...items)
    const muted = text => h('div', { className: 'pa-muted' }, text)
    const tick = (text, checked, change) => h('label', { className: 'pa-check' },
      h('input', { type: 'checkbox', checked, onChange: e => change(e.target.checked) }), text)
    const tag = (text, onClick) => btn(text, onClick, { className: 'pa-link' })
    const tabs = (values, current, change) => h('nav', null, ...Object.entries(values).map(([key, title]) =>
      btn(title, () => change(key), { key, 'aria-pressed': current === key })))

    const styles = `
    .paper-atlas{--ink:light-dark(#1b2c2b,#e6efed);--sub:light-dark(#5b706c,#a7bcb7);--edge:light-dark(#dfe7e4,#364744);--pad:light-dark(#f4f7f6,#253330);--teal:light-dark(#056958,#89dec5);--touch:light-dark(#e2f4ed,#1f423a);--base:light-dark(#fff,#191f21);
      color:var(--ink);background:var(--base);box-sizing:border-box;width:100%;height:100%;min-width:0;overflow:auto;overflow-wrap:anywhere;
      font:14px/1.7 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;padding:18px clamp(12px,4%,26px) 42px;text-align:left;scrollbar-width:thin}
    :is(.dark,[data-theme=dark]) .paper-atlas{color-scheme:dark}
    .paper-atlas *{box-sizing:border-box}
    .paper-atlas strong{font-weight:620}
    .paper-atlas :is(button,input,textarea,select){font:inherit;color:inherit}
    .paper-atlas button{border:1px solid var(--edge);background:var(--base);border-radius:9px;padding:6px 11px;line-height:1.5;cursor:pointer;font-weight:500;font-size:13px;white-space:normal;text-align:left}
    .paper-atlas button:hover{background:var(--pad);color:var(--teal)}
    .paper-atlas button:disabled{opacity:.5;cursor:default}
    .paper-atlas :focus-visible{outline:2px solid var(--teal);outline-offset:2px}
    .paper-atlas .pa-main{color:var(--base);background:var(--teal);border-color:var(--teal)}
    .paper-atlas .pa-main:hover{color:var(--base);background:var(--teal);filter:brightness(.9)}
    .paper-atlas .pa-link,.paper-atlas a{color:var(--teal);padding:3px 0;border:0;font-weight:500;font-size:13px;background:none}
    .paper-atlas :is(.pa-link,a):hover{text-decoration:underline;background:none}
    .paper-atlas .pa-badge{color:var(--teal);padding:2px 7px;border-radius:5px;background:var(--touch);font-size:12px}
    .paper-atlas .pa-check{display:flex;align-items:center;gap:7px;cursor:pointer;font-size:13px}
    .paper-atlas input{accent-color:var(--teal)}
    .paper-atlas input[type=checkbox]{width:15px;height:15px;margin:0}
    .paper-atlas :is(textarea,select,input:not([type=checkbox],[type=range])){background:var(--base);border:1px solid var(--edge);border-radius:9px;width:100%;min-width:0;padding:8px 10px;margin:6px 0 9px}
    .paper-atlas textarea{resize:vertical;min-height:88px}
    .paper-atlas p{margin:6px 0 12px;white-space:pre-wrap}
    .paper-atlas h2{font:600 21px/1.42 Georgia,"Noto Serif CJK SC","Songti SC",serif;margin:14px 0 6px;letter-spacing:-.35px}
    .paper-atlas h3{margin:8px 0;font-size:15px;font-weight:600;line-height:1.5}
    .paper-atlas .pa-brand{color:var(--teal);display:flex;gap:7px;align-items:center;font:600 18px Georgia,serif;letter-spacing:-.3px}
    .paper-atlas .pa-muted{color:var(--sub);font-size:12px;margin:4px 0;line-height:1.6}
    .paper-atlas .pa-row{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:7px 0}
    .paper-atlas .pa-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
    .paper-atlas nav{display:flex;flex-wrap:wrap;gap:16px;border-bottom:1px solid var(--edge);margin:10px 0 15px}
    .paper-atlas nav button{border:none;border-radius:0;color:var(--sub);background:none;padding:8px 0;border-bottom:2px solid transparent}
    .paper-atlas nav button[aria-pressed=true]{border-color:var(--teal);color:var(--teal);font-weight:650}
    .paper-atlas .pa-box{padding:12px 15px;border-radius:12px;background:var(--pad);margin:12px 0}
    .paper-atlas .pa-notice{font-size:13px;background:var(--touch);padding:10px 13px;color:var(--teal);margin:10px 0;border-radius:10px}
    .paper-atlas .pa-warn{background:light-dark(#fff3df,#3a2c1e);color:light-dark(#8c4c13,#ffcc8d)}
    .paper-atlas details{border-block-end:1px solid var(--edge);padding:11px 0}
    .paper-atlas summary{cursor:pointer;color:var(--ink);font-weight:550}
    .paper-atlas summary::marker{color:var(--teal)}
    .paper-atlas .pa-item{padding:13px 0;border-bottom:1px solid var(--edge)}
    .paper-atlas blockquote{margin:8px 0;border-left:3px solid var(--teal);padding:3px 12px;color:var(--sub);font-size:13px;white-space:pre-wrap}
    .paper-atlas .pa-reading{font:16px/1.85 Georgia,"Noto Serif CJK SC",serif;white-space:pre-wrap;padding:8px 0 15px;user-select:text;cursor:text}
    .paper-atlas .pa-questions{display:grid;gap:6px;margin:8px 0}
    .paper-atlas .pa-questions button[aria-pressed=true]{background:var(--touch);border-color:var(--teal)}
    .paper-atlas .pa-math{font:italic 22px/1.5 Georgia,serif;text-align:center}
    .paper-atlas input[type=range]{width:100%;margin:12px 0;cursor:pointer}
    .paper-atlas .pa-stat{font-size:22px;color:var(--teal);font-variant-numeric:tabular-nums;font-weight:600}
    .paper-atlas .pa-drop{display:block;padding:18px 12px;border:1px dashed var(--teal);background:var(--pad);border-radius:12px;color:var(--teal);cursor:pointer;text-align:center}
    .paper-atlas .pa-drop:focus-within{outline:2px solid var(--teal)}
    .paper-atlas .pa-drop input[type=file]{position:absolute;width:1px;opacity:0;padding:0}
    .paper-atlas mark{background:light-dark(#ffebac,#7a561e);color:inherit}
    `
    function BookIcon() {
      return h('svg', { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 9l3 1M6 13l3 1M18 9l-3 1' }))
    }

    async function api(session, input) {
      const response = await fetch(new URL('paper-atlas/v1', document.baseURI), {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input, session }),
      })
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('未连接 Paper Atlas，请检查 Web 插件是否已生效。')
      const value = await response.json()
      if (!response.ok) throw new Error(value.error || '连接失败。')
      return value
    }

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
      return btn(h(Fragment, null, h(BookIcon), status.candidate ? '发现论文' : '伴读'), open, {
        title: '打开 Paper Atlas 论文伴读', 'aria-label': '打开论文伴读',
        style: { fontSize: '13px', cursor: 'pointer', background: 'transparent', display: 'inline-flex', alignItems: 'center', padding: '4px 6px', gap: '4px', color: 'inherit', border: 'none', whiteSpace: 'nowrap' },
      })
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
      const [kind, mode] = useState('arxiv')
      const [arxiv, setArxiv] = useState(state.candidate || '')
      const [file, setFile] = useState()
      const [text, setText] = useState('')
      const [ai, setAI] = useState(state.active || state.auto ? state.ai : true)
      const [record, toggle] = useState(state.active ? state.record : true)
      const [auto, setAuto] = useState(state.auto)
      const [reading, setReading] = useState(false)
      const data = kind === 'pdf' ? file : kind === 'arxiv' ? arxiv.trim() : text.trim()
      async function submit(event) {
        event.preventDefault()
        setReading(true)
        try {
          const value = kind === 'pdf' ? await fileData(file) : data
          if (await send({ action: 'open', kind, name: kind === 'pdf' ? file.name : undefined,
            data: value, ai, record, auto: record && auto })) done()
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
        file?.name || '选择或拖入 PDF', muted('最大 20 MiB · 需要可复制的文字层'))
          : kind === 'arxiv' ? h('input', { value: arxiv, placeholder: 'arXiv 链接或编号，如 2106.09685', 'aria-label': 'arXiv 链接或编号',
            onChange: e => setArxiv(e.target.value) })
            : h('textarea', { value: text, rows: 8, placeholder: '首行写论文标题，其余粘贴摘要或正文。', 'aria-label': '论文正文', onChange: e => setText(e.target.value) }),
        h('div', { className: 'pa-box' },
          tick('使用当前会话模型生成导读和自测', ai, setAI),
          muted(ai ? '会发送论文节选，启用记录后也会发送新增问答，可能产生模型费用。' : '本地摘录模式，不额外调用模型。'),
          tick('自动记录本会话后续完整问答', record, toggle),
          muted('切换话题时可暂停。问答和笔记保存在本机 DSH 目录。'),
          record && tick('提到新的 arXiv 论文时自动导入并切换', auto, setAuto)),
        line(h('button', { className: 'pa-main', type: 'submit', disabled: busy || reading || !data },
          busy || reading ? '正在导入…' : '开始伴读'), state.active && btn('取消', done)),
        !state.active && kind === 'arxiv' && !data && (record && auto
            ? btn('等待下一条 arXiv 链接', () => send({ action: 'settings', ai, auto: true, record: true }), { disabled: busy })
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
        const merged = { ...current.current, ...next }
        current.current = merged
        set(merged)
      }
      async function send(input) {
        const id = ++requests.current
        fail('')
        setWorking(true)
        try {
          const result = await api(sessionId, input)
          if (id === requests.current) accept(result)
          return true
        } catch (err) { fail(err.message); return false }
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
          finally { if (!stop) poll = setTimeout(update, current.current?.busy || current.current?.importing ? 1000 : 2600) }
        }
        update()
        return () => { stop = true; clearTimeout(poll) }
      }, [sessionId, working, visible])
      useEffect(() => () => clearTimeout(timer.current), [])
      const doc = state?.doc
      const swap = value => { change(value); root.current.scrollTop = 0; fail('') }
      return h('div', { className: 'paper-atlas', ref: root },
        h('style', null, styles),
        h('div', { className: 'pa-bar' },
          h('div', { className: 'pa-brand' }, h(BookIcon), 'Paper Atlas'),
          doc && !importing && tag('换一篇', () => swap(true))),
        (error || state?.error) && h('div', { className: 'pa-notice pa-warn', role: 'alert' },
          error || state.error, ' ', tag('刷新', () => send({ action: 'state' }))),
        message && h('div', { className: 'pa-notice', role: 'status', style: { position: 'sticky', top: 0, zIndex: 1 } }, message),
        !state ? muted('正在连接当前会话…')
          : state.importing && !working ? line(muted('正在获取论文…'),
              state.auto && tag('停止自动导入', () => send({ action: 'settings', auto: false })))
            : !doc && state.auto && !state.candidate ? h('div', { className: 'pa-box' },
                h('strong', null, '等待对话中的 arXiv 链接'),
                h('p', null, '在对话里发送论文链接或 arXiv:2106.09685 这样的编号。论文导入后，自动记录从该轮开始的讨论。'),
                muted(state.ai ? '将使用当前会话模型生成导读和讨论笔记。' : '本地摘录模式，不额外调用模型。'),
                tag('停止等待', () => send({ action: 'settings', ai: false, auto: false, record: false })))
            : !doc || importing ? h(Importer, { key: String(state.auto) + state.candidate, state, busy: working, send, done: () => swap(false), fail })
              : h(Fragment, null,
                state.candidate && h('div', { className: 'pa-notice' }, '对话提到 arXiv ' + state.candidate + ' ', tag('查看', () => swap(true))),
                h(Paper, { key: doc.paper.id, doc, state, send, flash, fail, append, root, working })))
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

    function Editor({ note, working, save, cancel }) {
      const [draft, set] = useState(note)
      const field = key => ({ value: draft[key] || '', onChange: e => set({ ...draft, [key]: e.target.value }) })
      return h('form', { className: 'pa-box', onSubmit: e => { e.preventDefault(); save(draft) } },
        h('strong', null, draft.id ? '编辑笔记' : '新笔记'),
        h('select', { ...field('kind'), 'aria-label': '笔记类型' },
          ...Object.entries(kinds).map(([value, label]) => h('option', { key: value, value }, label))),
        h('input', { ...field('title'), 'aria-label': '笔记标题', placeholder: '标题', maxLength: 160, required: true }),
        h('textarea', { ...field('body'), 'aria-label': '笔记正文', placeholder: '写下你的理解…', rows: 6, maxLength: 8000, required: true }),
        draft.page && muted('关联原文第 ' + draft.page + ' 页'),
        line(h('button', { type: 'submit', className: 'pa-main', disabled: working }, '保存笔记'), btn('取消', cancel)))
    }

    function Paper({ doc, state, send, flash, fail, append, root, working }) {
      const { paper, notes, guide } = doc
      const { pages } = paper
      const [tab, setTab] = useState('guide')
      const [index, setIndex] = useState(0)
      const [needle, search] = useState('')
      const [selection, select] = useState('')
      const [rank, setRank] = useState(8)
      const [draft, edit] = useState(null)
      const [removeId, remove] = useState('')
      const [includeTranscript, include] = useState(false)
      const top = useRef()
      const lora = /2106\.09685/.test(paper.source) || /\bLoRA\b/i.test(paper.title)
      const labPage = pages.find(p => /low.rank.parametrized update|W0\s*\+\s*BA|ΔW\s*=\s*BA/i.test(p.text))?.number
      const page = pages[index]
      const excerpt = selection || page.text.slice(0, 1100)
      const go = next => {
        setTab(next)
        requestAnimationFrame(() => { if (root.current && top.current) root.current.scrollTop +=
          top.current.getBoundingClientRect().top - root.current.getBoundingClientRect().top - 6 })
      }
      function jump(number, quote = '') {
        const found = pages.findIndex(p => p.number === number)
        if (found < 0) return
        setIndex(found)
        select('')
        search(quote)
        go('source')
      }
      const take = (seed = {}) => {
        if (draft) { go('notes'); flash('请先保存或取消正在编辑的笔记。'); return }
        edit({ kind: 'personal', title: '', body: '', ...seed })
        go('notes')
      }
      const settings = options => send({ action: 'settings', ...options })
      async function ask(question, number, r, quoted) {
        const source = pages.find(p => p.number === number)
        const text = quoted || source?.text.slice(0, 1100) || guide.overview
        const marker = '[PaperAtlas:' + paper.id + ':p' + (number || 0) + (r ? ':r' + r : '') + ']'
        const prompt = ['','论文《' + paper.title + '》' + (number ? ' 第 ' + number + ' 页' : '') + ' ' + marker,
          source ? '原文节选' : '导读节选', '「' + text.slice(0, 2500) + '」', question].join('\n')
        try {
          if (append(prompt)) return flash('已附上出处并加入输入框，确认后发送。')
          await navigator.clipboard.writeText(prompt)
          flash('当前输入框不可用，已复制问题和出处。')
        } catch { fail('请回到当前会话，等输入框可用后重试。') }
      }
      async function download(format) {
        try {
          const { content } = await api(state.session, { action: 'export', paper: paper.id, format, includeTranscript })
          const blob = new Blob([content], { type: (format === 'html' ? 'text/html' : 'text/markdown') + ';charset=utf-8' })
          const a = document.createElement('a')
          a.href = URL.createObjectURL(blob)
          a.download = paper.title.slice(0, 72).replace(/[\\/:*?"<>|]/g, '-') + '-笔记.' + format
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        } catch (e) { fail(e.message) }
      }
      const origin = (n, quote) => n && tag('原文 · 第 ' + n + ' 页 ↗', () => jump(n, quote))
      function guidePanel() {
        return h(Fragment, null,
          guide.fallback && h('div', { className: 'pa-notice' },
            state.busy ? '正在生成导读，可以先读原文。' : guide.reason + '，以下为原文摘录。',
            state.ai && !state.busy && tag('重新生成', () => send({ action: 'analyze', paper: paper.id }))),
          h('div', { className: 'pa-box' }, h('strong', null, guide.fallback ? '原文速览' : '核心思路'),
            h('p', null, guide.overview)),
          lora && h(Lab, { rank, setRank, ask, take, page: labPage }),
          ...guide.sections.map((s, i) => h('details', { key: s.title + i, open: i === 0 },
            h('summary', null, String(i + 1).padStart(2, '0') + '　' + s.title), h('p', null, s.body),
            s.steps?.length > 0 && h(Steps, { items: s.steps }),
            s.quote && h('blockquote', null, s.quote),
            line(origin(s.page, s.quote), tag('加入追问', () => ask('请结合原文逐步解释「' + s.title + '」。', s.page, null, s.quote)),
              tag('记笔记', () => take({ title: s.title, page: s.page, body: s.quote || '' }))))),
          h('h3', null, '可以继续追问'),
          h('div', { className: 'pa-questions' }, ...guide.questions.map((q, i) => btn(q + ' ↗', () => ask(q), { key: i }))),
          guide.quiz?.length > 0 && h('div', null, h('h3', null, '理解自测'),
            ...guide.quiz.map(q => h(Quiz, { key: q.question, item: q, jump }))),
          !guide.fallback && muted('模型基于论文节选生成，引用与推断请对照原文。'))
      }
      function sourcePanel() {
        // Model quotations use normalized whitespace, but the PDF retains line breaks.
        const pattern = needle.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
        const expression = pattern && new RegExp(pattern, 'iu')
        const match = expression && expression.exec(page.text)
        const hits = expression && pages.filter(p => expression.test(p.text))
        return h(Fragment, null,
          h('input', { type: 'search', 'aria-label': '搜索原文', placeholder: '搜索原文', value: needle, maxLength: 320,
            onChange: e => {
              const q = e.target.value
              search(q)
              const i = pages.findIndex(p => p.text.toLowerCase().replace(/\s+/g, ' ').includes(q.toLowerCase().replace(/\s+/g, ' ')))
              if (q && i >= 0) { setIndex(i); select('') }
            } }),
          !!expression && line(muted(hits.length + ' 页匹配'), ...hits.slice(0, 12).map(p =>
            btn('p.' + p.number, () => jump(p.number, needle), { key: p.number }))),
          h('div', { className: 'pa-bar' }, btn('上一页', () => jump(pages[index - 1].number), { disabled: index === 0 }),
            h('select', { 'aria-label': '选择页码', style: { width: 'auto' }, value: page.number, onChange: e => jump(Number(e.target.value)) },
              ...pages.map(p => h('option', { value: p.number, key: p.number }, '第 ' + p.number + ' 页'))),
            btn('下一页', () => jump(pages[index + 1].number), { disabled: index === pages.length - 1 })),
          h('div', { className: 'pa-box', style: { position: 'sticky', top: 0 } },
            muted(selection ? '已选中 ' + selection.length + ' 字' : '可选中一段原文，或引用本页开头。'),
            line(btn('加入追问', () => ask('请解释这段文字的含义和它在论文中的作用。', page.number, null, excerpt)),
              tag('摘录到笔记', () => take({ title: '第 ' + page.number + ' 页摘录', page: page.number, body: excerpt })))),
          h('article', { className: 'pa-reading', onPointerUp: e => {
            const range = e.currentTarget.ownerDocument.getSelection()
            select(range && e.currentTarget.contains(range.anchorNode) && e.currentTarget.contains(range.focusNode) ? range.toString().trim().slice(0, 2500) : '')
          } }, match ? h(Fragment, null, page.text.slice(0, match.index),
            h('mark', null, match[0]), page.text.slice(match.index + match[0].length)) : page.text))
      }
      function notesPanel() {
        return h(Fragment, null,
          draft ? h(Editor, { note: draft, working, cancel: () => edit(null), save: async value => {
            if (await send({ ...value, action: 'save', paper: paper.id })) { edit(null); flash('笔记已保存。') }
          } }) : btn('＋ 新笔记', () => take()),
          !notes.length && muted(state.record ? '下一轮问答完成后，讨论笔记会自动出现在这里。' : '记录已暂停，仍可手动写笔记。'),
          ...[...notes].reverse().map(n => h('div', { className: 'pa-item', key: n.id },
            line(h('span', { className: 'pa-badge' }, kinds[n.kind]), muted([n.turn != null && '对话第 ' + n.turn + ' 轮',
              n.edited ? '手动编辑' : n.fallback ? '本地摘录' : '模型整理'].filter(Boolean).join(' · '))),
            h('strong', null, n.title), h('p', null, n.body),
            n.quote && h('blockquote', null, n.quote),
            n.question && h('details', null, h('summary', null, '查看这轮问答'), h('p', null, n.question), h('p', null, n.answer)),
            line(origin(n.page, n.quote),
              n.snapshot && lora && tag('回放 r = ' + n.snapshot.rank, () => { setRank(n.snapshot.rank); go('guide') }),
              tag('编辑', () => take(n)),
              n.fallback && state.ai && !n.edited && tag('重新整理', () => send({ action: 'retry', paper: paper.id, id: n.id })),
              tag('删除', () => remove(n.id))),
            removeId === n.id && line(btn('确认删除这条笔记', () => send({ action: 'remove', paper: paper.id, id: n.id })),
              btn('取消', () => remove(''))))),
          h('div', { className: 'pa-box' }, h('strong', null, '保存副本'),
            muted('包含导读和笔记正文，可能含问答摘录。HTML 还包含已提取的论文正文。'),
            tick('附上记录的问答原文', includeTranscript, include),
            line(btn('下载 Markdown', () => download('md')), btn('下载 HTML', () => download('html'))),
            doc.externalEdit && muted('发现外部修改，已保留原 notes.md，新版另存为 notes.generated.md。')))
      }
      return h(Fragment, null,
        h('h2', null, paper.title),
        muted(paper.source + ' · ' + pages.length + ' 页文字'),
        paper.truncated && h('div', { className: 'pa-notice pa-warn' }, '长文已截断，当前只展示已解析部分。'),
        line(h('span', { className: 'pa-badge' }, state.busy ? '整理中…' : state.record ? '● 正在记录' : '记录已暂停'),
          tag(state.record ? '暂停' : '继续记录', () => settings({ record: !state.record }))),
        h('details', null, h('summary', null, '伴读设置'),
          tick('使用当前模型整理导读和讨论', state.ai, ai => settings({ ai })),
          muted('启用后论文节选和新增问答会交给当前模型，可能产生费用。'),
          tick('提到新 arXiv 论文时自动切换', state.auto, auto => settings({ auto })),
          muted('只在记录开启时生效。暂停后不记录新的问答。'),
          state.ai && btn('重新生成导读', () => send({ action: 'analyze', paper: paper.id }), { disabled: state.busy > 0 })),
        h('div', { ref: top }, tabs({ guide: '讲解', source: '原文', notes: '笔记 ' + notes.length }, tab, go)),
        tab === 'source' ? sourcePanel() : tab === 'notes' ? notesPanel() : guidePanel())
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
