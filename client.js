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
    /* The sidebar is the viewport. Only the page and the prose panes scroll. */
    .paper-atlas{--prose:Georgia,"Iowan Old Style","Songti SC","Noto Serif CJK SC",serif;--sheet:light-dark(#fbfbf7,#181e1c);container-type:inline-size;position:relative}
    .paper-atlas.pa-ready{padding:0;display:flex;flex-direction:column;overflow:hidden;min-height:0}
    .paper-atlas.pa-wide{position:fixed;inset:0;z-index:10000;margin:0;border:0;width:100vw;height:100dvh;max-width:none;max-height:none}
    .paper-atlas [hidden]{display:none!important}
    .paper-atlas .pa-head,.paper-atlas .pa-switch,.paper-atlas .pa-controls,.paper-atlas .pa-pager,.paper-atlas .pa-options,.paper-atlas .pa-find,.paper-atlas .pa-actions,.paper-atlas .pa-cluster{display:flex;align-items:center;gap:6px;min-width:0;flex-shrink:0}
    .paper-atlas .pa-head,.paper-atlas .pa-switch,.paper-atlas .pa-controls,.paper-atlas .pa-pager,.paper-atlas .pa-options,.paper-atlas .pa-find{padding:6px 15px;justify-content:space-between}
    .paper-atlas .pa-head{padding-top:10px;padding-bottom:3px;gap:9px}
    .paper-atlas .pa-symbol{display:flex;align-items:center;justify-content:center;color:var(--teal);flex-shrink:0}
    .paper-atlas .pa-doc-title{flex:1;font:600 15px/1.5 var(--prose);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .paper-atlas .pa-icon,.paper-atlas .pa-quiet{display:inline-flex;align-items:center;justify-content:center;padding:5px 6px;gap:5px;background:transparent;color:var(--sub);border:0;border-radius:6px;flex-shrink:0;line-height:1.45;min-height:29px;font-size:12px;white-space:nowrap}
    .paper-atlas .pa-icon{min-width:29px}
    .paper-atlas .pa-icon[aria-pressed=true],.paper-atlas .pa-quiet[aria-pressed=true]{background:var(--touch);color:var(--teal)}
    .paper-atlas :is(.pa-icon,.pa-quiet):hover{background:var(--pad);color:var(--teal)}
    .paper-atlas .pa-dot{border-radius:50%;height:7px;width:7px;background:var(--sub)}
    .paper-atlas .pa-dot.is-on{background:#139575;box-shadow:0 0 0 3px var(--touch)}
    .paper-atlas .pa-switch{padding-block:0;min-height:42px;border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-toolbar{flex-shrink:0}
    .paper-atlas .pa-switch nav{gap:20px;margin:0;border:none}
    .paper-atlas .pa-switch nav button{font-size:14px;padding:10px 1px 8px;white-space:nowrap}
    .paper-atlas .pa-cluster{gap:1px;padding:3px;background:var(--pad);border-radius:8px}
    .paper-atlas .pa-cluster button{border:0;padding:4px 10px;color:var(--sub);background:transparent;font-size:12px;line-height:1.5;border-radius:6px;white-space:nowrap}
    .paper-atlas .pa-cluster button:hover{color:var(--teal)}
    .paper-atlas .pa-cluster button[aria-pressed=true]{color:var(--teal);font-weight:650;background:var(--base);box-shadow:0 1px 4px #0b3d3020}
    .paper-atlas .pa-options,.paper-atlas .pa-controls,.paper-atlas .pa-find{flex-wrap:wrap;border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-actions{gap:2px}
    .paper-atlas .pa-settings{padding:8px 18px 15px;overflow:auto;max-height:46%;border-bottom:1px solid var(--edge);flex-shrink:0;background:var(--sheet)}
    .paper-atlas .pa-settings .pa-check{padding-block:5px}
    .paper-atlas .pa-settings .pa-muted{margin:0 0 8px 22px}
    .paper-atlas.pa-ready>.pa-notice{margin:6px 12px;flex-shrink:0}
    .paper-atlas .pa-reader{min-height:0;display:flex;flex:1;flex-direction:column;--reading-size:18px}
    .paper-atlas .pa-canvas{display:grid;min-height:0;flex:1;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
    .paper-atlas .pa-canvas.is-pair{grid-template-rows:minmax(0,41fr) minmax(0,59fr)}
    .paper-atlas .pa-paper-view{min-width:0;overflow:auto;position:relative;background:light-dark(#e9edec,#101413);overscroll-behavior:contain;scrollbar-width:thin}
    .paper-atlas .pa-leaf{position:relative;margin:0 auto;background:white;box-shadow:0 1px 9px #081b1918}
    .paper-atlas .pa-leaf img{display:block;margin:0;width:100%;height:auto;user-select:none;max-width:none}
    .paper-atlas .pa-overlay{position:absolute;background:transparent;border-radius:2px;border:0;min-width:0;min-height:0;padding:0;cursor:pointer;outline-offset:0}
    .paper-atlas .pa-overlay:hover,.paper-atlas .pa-overlay.is-current{background:rgba(27,158,126,.105);outline:1px solid #18826480}
    .paper-atlas .pa-overlay.is-current{background:#f5c33133;outline-color:#b5893255}
    .paper-atlas .pa-text-view{min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;background:var(--sheet);scrollbar-width:thin;scroll-padding-block:16px}
    .paper-atlas .pa-reading{padding:20px clamp(19px,5%,48px) 56px;max-width:47em;margin:auto;font:var(--reading-size)/1.83 var(--prose);white-space:normal;letter-spacing:0}
    .paper-atlas .pa-reading .pa-para{position:relative;padding:5px 8px;margin:0 -8px .65em;cursor:text;border-radius:5px}
    .paper-atlas .pa-reading .pa-para:hover{background:light-dark(#17322a06,#ebfff308)}
    .paper-atlas .pa-reading .pa-para.is-current{background:light-dark(#ebf4ef,#243c35);box-shadow:inset 2px 0 var(--teal)}
    .paper-atlas .pa-para p{font:inherit;margin:0;white-space:pre-line;overflow-wrap:anywhere;user-select:text}
    .paper-atlas .pa-para p[lang=en]{line-height:1.73;font-size:1.055em;hyphens:auto}
    .paper-atlas .pa-para p[lang=zh]{letter-spacing:.017em;line-height:1.95}
    .paper-atlas .pa-para p.pa-translation{margin-top:.45em;color:light-dark(#275d53,#b3d9cb);padding-left:.84em;border-left:2px solid light-dark(#c1d9d0,#467365)}
    .paper-atlas .pa-para.is-heading{font-size:1.15em;font-weight:650;line-height:1.45;margin-top:.35em;margin-bottom:.35em}
    .paper-atlas .pa-para.is-heading p.pa-translation{font-size:.9em;font-weight:500}
    .paper-atlas .pa-para.is-heading p{line-height:1.48}
    .paper-atlas .pa-para.is-caption{font-size:.9em;color:var(--sub)}
    .paper-atlas .pa-label{display:flex;align-items:center;justify-content:space-between;gap:12px;font:500 11px/1.5 system-ui,sans-serif;color:var(--sub);letter-spacing:.08em;margin-bottom:12px}
    .paper-atlas .pa-label:after{content:"";background:var(--edge);height:1px;flex:1}
    .paper-atlas .pa-retry{font:13px/1.7 system-ui,sans-serif;margin-bottom:14px;color:var(--teal)}
    .paper-atlas .pa-pager{justify-content:space-between;flex-wrap:wrap;border-top:1px solid var(--edge);padding-block:7px;font-variant-numeric:tabular-nums}
    .paper-atlas .pa-pager select{width:auto;background:transparent;margin:0;padding:3px;font-size:13px;max-width:108px;border:0;cursor:pointer}
    .paper-atlas .pa-pager .pa-quiet,.paper-atlas .pa-cluster button{font-size:13px}
    .paper-atlas .pa-pager .pa-quiet{color:var(--teal)}
    .paper-atlas .pa-find input[type=search]{margin:0;padding:5px 8px;flex:1;min-width:85px}
    .paper-atlas .pa-info{padding:35px 24px;text-align:center;font:14px/1.75 system-ui,sans-serif;color:var(--sub)}
    .paper-atlas .pa-page-progress{height:2px;flex-shrink:0;background:var(--pad)}
    .paper-atlas .pa-page-progress span{display:block;background:var(--teal);height:100%;transition:width .16s}
    .paper-atlas .pa-essay{overflow:auto;min-height:0;flex:1;padding:20px clamp(16px,4%,40px) 50px;background:var(--sheet)}
    .paper-atlas .pa-essay>section{max-width:700px;margin:auto;user-select:text;line-height:1.8}
    .paper-atlas .pa-essay h2{font-size:clamp(21px,4.6cqi,29px);line-height:1.4;margin-top:0}
    .paper-atlas .pa-essay p,.paper-atlas .pa-essay blockquote{font:var(--reading-size,17px)/1.95 var(--prose)}
    .paper-atlas .pa-essay summary{font-size:16px}
    .paper-atlas .pa-essay .pa-box{border:1px solid var(--edge);background:var(--base);padding:15px 18px}
    .paper-atlas .pa-essay .pa-item{padding:21px 0}
    .paper-atlas .pa-essay .pa-link{font-size:13px}
    .paper-atlas .pa-essay .pa-lead{margin:20px 0 26px}
    .paper-atlas .pa-lead strong{color:var(--teal);font-size:13px}
    .paper-atlas .pa-level{font-size:12px;color:var(--sub);min-width:32px;text-align:center;font-variant-numeric:tabular-nums}
    .paper-atlas.pa-warm{--base:light-dark(#fbf5e9,#26221c);--sheet:light-dark(#faf2e1,#211f1b);--ink:light-dark(#382f28,#f4e8d5);--edge:light-dark(#dfd5c3,#514435);--pad:light-dark(#eee6d6,#382f26)}
    @container (min-width:850px){
      .paper-atlas .pa-canvas.is-pair{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
      .paper-atlas .pa-leaf{max-width:calc(1100px * var(--zoom,1))}
      .paper-atlas .pa-head,.paper-atlas .pa-switch,.paper-atlas .pa-controls,.paper-atlas .pa-pager{padding-inline:28px}
      .paper-atlas .pa-head{padding-block:11px 6px}
      .paper-atlas .pa-toolbar{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--edge)}
      .paper-atlas .pa-toolbar .pa-controls,.paper-atlas .pa-toolbar .pa-switch{border:0}
      .paper-atlas .pa-toolbar .pa-controls{border-left:1px solid var(--edge)}
      .paper-atlas .pa-toolbar .pa-switch nav button{padding-block:13px 10px}
      .paper-atlas .pa-doc-title{font-size:18px}
      .paper-atlas .pa-reading{padding-top:30px}
    }
    @container (max-width:454px){
      .paper-atlas .pa-head,.paper-atlas .pa-switch,.paper-atlas .pa-controls,.paper-atlas .pa-pager{padding-inline:9px;gap:4px}
      .paper-atlas .pa-switch nav{gap:12px}
      .paper-atlas .pa-cluster button{padding:4px 7px}
      .paper-atlas .pa-extra{display:none}
      .paper-atlas .pa-actions{gap:0}
      .paper-atlas .pa-head .pa-doc-title{font-size:14px}
      .paper-atlas .pa-reading{padding:13px 17px 35px}
    }
    @container (max-width:330px){
      .paper-atlas .pa-switch{flex-wrap:wrap;padding-bottom:4px}
      .paper-atlas .pa-head .pa-symbol{display:none}
      .paper-atlas .pa-icon{min-width:24px;padding:4px}
    }
    `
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
      const oldSource = !state.doc?.paper.pdf && state.doc?.paper.source || ''
      const [kind, mode] = useState(!state.candidate && /\.pdf$/i.test(oldSource) ? 'pdf' : 'arxiv')
      const [arxiv, setArxiv] = useState(state.candidate || (oldSource.startsWith('https://arxiv.org/abs/') ? oldSource : ''))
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
        file?.name || '选择或拖入 PDF', muted('最大 20 MiB · 保留原版图片与公式'))
          : kind === 'arxiv' ? h('input', { value: arxiv, placeholder: 'arXiv 链接或编号，如 2106.09685', 'aria-label': 'arXiv 链接或编号',
            onChange: e => setArxiv(e.target.value) })
            : h('textarea', { value: text, rows: 8, placeholder: '首行写论文标题，其余粘贴摘要或正文。', 'aria-label': '论文正文', onChange: e => setText(e.target.value) }),
        h('div', { className: 'pa-box' },
          tick('使用当前会话模型生成导读、自测和翻译', ai, setAI),
          muted(ai ? '导读发送节选，双语或译文按页发送文字。启用记录后也会发送新增问答，可能产生费用。' : '本地摘录模式，不额外调用模型。'),
          tick('自动记录本会话后续完整问答', record, toggle),
          muted('PDF、译文、问答和笔记保存在 DSH 主机，换话题时可暂停记录。'),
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
      const [expanded, setExpanded] = useState(false)
      const [size, setSize] = useState(() => preference('size', 18))
      const [warm, setWarm] = useState(() => preference('warm', false))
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
        const escape = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeWide() } }
        const focus = setInterval(() => { if (!visible()) closeWide() }, 250)
        document.addEventListener('keydown', escape, true)
        return () => { clearInterval(focus); document.removeEventListener('keydown', escape, true) }
      }, [expanded, visible])
      const swap = value => { closeWide(); change(value); if (root.current) root.current.scrollTop = 0; fail('') }
      const ready = doc && !importing && !(state.importing && !working)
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
                h('p', null, '在对话里发送论文链接或 arXiv:2106.09685 这样的编号。论文导入后，自动记录从该轮开始的讨论。'),
                muted(state.ai ? '将使用当前会话模型生成导读和讨论笔记。' : '本地摘录模式，不额外调用模型。'),
                tag('停止等待', () => send({ action: 'settings', ai: false, auto: false, record: false })))
            : !doc || importing ? h(Importer, { key: String(state.auto) + state.candidate, state, busy: working, send, done: () => swap(false), fail })
              : h(Fragment, null,
                state.candidate && h('div', { className: 'pa-notice' }, '对话提到 arXiv ' + state.candidate + ' ', tag('查看', () => swap(true))),
                h(Paper, { key: doc.paper.id + String(doc.paper.pdf), doc, state, send, flash, fail, append, root, working, expanded, setExpanded, closeWide,
                  size, setSize, warm, setWarm, change: () => swap(true) })))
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

    const paths = {
      prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', minus: 'M5 12h14', plus: 'M12 5v14M5 12h14',
      focus: 'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
      exit: 'M4 8h4V4m12 4h-4V4M8 20v-4H4m12 4v-4h4',
      settings: 'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m4 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      find: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
      note: 'M5 4h11l3 3v13H5zM8 10h7m-7 4h5',
      ask: 'M4 5h16v12H9l-5 4V5zm5 5.9h.1m3 0h.1m3 0h.1',
      close: 'M6 6l12 12M18 6 6 18', save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    }
    const glyph = key => h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[key] }))
    const icon = (name, title, onClick, extra = {}) => btn(glyph(name), onClick,
      { className: 'pa-icon', title, 'aria-label': title, ...extra })
    const actions = (...children) => h('div', { className: 'pa-actions' }, ...children)
    const choices = (name, labels, active, pick) => h('div', { className: 'pa-cluster', role: 'group', 'aria-label': name },
      ...Object.entries(labels).map(([key, label]) => btn(label, () => pick(key), { key, 'aria-pressed': key === active })))
    const condensed = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    const pageNumbers = paper => paper.pdf ? Array.from({ length: paper.pageCount }, (_, i) => i + 1) : paper.pages.map(p => p.number)
    function preference(key, fallback) {
      try { return JSON.parse(localStorage.getItem('paper-atlas:' + key)) ?? fallback } catch { return fallback }
    }
    function remember(key, value) {
      try { localStorage.setItem('paper-atlas:' + key, JSON.stringify(value)) } catch {}
    }
    function saveFile(blob, filename) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = filename.replace(/[\\/:*?"<>|]/g, '-')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }
    function highlighted(text, query) {
      const literal = query.trim().slice(0, 320)
      if (!literal) return text
      const pattern = literal.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
      const m = new RegExp(pattern, 'iu').exec(text)
      return !m ? text : h(Fragment, null, text.slice(0, m.index), h('mark', null, m[0]), text.slice(m.index + m[0].length))
    }
    function ReadingPane({ doc, state, active, ask, take, target, mode, setMode, size, setSize, warm, setWarm, settings, fail, wide, navigation }) {
      const { paper } = doc
      const numbers = pageNumbers(paper)
      const key = paper.id + ':page'
      const [number, setNumber] = useState(() => {
        const saved = preference(key)
        return numbers.includes(saved) ? saved : numbers[0]
      })
      const index = numbers.indexOf(number)
      const [page, setPage] = useState(null)
      const [problem, setProblem] = useState('')
      const [reload, setReload] = useState(0)
      const [lang, setLang] = useState(null)
      const [translated, setTranslated] = useState(null)
      const [translationError, setTranslationError] = useState('')
      const [retry, setRetry] = useState(0)
      const [manualZoom, magnify] = useState(null)
      const [tools, show] = useState('')
      const [needle, search] = useState('')
      const [quote, setQuote] = useState('')
      const [selected, select] = useState(-1)
      const [selection, selectText] = useState('')
      const [showAll, reveal] = useState(false)
      const sheet = useRef(), textView = useRef(), pageImage = useRef(), atRow = useRef(0)
      const data = page?.number === number ? page : null
      const rows = data?.rows || []
      // Fit the actual printable area. Reading a two-column paper should not
      // require horizontal scrolling unless the user explicitly zooms in.
      const margins = (data?.blocks || []).filter(b => b.w > .08 && b.text.length > 20)
        .map(b => Math.min(b.x, 1 - b.x - b.w))
      const fit = Math.round(100 / (1 - Math.max(0, Math.min(.165, ...margins) - .025) * 2))
      const zoom = manualZoom ?? (margins.length ? fit : 100)
      const language = lang || data?.language || 'en'
      const pairs = doc.translations?.[number] || data?.translated || (translated?.number === number && translated.rows)
      const showPDF = paper.pdf && mode !== 'read' && !data?.issue
      const showText = mode !== 'pdf' || !!data?.issue
      const need = !!(data && rows.length && !pairs && lang && (lang === 'both' || lang !== data.language))
      const request = { paper: paper.id, page: number }
      const query = needle || quote
      const findKey = condensed(needle)
      const hits = findKey ? paper.pages.filter(p => condensed(p.text).includes(findKey) ||
        doc.translations?.[p.number]?.some(r => condensed(r.zh).includes(findKey) || condensed(r.en).includes(findKey))).map(p => p.number) : []
      const matches = text => {
        const k = condensed(text)
        return k ? rows.findIndex((r, i) => condensed(r.text).includes(k.slice(0, 45)) ||
          pairs && (condensed(pairs[i]?.zh || '').includes(k) || condensed(pairs[i]?.en || '').includes(k))) : -1
      }
      function move(n, from = '') {
        if (!numbers.includes(n)) return
        setNumber(n)
        remember(key, n)
        setQuote(from)
        atRow.current = 0
        select(-1)
        selectText('')
        reveal(false)
      }
      function scrollToRow(i, pane = 'both') {
        if (i < 0) return
        requestAnimationFrame(() => {
          if (pane !== 'text') {
            const el = textView.current?.querySelector('[data-row="' + i + '"]')
            if (el) textView.current.scrollTop += el.getBoundingClientRect().top - textView.current.getBoundingClientRect().top - 18
          }
          if (pane !== 'pdf') {
            const box = data?.blocks?.[rows[i]?.block]
            const target = sheet.current
            if (!target || !box) return
            const width = pageImage.current.offsetWidth, height = pageImage.current.offsetHeight
            const caption = /^(fig(?:ure)?\.?|图)\s*\d+/i.test(box.text)
            const offset = height * box.y - Math.max(15, (target.clientHeight - height * box.h) * (caption ? .88 : .36))
            target.scrollTop = offset < target.clientHeight * .18 ? 0 : offset
            const center = (target.scrollWidth - target.clientWidth) / 2
            const fits = box.x * width >= center && (box.x + box.w) * width <= center + target.clientWidth
            target.scrollLeft = fits ? center : Math.max(0, width * (box.x + box.w / 2) - target.clientWidth / 2)
          }
        })
      }
      function pick(i, pane) {
        select(i)
        selectText('')
        scrollToRow(i, pane)
      }
      function setLanguage(next) {
        if (next === lang && translationError) setRetry(retry + 1)
        setLang(next)
        setTranslationError('')
        if (mode === 'pdf') setMode('pair')
        selectText('')
      }
      // Keep the current paragraph in view when a translation arrives or
      // typography changes. Respect scrolling after a previous selection.
      const rememberRow = () => {
        const view = textView.current
        if (!view) return
        const y = view.getBoundingClientRect().top + 32
        const row = Array.from(view.querySelectorAll('[data-row]')).find(el => el.getBoundingClientRect().bottom > y)
        if (row) atRow.current = +row.dataset.row
      }
      useEffect(() => {
        if (active && showText && atRow.current > 0) scrollToRow(atRow.current, 'pdf')
      }, [language, !!pairs, size])
      useEffect(() => {
        if (!target) return
        search('')
        show('')
        move(target.number, target.quote)
        if (mode === 'pdf') setMode('pair')
      }, [target])
      useEffect(() => {
        if (target?.number === number && data && quote) {
          const i = matches(quote)
          if (i >= 0) pick(i)
        }
      }, [target, number, data, quote])
      useEffect(() => {
        const c = new AbortController()
        setProblem('')
        setPage(null)
        setTranslated(null)
        setTranslationError('')
        api(state.session, { ...request, action: 'page' }, c.signal)
          .then(value => { if (!c.signal.aborted) setPage({ ...value, number }) })
          .catch(e => { if (!c.signal.aborted) setProblem(e.message) })
        return () => c.abort()
      }, [number, reload])
      useEffect(() => {
        if (!active || !showText || !need || !state.ai) return
        let stale = false
        setTranslationError('')
        const timer = setTimeout(async () => {
          try {
            const result = await api(state.session, { ...request, action: 'translate' })
            if (!stale) setTranslated({ number, rows: result.translated })
          } catch (e) { if (!stale) setTranslationError(e.message) }
        }, 380)
        return () => { stale = true; clearTimeout(timer) }
      }, [active, showText, need, state.ai, number, retry])
      useEffect(() => {
        if (!active) return
        if (selected >= 0) scrollToRow(selected)
        else if (sheet.current) {
          const target = sheet.current
          target.scrollLeft = (target.scrollWidth - target.clientWidth) / 2
        }
      }, [active, mode, wide, zoom, data])
      useEffect(() => {
        if (textView.current) textView.current.scrollTop = 0
        if (sheet.current) sheet.current.scrollTop = 0
      }, [number])
      useEffect(() => {
        if (!needle || !data) return
        const i = matches(needle)
        if (i >= 0) pick(i)
      }, [needle, data])
      const onPage = n => { search(''); move(n) }
      function keyboard(event) {
        if (event.target.matches('input,select,textarea,button') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
        if (offset && numbers[index + offset] && !(event.target === sheet.current && sheet.current.scrollWidth > sheet.current.clientWidth)) {
          event.preventDefault()
          onPage(numbers[index + offset])
        }
      }
      const find = q => {
        search(q)
        selectText('')
        setQuote('')
        const k = condensed(q)
        if (!k) { select(-1); return }
        const first = paper.pages.find(p => condensed(p.text).includes(k) ||
          doc.translations?.[p.number]?.some(r => condensed(r.zh).includes(k) || condensed(r.en).includes(k)))
        if (first && matches(q) < 0) move(first.number)
      }
      const stepHit = delta => {
        const start = hits.indexOf(number)
        move(hits[(start + delta + hits.length) % hits.length])
      }
      function zoomTo(value) {
        const amount = value == null ? null : Math.min(330, Math.max(75, value))
        const view = sheet.current
        const mid = view && (view.scrollTop + view.clientHeight / 2) / view.scrollHeight
        magnify(amount)
        if (view && selected < 0) requestAnimationFrame(() => { view.scrollTop = mid * view.scrollHeight - view.clientHeight / 2 })
      }
      function capture(e) {
        const article = e.currentTarget
        const range = article.ownerDocument.getSelection()
        if (range && article.contains(range.anchorNode) && article.contains(range.focusNode) && !range.isCollapsed) {
          const paragraph = range.anchorNode.parentElement?.closest('[data-row]')
          selectText(range.toString().trim().slice(0, 2500))
          if (paragraph) { select(+paragraph.dataset.row); scrollToRow(+paragraph.dataset.row, 'text') }
        } else {
          const item = e.target.closest('[data-row]')
          if (item) pick(+item.dataset.row, 'text')
        }
      }
      function selectedPassage() {
        let i = selected >= 0 ? selected : atRow.current
        if (selected < 0 && !showText && sheet.current && data?.blocks?.length) {
          const y = (sheet.current.scrollTop + .33 * sheet.current.clientHeight) / pageImage.current.offsetHeight
          const nearest = rows.findIndex(r => {
            const box = data.blocks[r.block]
            return box && box.y + box.h >= y && r.text.length > 35
          })
          if (nearest >= 0) i = nearest
        }
        const source = rows[i]?.text || rows[0]?.text || ''
        const translatedSelection = selection && !source.includes(selection) && !!pairs?.[i]
        const excerpt = translatedSelection ? source : selection || source
        const speech = translatedSelection ? '我选中的译文是「' + selection + '」。请对照原文解释它的含义。' :
          '请解释这段文字的含义和它在论文中的作用。'
        return { speech, excerpt, body: translatedSelection ? excerpt + '\n\n译文摘录　' + selection : excerpt }
      }
      const original = async () => {
        try { saveFile(await api(state.session, { ...request, action: 'pdf' }), paper.title.slice(0, 90) + '.pdf') }
        catch (e) { fail(e.message) }
      }
      const note = () => take({ title: '第 ' + number + ' 页摘录', page: number, body: selectedPassage().body })
      const followUp = () => {
        const { speech, excerpt } = selectedPassage()
        ask(speech, number, null, excerpt)
      }
      const toggle = name => () => show(tools === name ? '' : name)
      const counter = numbers.length === 1 ? '第 ' + number + ' 页' : number + ' / ' + numbers.at(-1)
      const viewport = showPDF && data?.image && h('div', { className: 'pa-paper-view', ref: sheet, tabIndex: 0, 'aria-label': 'PDF 原版' },
        h('div', { className: 'pa-leaf', ref: pageImage, style: { width: zoom + '%', '--zoom': zoom / 100 } },
          h('img', { src: data.image, alt: paper.title + ' · PDF 第 ' + number + ' 页', width: data.width, height: data.height,
            draggable: false, onDoubleClick: () => zoomTo(zoom > 140 ? 135 : 215) }),
          ...(data.blocks || []).map((b, block) => {
            const i = rows.findIndex(r => r.block === block)
            if (i < 0) return null
            return btn('', () => {
              if (!showText) setMode('pair')
              if (hiddenLabels.has(i)) reveal(true)
              pick(i, 'pdf')
            }, { key: block, 'aria-label': '对照这段原文 · ' + b.text.slice(0, 48),
              className: 'pa-overlay' + (rows[selected]?.block === block ? ' is-current' : ''),
              style: { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' } })
          })))
      // The PDF has the original figure. Keep isolated chart glyphs out of flowing prose.
      const hiddenLabels = new Set()
      if (data?.image && !query && !showAll) {
        for (let i = 0; i < rows.length;) {
          let end = i
          while (end < rows.length && rows[end].text.length <= 22 &&
            !/^(abstract|introduction|references|conclusion|results|methods|摘要|引言|结论|方法)/i.test(rows[end].text)) end++
          if (end - i >= 4 && end - i < rows.length) {
            for (let j = i; j < end; j++) if (rows[j].text.length <= 3 || /\p{Sm}|[𝑎-𝑧]/u.test(rows[j].text)) hiddenLabels.add(j)
          }
          i = Math.max(i + 1, end)
        }
      }
      function passage(r, i) {
        if (hiddenLabels.has(i)) return null
        const entry = pairs?.[i]
        const src = entry?.source || r.source, other = src === 'en' ? 'zh' : 'en'
        const main = entry && language !== 'both' ? language : src
        const caption = /^(fig(?:ure)?\.?|table|图|表)\s*\d+/i.test(r.text)
        const heading = !caption && (i === 0 && number === 1 && r.text.length < 150 ||
          r.text.length < 74 && (/^[A-Z][A-Z\d\s.,-]{3,}$/.test(r.text) ||
            /^(?:摘要|方法|计算|局限性|引言|讨论|结论|参考文献|abstract|method|calculation|limitations|introduction|results|conclusions?|\d+(?:\.\d+)*\s+[A-Z][^。!?]+)$/i.test(r.text)) && !/[.!?]$/.test(r.text))
        return h('section', { key: i, 'data-row': i, className: 'pa-para' + (i === selected ? ' is-current' : '') +
            (heading ? ' is-heading' : caption ? ' is-caption' : '') },
          h('p', { lang: main }, highlighted(entry?.[main] || r.text, query)),
          language === 'both' && entry && entry[other] !== entry[src] &&
            h('p', { lang: other, className: 'pa-translation' }, highlighted(entry[other], query)))
      }
      const langLabel = need ? (translationError || !state.ai ? '原文' : '翻译中') : !pairs ?
        (data?.language === 'zh' ? '中文原文' : '英文原文') : language === 'both' ? '双语对照' :
          language === data.language ? '原文' : '模型译文'
      const text = showText && data && h('div', { className: 'pa-text-view', ref: textView, tabIndex: 0, onScroll: rememberRow },
        h('article', { className: 'pa-reading', onPointerUp: capture, onKeyUp: capture },
          h('div', { className: 'pa-label' }, '第 ' + number + ' 页　·　' + langLabel),
          data.issue && h('div', { className: 'pa-retry' }, data.issue, ' ', tag('重试', () => setReload(reload + 1))),
          need && h('div', { className: 'pa-retry', role: 'status' },
            !state.ai ? h(Fragment, null, '翻译会将本页文字交给会话模型，可能产生费用。', ' ',
              tag('开启模型并翻译', () => settings({ ai: true })))
            : translationError ? h(Fragment, null, translationError, ' ', tag('重试翻译', () => setRetry(retry + 1)))
              : '正在翻译本页，可先读原文。译文将保存在本机。'),
          !rows.length && muted('本页没有可读的文字层，可查看原版。'),
          ...rows.map(passage),
          hiddenLabels.size > 0 && tag('显示图内标记和短行（' + hiddenLabels.size + '）', () => reveal(true))))
      return h('section', { className: 'pa-reader', hidden: !active, onKeyDown: keyboard, style: { '--reading-size': size + 'px' } },
        h('div', { className: 'pa-toolbar' }, navigation,
          h('div', { className: 'pa-controls' },
          choices('伴读语言', { both: '双语', zh: '中文', en: '英文' }, showText ? language : null, setLanguage),
          actions(showPDF && actions(icon('minus', '缩小原版', () => zoomTo(zoom - 20)),
            btn(zoom + '%', () => zoomTo(manualZoom == null ? 100 : null),
              { className: 'pa-quiet', title: '切换整页宽度与正文宽度' }), icon('plus', '放大原版', () => zoomTo(zoom + 20))),
            btn('Aa', toggle('type'), { title: '阅读设置', 'aria-label': '阅读设置', className: 'pa-icon', 'aria-pressed': tools === 'type' }),
            icon('find', '搜索原文', toggle('search'), { 'aria-pressed': tools === 'search' })))),
        tools === 'search' && h('div', { className: 'pa-find' },
          h('input', { type: 'search', 'aria-label': '搜索原文和已译文字', autoFocus: true, placeholder: '搜索原文和已译文字', maxLength: 250,
            value: needle, onChange: e => find(e.target.value), onKeyDown: e => { if (e.key === 'Enter' && hits.length) stepHit(e.shiftKey ? -1 : 1) } }),
          muted(hits.length + ' 页'), actions(icon('prev', '上一处', () => stepHit(-1), { disabled: !hits.length }),
            icon('next', '下一处', () => stepHit(1), { disabled: !hits.length }), icon('close', '关闭搜索', () => { find(''); show('') }))),
        tools === 'type' && h('div', { className: 'pa-options' },
          actions(icon('minus', '缩小字号', () => setSize(Math.max(14, size - 1))), h('span', { className: 'pa-level' }, size + 'px'),
            icon('plus', '放大字号', () => setSize(Math.min(28, size + 1)))),
          choices('背景', { normal: '默认', warm: '暖纸' }, warm ? 'warm' : 'normal', v => setWarm(v === 'warm')),
          paper.pdf && btn('下载原 PDF', original, { className: 'pa-quiet' }),
          icon('close', '关闭阅读设置', () => show(''))),
        !data ? h('div', { className: 'pa-info', role: 'status' }, problem || (paper.pdf ? '正在渲染第 ' + number + ' 页…' : '正在排版…'),
          problem && tag('重试', () => setReload(reload + 1))) :
          h('div', { className: 'pa-canvas' + (viewport && showText ? ' is-pair' : '') }, viewport, text),
        h('div', { className: 'pa-page-progress' }, h('span', { style: { width: 100 * (index + 1) / numbers.length + '%' } })),
        h('div', { className: 'pa-pager' },
          actions(icon('prev', '上一页', () => onPage(numbers[index - 1]), { disabled: !index }),
            h('select', { 'aria-label': '选择页码', value: number, onChange: e => onPage(Number(e.target.value)) },
              ...numbers.map(n => h('option', { key: n, value: n }, n === number ? counter : '第 ' + n + ' 页'))),
            icon('next', '下一页', () => onPage(numbers[index + 1]), { disabled: index === numbers.length - 1 })),
          h('span', { className: 'pa-extra pa-muted' }, selection ? '已选 ' + selection.length + ' 字' : selected >= 0 ? '已定位段落' :
            viewport ? '点击原文定位段落' : '选中文字后追问'),
          actions(btn(h(Fragment, null, glyph('ask'), '追问'), followUp,
            { className: 'pa-quiet', 'aria-label': '加入追问', title: '加入追问', disabled: !rows.length }),
          btn(h(Fragment, null, glyph('note'), '摘录'), note, { className: 'pa-quiet', 'aria-label': '摘录到笔记', title: '摘录到笔记', disabled: !rows.length }))))
    }


    function Paper({ doc, state, send, flash, fail, append, root, working, expanded, setExpanded, closeWide, size, setSize, warm, setWarm, change }) {
      const { paper, notes, guide } = doc
      const { pages } = paper
      const [tab, setTab] = useState('source')
      const [mode, setMode] = useState(paper.pdf ? 'pdf' : 'read')
      const [target, locate] = useState(null)
      const [config, setConfig] = useState(false)
      const [offerPdf, offer] = useState(!paper.pdf && (/\.pdf$/i.test(paper.source) || /^https:\/\/arxiv\.org/.test(paper.source)))
      const [includeImages, withImages] = useState(false)
      const [rank, setRank] = useState(8)
      const [draft, edit] = useState(null)
      const [removeId, remove] = useState('')
      const [includeTranscript, include] = useState(false)
      const top = useRef()
      const lora = /2106\.09685/.test(paper.source) || /\bLoRA\b/i.test(paper.title)
      const labPage = pages.find(p => /low.rank.parametrized update|W0\s*\+\s*BA|ΔW\s*=\s*BA/i.test(p.text))?.number
      const go = next => {
        setTab(next)
        setConfig(false)
        if (top.current) top.current.scrollTop = 0
      }
      function jump(number, quote = '') {
        locate({ number, quote })
        go('source')
      }
      const take = (seed = {}) => {
        if (draft) { go('notes'); flash('请先保存或取消正在编辑的笔记。'); return }
        edit({ kind: 'personal', title: '', body: '', ...seed })
        go('notes')
      }
      const settings = options => send({ action: 'settings', ...options })
      async function ask(question, number, r, quoted) {
        if (expanded) closeWide()
        const source = pages.find(p => p.number === number)
        const text = quoted || source?.text.slice(0, 1100) || guide.overview
        const marker = '[PaperAtlas:' + paper.id + ':p' + (number || 0) + (r ? ':r' + r : '') + ']'
        const prompt = ['','论文《' + paper.title + '》' + (number ? ' 第 ' + number + ' 页' : '') + ' ' + marker,
          source || quoted ? '原文节选' : '导读节选', '「' + text.slice(0, 2500) + '」', question].join('\n')
        try {
          if (append(prompt)) return flash('已附上出处并加入输入框，确认后发送。')
          await navigator.clipboard.writeText(prompt)
          flash('当前输入框不可用，已复制问题和出处。')
        } catch { fail('请回到当前会话，等输入框可用后重试。') }
      }
      async function download(format) {
        try {
          const { content } = await api(state.session, { action: 'export', paper: paper.id, format, includeTranscript, includeImages })
          const blob = new Blob([content], { type: (format === 'html' ? 'text/html' : 'text/markdown') + ';charset=utf-8' })
          saveFile(blob, paper.title.slice(0, 72) + '-笔记.' + format)
        } catch (e) { fail(e.message) }
      }
      const origin = (n, quote) => n && tag('原文 · 第 ' + n + ' 页 ↗', () => jump(n, quote))
      function guidePanel() {
        return h(Fragment, null,
          guide.fallback && h('div', { className: 'pa-notice' },
            state.busy ? '正在生成导读，可以先读原文。' : guide.reason + '，以下为原文摘录。',
            state.ai && !state.busy && tag('重新生成', () => send({ action: 'analyze', paper: paper.id }))),
          h('div', { className: 'pa-lead' }, h('strong', null, guide.fallback ? '原文速览' : '核心思路'),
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
            muted('包含导读和笔记正文，可能含问答摘录。HTML 还包含论文文字和已翻译的段落。'),
            paper.pdf && tick('HTML 附上本次最近查看的 PDF 页图（最多 6 页）', includeImages, withImages),
            tick('附上记录的问答原文', includeTranscript, include),
            line(btn('下载 Markdown', () => download('md')), btn('下载 HTML', () => download('html'))),
            doc.externalEdit && muted('发现外部修改，已保留原 notes.md，新版另存为 notes.generated.md。')))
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
        if (paper.pdf && mode === 'pdf') setMode('pair')
      }
      const pause = state.record ? '暂停记录' : '继续记录'
      const toggleRecord = () => settings({ record: !state.record })
      const navigation = h('div', { className: 'pa-switch' },
        tabs({ source: '原文', guide: '讲解', notes: '笔记 ' + notes.length }, tab, go),
        tab === 'source' && paper.pdf ?
          choices('阅读版式', { pdf: '原版', pair: '对照', read: '纯文' }, mode, setMode) :
          tab === 'source' ? tag('换一篇', change) : tag('返回原文', () => go('source')))
      return h(Fragment, null,
        h('div', { className: 'pa-head' },
          h('div', { className: 'pa-symbol', title: 'Paper Atlas' }, h(BookIcon)),
          h('span', { className: 'pa-doc-title', title: paper.title + ' · ' + paper.source }, paper.title),
          actions(btn(h(Fragment, null, h('span', { className: 'pa-dot' + (state.record ? ' is-on' : '') }),
            h('span', { className: 'pa-extra' }, !state.record ? '已暂停' : state.busy ? '整理中' : '记录中')), toggleRecord,
            { className: 'pa-quiet', 'aria-label': pause, title: pause }),
            icon('settings', '伴读设置', () => setConfig(!config), { 'aria-pressed': config }),
            btn(h(Fragment, null, glyph(expanded ? 'exit' : 'focus'), h('span', { className: 'pa-extra' }, expanded ? '退出' : '专注')), wide,
              { className: 'pa-quiet', 'aria-label': expanded ? '退出专注阅读' : '专注阅读', title: expanded ? '退出专注阅读' : '专注阅读' }))),
        offerPdf && !config && tab === 'source' && h('div', { className: 'pa-options' },
          muted('旧版只保存了文字，重新导入同一文件可恢复图表。'),
          actions(tag('补充原版 PDF', change), icon('close', '暂不补充', () => offer(false)))),
        config && h('div', { className: 'pa-settings' },
          h('div', { className: 'pa-bar' }, h('strong', null, 'Paper Atlas · 伴读设置'), tag('换一篇', change)),
          muted(paper.source + ' · ' + (paper.pageCount || pages.length) + ' 页'),
          !paper.pdf && (/\.pdf$/i.test(paper.source) || /^https:\/\/arxiv\.org/.test(paper.source)) &&
            muted('这是旧版提取的文字。重新导入相同 PDF 可恢复图表和版式，保留原笔记。'),
          paper.truncated && muted('长文只对已提取的部分生成导读和全文搜索。'),
          tick('使用当前会话模型整理导读、讨论和翻译', state.ai, ai => settings({ ai })),
          muted('切换到双语或译文时，按页发送文字，可能产生模型费用。译文留在本机。'),
          tick('自动记录后续问答', state.record, toggleRecord),
          tick('提到新 arXiv 论文时自动切换', state.auto, auto => settings({ auto })),
          muted('暂停记录时不自动切换。关闭侧栏后仍按此设置记录。'),
          state.ai && btn('重新生成导读', () => send({ action: 'analyze', paper: paper.id }), { disabled: state.busy > 0 })),
        tab !== 'source' && navigation,
        h(ReadingPane, { state, doc, active: tab === 'source', navigation: tab === 'source' && navigation, mode, setMode, size, setSize, warm, setWarm, wide: expanded,
          ask, take, target, settings, fail }),
        tab !== 'source' && h('div', { className: 'pa-essay', ref: top, style: { '--reading-size': size + 'px' } },
          h('section', null, h('h2', null, paper.title), tab === 'notes' ? notesPanel() : guidePanel())))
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
