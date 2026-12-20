window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.notes.js',
  factory(require) {
    const { createElement: h, useState, useLayoutEffect, useRef, Fragment } = require('react')
    // Unsaved edits belong to one browser tab, DSH session and paper. Do not
    // duplicate transcripts, model metadata or the entire note on this device.
    const draftKey = (session, paper) => 'paper-atlas:note-draft:' + JSON.stringify([session, paper])
    const memory = new Map()
    const unsaved = new Set()
    function warn(event) {
      event.preventDefault()
      event.returnValue = true
    }
    function protect(key) {
      if (!unsaved.size) window.addEventListener('beforeunload', warn)
      unsaved.add(key)
    }
    function fields({ id, kind, title, body, page, rank, origin, anchor }) {
      return { id, kind, title, body, page, rank, origin, anchor }
    }
    function readDraft(key) {
      if (memory.has(key)) return memory.get(key)
      try {
        const raw = JSON.parse(sessionStorage.getItem(key))
        if (!raw || typeof raw.title !== 'string' || typeof raw.body !== 'string' ||
          !['personal', 'idea', 'question', 'discussion'].includes(raw.kind) ||
          raw.id !== undefined && typeof raw.id !== 'string' ||
          raw.page != null && !Number.isSafeInteger(raw.page)) return null
        protect(key)
        return fields(raw)
      } catch { return null }
    }
    function writeDraft(key, note) {
      const next = fields(note)
      protect(key)
      try {
        sessionStorage.setItem(key, JSON.stringify(next))
        memory.delete(key)
        return true
      } catch {
        // Private browsing and quota errors should not lose edits on tab switches.
        memory.set(key, next)
        return false
      }
    }
    function clearDraft(key) {
      unsaved.delete(key)
      if (!unsaved.size) window.removeEventListener('beforeunload', warn)
      memory.delete(key)
      try { sessionStorage.removeItem(key) } catch { memory.set(key, null) }
    }

    // Source offsets are UTF-16, as in the search highlighter. Store a
    // reference to the original text even when the note includes a translation.
    function anchor(i, row, excerpt, start) {
      if (!row) return
      const structure = !!row.structured?.text &&
        (row.structured.text.includes(excerpt) || !row.text?.includes(excerpt))
      const text = (structure ? row.structured.text : row.text) || ''
      if (!text.trim()) return row.crop ? { i } : undefined
      const selection = excerpt && text.includes(excerpt) ? excerpt : text
      if (!Number.isInteger(start) || text.slice(start, start + selection.length) !== selection) start = text.indexOf(selection)
      return { i, structure, start, quote: selection.slice(0, 2500).replace(/[\uD800-\uDBFF]$/, '') }
    }

    // A paragraph split or merge changes row numbers but normally leaves
    // the whitespace-free position within the page unchanged. If that also
    // moved, only follow a unique quotation, never an arbitrary first hit.
    function resolve(rows, saved) {
      if (saved.crop) {
        const i = rows.findIndex(r => r.crop && ['x', 'y', 'w', 'h'].every(k => r.crop[k] === saved.crop[k]))
        return i < 0 ? null : { i }
      }
      const strip = s => s.replace(/[\s\u00ad]/g, '')
      const quote = strip(saved.quote || '')
      if (!quote) return null
      const text = rows.map(r => (saved.structure ? r.structured?.text : r.text) || '')
      const spans = text.map(strip)
      const page = spans.join('')
      let at = saved.offset
      if (!Number.isInteger(at) || at < 0 || !page.startsWith(quote, at)) {
        at = page.indexOf(quote)
        if (at < 0 || page.lastIndexOf(quote) !== at) return null
      }
      let i = 0
      while (at >= spans[i].length) {
        at -= spans[i].length
        i++
      }
      const value = text[i]
      let start = -1, end = 0, count = 0
      for (let k = 0; k < value.length; k++) {
        if (!strip(value[k])) continue
        if (count === at) start = k
        end = k + 1
        if (++count === at + quote.length) break
      }
      return { i, excerpt: { structure: saved.structure, marks: [[start, end]] } }
    }

    const styles = `
    .paper-atlas dialog.pa-export{margin:auto;inset:0;max-width:95vw;width:830px;background:var(--base);color:var(--ink);border:1px solid var(--edge);border-radius:14px;padding:12px 16px;overscroll-behavior:contain}
    .paper-atlas .pa-export::backdrop{background:#101a1b80}
    .paper-atlas .pa-export .pa-bar{margin:0 0 6px}
    .paper-atlas .pa-export pre,.paper-atlas .pa-export iframe{display:block;border:1px solid var(--edge);border-radius:8px;margin:12px 0 0;width:100%;height:65dvh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
    .paper-atlas .pa-export pre{padding:16px;user-select:text;font:14px/1.8 ui-monospace,monospace}
    .paper-atlas .pa-share fieldset{min-width:0;border:0;padding:0;margin:0}
    .paper-atlas .pa-share .pa-check{margin-top:5px}
    .paper-atlas .pa-share .pa-muted{margin:5px 0}
    `
    // Display the response that the download button will write. The preview
    // cannot run the offline reader's scripts or navigate the DSH session.
    function Preview({ file, close, download, ui: { btn, muted } }) {
      const ref = useRef()
      useLayoutEffect(() => { ref.current.showModal() }, [])
      return h('dialog', { ref, className: 'pa-export', 'aria-label': '导出预览', onClose: close },
        h('div', { className: 'pa-bar' }, h('strong', null, '导出预览'),
          btn('下载此版本', () => download(file), { className: 'pa-main' }),
          btn('关闭预览', () => ref.current.close())),
        muted(file.name),
        file.format === 'html' ? h(Fragment, null,
          muted('预览已停用脚本。分享前请检查文件中的文字和图表。'),
          h('iframe', { sandbox: '', title: 'HTML 预览', srcDoc: file.content }))
          : h('pre', null, file.content))
    }
    function counts({ notes, annotations = [] }) {
      let automatic = 0, extracts = 0, personal = 0
      for (const n of notes) {
        if (n.seq != null || n.turn != null || n.question != null || n.answer != null || n.fallback === true) {
          automatic++
          if (n.fallback) extracts++
        } else if (n.origin === 'manual') personal++
      }
      return { automatic, extracts, personal, comments: annotations.filter(a => a.comment?.trim()).length }
    }
    const defaults = { scope: 'without-discussion', includeTranscript: false, includeFigures: true, includeImages: false }

    function Share({ doc, options, change, draft, load, saveFile, fail, ui }) {
      const { paper } = doc
      const { scope, includeTranscript, includeFigures, includeImages } = options
      const { btn, line, muted, tick } = ui
      const [file, preview] = useState(null)
      const [busy, setBusy] = useState(false)
      const mounted = useRef(true)
      useLayoutEffect(() => {
        mounted.current = true
        return () => { mounted.current = false }
      }, [])
      const full = scope === 'full', hand = scope === 'handwritten'
      const figures = !hand && doc.layout.pages.reduce((n, p) => n + p.rows.filter(r => r.crop).length, 0)
      const { automatic, extracts, personal, comments } = counts(doc)
      const disabled = busy || draft || (hand && !personal && !comments)
      const set = patch => change({ ...options, ...patch })
      function download({ content, name, format }) {
        const type = format === 'html' ? 'text/html' : 'text/markdown'
        saveFile(new Blob([content], { type: type + ';charset=utf-8' }), name)
      }
      async function prepare(format, inspect) {
        if (disabled) return
        setBusy(true)
        try {
          const { content } = await load({ format, scope, includeTranscript: full && includeTranscript,
            includeImages: !hand && includeImages, includeFigures: !!figures && includeFigures })
          if (!mounted.current) return
          const result = { format, content,
            name: (hand ? '手写笔记' : paper.title.slice(0, 72) + '-笔记') + '.' + format }
          if (inspect) preview(result)
          else download(result)
        } catch (e) { if (mounted.current) fail(e.message) }
        finally { if (mounted.current) setBusy(false) }
      }
      return h('div', { className: 'pa-box pa-share' }, h('strong', null, '保存副本'),
        h('select', { 'aria-label': '导出范围', disabled: busy, value: scope,
          onChange: e => set({ scope: e.target.value, includeTranscript: false }) },
        h('option', { value: 'without-discussion' }, '排除自动讨论'),
        h('option', { value: 'handwritten' }, '只分享手写内容'),
        h('option', { value: 'full' }, '完整笔记（含自动讨论）')),
        hand ? muted('仅导出从空白创建的笔记 ' + personal + ' 条、批注评论 ' + comments + ' 条。排除论文信息、引文、摘录、问答及来源不明的旧笔记。')
          : h('fieldset', { disabled: busy },
            muted((full ? '包含' : '排除') + '自动讨论 ' + automatic + ' 条，其中本地摘录 ' + extracts + ' 条（含编辑过的记录）。'),
            full && automatic > 0 && h('div', { className: 'pa-notice pa-warn' }, '笔记标题和正文可能含完整问答。下方选项仅控制是否另外附上原文。'),
            full && tick('附上记录的问答原文', includeTranscript, value => set({ includeTranscript: value })),
            muted('包含导读、自测、批注、摘录和其他笔记。HTML 还含论文文字及已有译文。'),
            figures > 0 && tick('HTML 内嵌图表、公式和代码等原图（' + figures + ' 处）', includeFigures, value => set({ includeFigures: value })),
            paper.pdf && tick('HTML 附上本次最近查看的 PDF 页图（最多 6 页）', includeImages, value => set({ includeImages: value }))),
        muted('此范围只影响下载。DSH 主机仍保存完整笔记及已记录的问答。分享前请预览。'),
        draft && muted('有未保存的笔记，请先保存或取消编辑再导出。'),
        busy && muted('正在生成副本…'),
        line(btn('预览 Markdown', () => prepare('md', true), { disabled }),
          btn('预览 HTML', () => prepare('html', true), { disabled })),
        line(btn('下载 Markdown', () => prepare('md'), { disabled }),
          btn('下载 HTML', () => prepare('html'), { disabled })),
        file && h(Preview, { file, close: () => preview(null), download, ui }),
        doc.externalEdit && muted('发现外部修改，已保留原 notes.md，新版另存为 notes.generated.md。'))
    }
    return { draftKey, readDraft, writeDraft, clearDraft, fields, anchor, resolve, styles, defaults, Share, counts }
  },
})
