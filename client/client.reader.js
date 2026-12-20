window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.reader.js',
  deps: ['./client.notes.js', './client.annotations.js', './client.layout.js',
    './client.center.js', './client.search.js', './client.pin.js', './client.index.js',
    './client.preview.js', './client.history.js', './client.controls.js', './client.pages.js'],
  factory(require) {
    const { createElement: h, useState, useEffect, useLayoutEffect, useMemo, useRef, Fragment } = require('react')
    const noteTools = require('./client.notes.js')
    const annotations = require('./client.annotations.js')
    const correction = require('./client.layout.js')
    const center = require('./client.center.js')
    const bookSearch = require('./client.search.js')
    const pins = require('./client.pin.js')
    const indexView = require('./client.index.js')
    const previews = require('./client.preview.js')
    const history = require('./client.history.js')
    const { btn, line, muted, tag, api, glyph, icon, actions, ReaderTools, ReaderKeys, choices, condensed, preference, remember, readType, TypePanel, saveFile } = require('./client.controls.js')
    const { PaperPage, typeset, blockLabels, cropImage, paragraphCrop, Detail, Illustration, Structured, Technical, atHeight, ReaderCanvas } = require('./client.pages.js')

    const { Editor: LayoutEditor } = correction.components({ btn, icon, muted, actions, api, cropImage })
    const cards = previews.components({ btn, icon, glyph, typeset, Illustration, saveFile })
    const { Navigator } = indexView.components({ btn, icon, cards, muted })
    const { Panel: SearchPanel } = bookSearch.components({ btn, icon })
    const { Panel: PinPanel } = pins.components({ btn, icon, glyph, cards })
    const { Bar: AnnotationBar, Editor: AnnotationEditor, List: AnnotationList } = annotations.components({ btn, icon, tag, line, muted })
    function ReadingPane({ doc, state, active, editAnnotation, listAnnotations, ask, take, target, mode, setMode, size, setSize, warm, setWarm, settings, fail, flash, wide, navigation, send, immersion, toolkit }) {
      const { paper, layout } = doc
      const { compact, sidebar } = toolkit
      const [more, setMore] = useState(false)
      useEffect(() => { if (!sidebar || !active) setMore(false) }, [sidebar, active])
      const pages = layout.pages
      const key = paper.id + ':page'
      const [number, setNumber] = useState(() => {
        const saved = preference(key)
        return pages.some(page => page.number === saved) ? saved : pages[0].number
      })
      const page = pages.find(p => p.number === number) || pages[0]
      const index = pages.indexOf(page)
      const [lang, setLang] = useState(() => {
        const saved = preference(key + ':language')
        return ['zh', 'en', 'both'].includes(saved) ? saved : null
      })
      const [zoom, magnify] = useState(() => {
        const saved = preference(key + ':zoom')
        return Number.isFinite(saved) && saved >= 75 && saved <= 330 ? saved : 100
      })
      useEffect(() => {
        remember(key + ':language', lang)
        remember(key + ':zoom', zoom)
      }, [key, lang, zoom])
      const [correcting, correct] = useState(null)
      const [tools, show] = useState('')
      useLayoutEffect(() => {
        if (immersion.quiet && tools) show('')
      }, [immersion.quiet])
      const [needle, search] = useState('')
      const [hitId, setHitId] = useState('')
      const [scope, setScope] = useState('all')
      const [kindFilter, setKindFilter] = useState('all')
      const [quote, setQuote] = useState('')
      const [selected, select] = useState(null)
      const [selection, setSelection] = useState('')
      const [range, setRange] = useState(null)
      const [marking, mark] = useState(false)
      function selectText(text, span = null) {
        setSelection(text)
        setRange(span)
      }
      function closeSelection() {
        mark(false)
        if (range) select(null)
        selectText('')
        const sel = document.getSelection()
        if (sel?.anchorNode && textView.current?.contains(sel.anchorNode)) sel.removeAllRanges()
      }
      const byPage = useMemo(() => Map.groupBy(doc.annotations || [], a => a.page), [doc.annotations])
      const byRow = useMemo(() => Map.groupBy((doc.annotations || []).filter(a => a.textStart != null),
        a => a.page + '-' + a.i), [doc.annotations])
      const [detail, expand] = useState(null)
      const [linked, link] = useState(() => preference('linked', true))
      const [chapter, setChapter] = useState('')
      const sheet = useRef(), textView = useRef(), guard = useRef({}), scrollFrame = useRef(0), outlineRef = useRef()
      const openOutline = tools === 'outline'
      const [category, setCategory] = useState('outline')
      const cursor = useRef(null)
      if (!cursor.current) {
        const pos = { number, i: preference(key + ':row', 0) }
        cursor.current = history.valid(pages, pos) ? pos : { number, i: 0 }
      }
      const nav = history.useNavigation({ useState }, { pages, key, preference, remember })
      const [readingRow, setReadingRow] = useState(cursor.current)
      const reader = useRef(), searchGroup = useRef(), moveFrame = useRef()
      const [resumption] = useState(() => preference(key + ':offsets'))
      const resume = useRef(resumption)
      const snapshot = () => ({ ...cursor.current, mode, zoom, lang,
        offsets: history.offsets(cursor.current, sheet.current, textView.current) })
      const language = lang || layout.language
      const showPDF = paper.pdf && mode !== 'read'
      const showText = mode !== 'pdf'
      const progress = state.translation
      const need = showText && lang && !doc.translated && layout.characters > 0 && (lang === 'both' || lang !== layout.language)
      const searching = active && tools === 'search'
      const toggle = name => () => {
        if (name === 'outline' || openOutline) resume.current = snapshot()
        show(tools === name ? '' : name)
      }
      const toggleSync = () => { link(!linked); remember('linked', !linked) }
      function directory(key) {
        if (!openOutline || category === key) toggle('outline')()
        setCategory(key)
      }
      const fetchPage = useMemo(() => {
        const cache = new Map()
        let queue = Promise.resolve()
        return (n, visible) => {
          if (cache.has(n)) return cache.get(n)
          const result = queue.then(() => {
            if (!visible()) return null
            return api(state.session, { action: 'image', paper: paper.id, page: n })
          })
          queue = result.catch(() => {})
          cache.set(n, result)
          result.then(value => {
            if (!value) cache.delete(n)
            if (cache.size > 5) cache.delete(cache.keys().next().value)
          }, () => cache.delete(n))
          return result
        }
      }, [paper.id, state.session, layout.edit?.revision])

      const all = useMemo(() => pages.flatMap(p => p.rows.map((row, i) =>
        ({ row, i, number: p.number, id: p.number + '-' + i, pair: doc.translations?.[p.number]?.[i] }))), [pages, doc.translations])
      const outline = useMemo(() => all.filter(it => it.row.kind === 'heading' || it.row.kind === 'title'), [all])
      const tree = useMemo(() => indexView.sectionTree(pages), [pages])
      const [folded, setFolded] = useState(() => tree.restore(preference(key + ':folded')))
      const foldAnchor = useRef()
      useEffect(() => remember(key + ':folded', [...folded]), [key, folded])
      const byId = useMemo(() => new Map(all.map(item => [item.id, item])), [all])
      const references = state.references
      const jump = id => move(byId.get(id))
      // Article elements are reused between scroll positions. Their callbacks
      // must still navigate with the latest layout, zoom and history.
      const articleActions = useRef()
      useLayoutEffect(() => { articleActions.current = { jump, viewPage, changeFolds } })
      const preview = previews.usePreview(active, id => articleActions.current.jump(id))
      const pinned = pins.usePins({
        preserve: () => { resume.current = snapshot() }, flash,
        closeOverlays: () => {
          preview.close()
          if (openOutline) toggle('outline')()
          reader.current?.focus({ preventScroll: true })
        },
      })
      const referenceProps = preview.props
      const model = { byId, targets: references?.targets || {}, math: state.math,
        pages: useMemo(() => new Map(pages.map(p => [p.number, p])), [pages]),
        fetchPage, expand, flash, ask, jump, pin: pinned.pin }
      const book = useMemo(() => searching ? bookSearch.index(all) : null, [all, searching])
      const results = useMemo(() => book && bookSearch.scan(book, needle, scope, kindFilter),
        [book, needle, scope, kindFilter])
      const hits = useMemo(() => results ? [...results.values()] : [], [results])
      const hitIndex = hits.findIndex(({ item }) => item.id === hitId &&
        item.number === selected?.number && item.i === selected.i)
      const titleOf = item => language !== 'both' && item.pair?.[language] || item.row.text
      const chapterAt = pos => outline.findLast(o => o.number < pos.number || o.number === pos.number && o.i <= pos.i)
      const rememberPosition = pos => {
        if (cursor.current.number !== pos.number || cursor.current.i !== pos.i) {
          remember(key, pos.number)
          remember(key + ':row', pos.i)
        }
        cursor.current = { number: pos.number, i: pos.i }
        setReadingRow(cursor.current)
        setNumber(pos.number)
        setChapter(chapterAt(pos)?.id || '')
      }
      function changeFolds(next) {
        if (next === folded) return
        preview.close()
        cancelAnimationFrame(moveFrame.current)
        cancelAnimationFrame(scrollFrame.current)
        if (showText) {
          const pos = cursor.current
          const owner = tree.cover(pos.number + '-' + pos.i, next)
          if (owner) {
            rememberPosition(owner)
            select(null)
            selectText('')
          }
          // Preserve the text viewport even if the two panes scroll independently.
          const view = textView.current
          const y = view.getBoundingClientRect().top + 1
          const page = atHeight(view.children, y)
          if (page) {
            const at = { number: +page.dataset.page, i: +(atHeight(page.children, y)?.dataset.row || 0) }
            const heading = tree.cover(at.number + '-' + at.i, next)
            foldAnchor.current = heading || { ...at, offsets: history.offsets(at, null, view) }
          }
        }
        setFolded(next)
      }
      useLayoutEffect(() => {
        const at = foldAnchor.current
        if (!at) return
        foldAnchor.current = null
        align(at, 'text', false, false, at.offsets)
        remember(key + ':offsets', snapshot())
      }, [folded])
      function foldButton(item) {
        const id = item.id, closed = folded.has(id)
        return icon('next', (closed ? '展开' : '折叠') + ' ' + titleOf(item), () => {
          const next = new Set(folded)
          if (closed) next.delete(id)
          else next.add(id)
          articleActions.current.changeFolds(next)
        }, { className: 'pa-icon pa-fold', 'aria-expanded': !closed })
      }
      function align(pos, pane, top = false, gently = false, offsets) {
        const isPdf = pane === 'pdf'
        const view = isPdf ? sheet.current : textView.current
        if (!view || !view.clientHeight) return
        let section = view.querySelector('[data-page="' + pos.number + '"]')
        // Passive PDF scrolling follows the visible parent without reopening
        // a collapsed section. Explicit navigation reveals the actual target.
        if (!isPdf && folded.size && !section?.querySelector('[data-row="' + pos.i + '"]')) {
          const owner = tree.cover(pos.number + '-' + pos.i, folded)
          if (owner) {
            pos = owner
            section = view.querySelector('[data-page="' + pos.number + '"]')
            top = false
            offsets = undefined
          }
        }
        if (!section) return
        const rect = section.getBoundingClientRect()
        const root = view.getBoundingClientRect()
        if (Number.isFinite(offsets?.[pane])) {
          const el = isPdf ? section : section.querySelector('[data-row="' + pos.i + '"]')
          if (el) {
            const r = el.getBoundingClientRect(), shift = offsets[pane]
            view.scrollTop += r.top - root.top + shift * (shift < 0 ? view.clientHeight : r.height)
            if (isPdf && Number.isFinite(offsets.left)) view.scrollLeft = offsets.left * view.scrollWidth
            guard.current[pane] = { top: view.scrollTop, left: view.scrollLeft }
            return
          }
        }
        const row = pages.find(p => p.number === pos.number)?.rows[pos.i]
        const box = pos.box || row?.crop || row?.boxes?.[0]
        let offset = rect.top - root.top
        if (!top && isPdf && box) {
          offset += rect.height * box.y
          if (!gently && zoom > 100) {
            const x = box.x * rect.width
            if (x < view.scrollLeft || x + rect.width * box.w > view.scrollLeft + root.width) {
              view.scrollLeft = x - (root.width - rect.width * box.w) / 2
            }
          }
        } else if (!top && !isPdf) {
          const el = section.querySelector('[data-row="' + pos.i + '"]')
          if (el) {
            const mark = pos.annotation ? el.querySelector('.pa-mark.is-target') : pos.excerpt && el.querySelector('mark')
            const prev = el.previousElementSibling
            const keepHeading = !gently && prev?.classList.contains('is-heading') && prev.clientHeight < root.height * .35
            offset = (mark || (keepHeading ? prev : el)).getBoundingClientRect().top - root.top
          }
        }
        if (gently && offset >= -12 && offset < root.height * .78) return
        const margin = top ? 0 : isPdf ? Math.min(root.height * .22, 125) : 20
        view.scrollTop += offset - margin
        guard.current[pane] = { top: view.scrollTop, left: view.scrollLeft }
      }
      // The host can resize its sidebar without changing the reader mode.
      function reflow() {
        const pos = cursor.current
        const saved = preference(key + ':offsets')
        const offsets = saved && history.same(saved, pos) ? saved.offsets : null
        for (const pane of ['pdf', 'text']) {
          if (linked || Number.isFinite(offsets?.[pane])) align(pos, pane, pos.i === 0, false, offsets)
        }
      }
      function move(pos, from = '', top = false, group) {
        if (!history.valid(pages, pos)) return
        if (from !== 'text' && folded.size) setFolded(tree.reveal(pos.number + '-' + pos.i, folded))
        preview.close()
        cancelAnimationFrame(scrollFrame.current)
        cancelAnimationFrame(moveFrame.current)
        // A pending scroll event from bringing the clicked row into view
        // must not overwrite the user's selection on the next frame.
        const origin = from === 'text' ? textView.current : from === 'pdf' ? sheet.current : null
        if (origin) guard.current[from] = { top: origin.scrollTop, left: origin.scrollLeft }
        if (!from) {
          nav.jump(snapshot(), { ...pos, mode: pos.mode || mode }, group)
          if (!group) reader.current?.focus({ preventScroll: true })
        }
        if (!group) searchGroup.current = null
        if (pos.mode && (!paper.pdf ? pos.mode === 'read' : ['pdf', 'read', 'pair'].includes(pos.mode))) {
          if (pos.mode !== mode) setMode(pos.mode)
          if (pos.zoom >= 75 && pos.zoom <= 330) magnify(pos.zoom)
          setLang(['zh', 'en', 'both'].includes(pos.lang) ? pos.lang : null)
        }
        rememberPosition(pos)
        if (paper.pdf && mode !== 'read') {
          // Start the destination before the lazy observers request its neighbours.
          fetchPage(pos.number, () => cursor.current.number === pos.number).catch(() => {})
        }
        select(top ? null : { number: pos.number, i: pos.i, annotation: pos.annotation, excerpt: pos.excerpt, cellRow: pos.cellRow })
        selectText('')
        moveFrame.current = requestAnimationFrame(() => {
          if (from !== 'pdf') align(pos, 'pdf', top, false, pos.offsets)
          if (from !== 'text') align(pos, 'text', top, false, pos.offsets)
          remember(key + ':offsets', snapshot())
        })
      }
      const revision = useRef(layout.edit?.revision)
      useLayoutEffect(() => {
        const edit = layout.edit
        if (!edit || edit.revision === revision.current) return
        revision.current = edit.revision
        const adjust = pos => correction.reposition(edit, pos)
        nav.reposition(adjust)
        pinned.reposition(adjust, byId)
        const changed = { number: edit.page, i: edit.index }
        if (correcting) correct(changed)
        const destination = correcting ? changed : adjust(cursor.current)
        move(destination, 'layout')
        const remapped = tree.restore([...folded].map(id => {
          const [number, i] = id.split('-').map(Number)
          const next = adjust({ number, i })
          return next.number + '-' + next.i
        }))
        setFolded(tree.reveal(destination.number + '-' + destination.i, remapped))
      }, [layout.edit?.revision])
      function travel(delta) {
        const pos = nav.travel(snapshot(), delta)
        if (!pos) return
        search('')
        setQuote('')
        show('')
        move(pos, 'history')
        reader.current?.focus({ preventScroll: true })
      }
      function locate(n, text = '') {
        setQuote(text)
        const orig = pages.find(p => p.number === n)
        if (!orig) return
        const k = condensed(text)
        const i = k ? orig.rows.findIndex(r => condensed(r.text).includes(k.slice(0, 44))) : -1
        move({ number: n, i: Math.max(i, 0) }, '', i < 0)
      }
      function sync(pane) {
        const view = pane === 'pdf' ? sheet.current : textView.current
        const locked = guard.current[pane]
        if (!view || locked && Math.abs(view.scrollTop - locked.top) < 1 && Math.abs(view.scrollLeft - locked.left) < 1) return
        preview.onScroll(view)
        guard.current[pane] = undefined
        cancelAnimationFrame(scrollFrame.current)
        scrollFrame.current = requestAnimationFrame(() => {
          if (!view.clientHeight) return
          const rect = view.getBoundingClientRect()
          const y = rect.top + Math.min(110, rect.height * .26)
          const section = atHeight(view.children, y)
          if (!section) return
          const n = Number(section.dataset.page)
          const p = pages.find(p => p.number === n)
          if (!p) return
          let i = 0
          if (pane === 'text') {
            i = Number(atHeight(section.children, y)?.dataset.row || 0)
          } else {
            const bounds = section.getBoundingClientRect()
            const here = (y - bounds.top) / bounds.height
            i = history.rowAt(p.rows, here, (rect.left - bounds.left) / bounds.width,
              (rect.left + view.clientWidth - bounds.left) / bounds.width)
          }
          const pos = { number: n, i }
          if (!history.same(cursor.current, pos)) {
            if (selected && !history.same(selected, pos)) { select(null); selectText('') }
            rememberPosition(pos)
            if (linked && mode === 'pair') align(pos, pane === 'text' ? 'pdf' : 'text', false, true)
          }
          remember(key + ':offsets', { ...pos, offsets: history.offsets(pos, sheet.current, textView.current) })
        })
      }
      useEffect(() => () => {
        cancelAnimationFrame(scrollFrame.current)
        cancelAnimationFrame(moveFrame.current)
      }, [])
      const [help, showHelp] = useState(false)
      const [singleKeys, enableKeys] = useState(() => preference('reader-keys', true) !== false)
      function openKeys() {
        preview.close()
        showHelp(true)
      }
      function openDirectory(name) {
        const closing = openOutline && category === name
        directory(name)
        if (closing) reader.current.focus({ preventScroll: true })
        else requestAnimationFrame(() => outlineRef.current?.querySelector('.pa-cluster [aria-pressed=true]')?.focus({ preventScroll: true }))
      }
      const commands = {
        '?': ['查看快捷键', openKeys],
        '/': ['搜索原文与译文', () => {
          if (tools === 'search') reader.current.querySelector('.pa-find input')?.select()
          else toggle('search')()
        }],
        o: ['文章大纲', () => openDirectory('outline')],
        g: ['图表导航', () => openDirectory('visual')],
        b: ['添加或移除当前位置书签', () => nav.toggle(snapshot())],
        m: ['书签列表', () => openDirectory('marks')],
        p: ['固定当前段落', () => { if (passage) pinned.pin(current.number + '-' + current.i) }],
        l: ['切换同步滚动（对照时）', () => { if (mode === 'pair') toggleSync() }],
      }
      useEffect(() => {
        if (!active || detail || help || preview.preview) return
        const shortcut = e => {
          const el = reader.current
          const target = e.target
          if (e.defaultPrevented || !el?.clientHeight || !(target instanceof Element) ||
              !el.contains(target) && !(wide && (target === document.body || el.closest('.paper-atlas')?.contains(target)))) return
          if (e.isComposing || e.keyCode === 229) {
            // IME cancellation should not also exit the full-screen reader.
            if (wide && e.key === 'Escape') e.stopPropagation()
            return
          }
          if (e.ctrlKey || e.metaKey || target.closest('dialog,[role=dialog],[role=menu]') ||
            el.closest('.paper-atlas')?.querySelector('dialog[open]')) return
          const editing = target.isContentEditable || target.closest('input,textarea,select,[role=textbox],[role=combobox]')
          let run
          if (e.key === 'Escape' && !e.altKey && !e.shiftKey) {
            if (el.querySelector('.pa-search') || editing && !target.closest('.pa-outline,.pa-find')) return
            if (!tools && (marking || range)) {
              e.preventDefault()
              e.stopPropagation()
              closeSelection()
              return
            }
            if (!tools) return
            run = () => {
              if (tools === 'search') find('')
              toggle(tools)()
              el.focus({ preventScroll: true })
            }
          } else if (editing) return
          else if (e.altKey && !e.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            run = () => travel(e.key === 'ArrowLeft' ? -1 : 1)
          } else if (singleKeys && !e.altKey && (!e.shiftKey || e.key === '?') && e.key.length === 1) {
            run = commands[e.key.toLowerCase()]?.[1]
          }
          if (!run) return
          e.preventDefault()
          e.stopPropagation()
          if (!e.repeat || e.altKey) run()
        }
        // Handle only reader-owned commands, before the outer Escape listener.
        window.addEventListener('keydown', shortcut, true)
        return () => window.removeEventListener('keydown', shortcut, true)
      })
      useLayoutEffect(() => {
        if (!active) return
        const at = cursor.current
        const saved = resume.current && history.same(at, resume.current) ? resume.current.offsets : null
        resume.current = null
        if (showPDF) {
          const view = sheet.current
          view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
          align(at, 'pdf', at.i === 0, false, saved)
        }
        if (showText) align(at, 'text', at.i === 0, false, saved)
        setChapter(chapterAt(at)?.id || '')
      }, [active, mode, wide, zoom, openOutline, pinned.side])
      // Reflow around the paragraph the reader is actually looking at, even
      // if the PDF is scrolled separately and owns the last selected position.
      const [format, setFormat] = useState(readType)
      useEffect(() => { remember('typography', format) }, [format])
      const typeAnchor = useRef()
      function changeType(next, nextSize) {
        if (next === format && size === nextSize) return
        const view = textView.current
        if (view?.clientHeight) {
          const y = view.getBoundingClientRect().top + Math.min(110, view.clientHeight * .26)
          const page = atHeight(view.children, y)
          const pos = { number: +page.dataset.page, i: Number(atHeight(page.children, y)?.dataset.row || 0) }
          typeAnchor.current = { ...pos, offsets: history.offsets(pos, null, view) }
        }
        setFormat(next)
        setSize(nextSize)
      }
      const lastPair = useRef()
      useLayoutEffect(() => {
        if (!active || !showText) return
        const pos = cursor.current
        const fingerprint = [language, size, !!doc.translated, progress?.done].join('/')
        const saved = typeAnchor.current
        typeAnchor.current = null
        if (saved) align(saved, 'text', saved.i === 0, false, saved.offsets)
        else if (lastPair.current && lastPair.current !== fingerprint) align(pos, 'text', pos.i === 0)
        lastPair.current = fingerprint
      }, [language, size, format, progress?.done, doc.translated, showText, active])
      useEffect(() => {
        if (!target) return
        search('')
        show('')
        if (target.anchor) {
          closeSelection()
          setQuote('')
          const rows = pages.find(p => p.number === target.number)?.rows || []
          const found = noteTools.resolve(rows, target.anchor)
          if (!found) {
            flash('原文位置已变化，仅定位到摘录所在页。')
            return locate(target.number)
          }
          return move({ ...found, number: target.number, mode: mode === 'pdf' ? 'pair' : mode,
            lang: language === 'both' ? lang : rows[found.i].source })
        }
        const a = target.annotation
        if (a) {
          closeSelection()
          setQuote('')
          const isPDF = a.source === 'pdf'
          const item = byId.get(a.page + '-' + a.i)
          if (!isPDF && item?.row.text.slice(a.start, a.end) !== a.quote) {
            flash('正文位置已变化，请按引文在这一页核对。')
            return locate(a.page)
          }
          const next = isPDF && mode === 'read' || !isPDF && mode === 'pdf' ? 'pair' : mode
          move({ number: a.page, i: item?.i ?? 0, annotation: a.id, mode: next,
            lang: isPDF || language === 'both' ? lang : item.row.source, box: a.boxes?.[0] })
          return
        }
        if (mode === 'pdf') setMode('pair')
        locate(target.number, target.quote)
      }, [target])
      function translate() { return send({ action: 'translate-article', paper: paper.id }) }
      function setLanguage(next) {
        if (mode === 'pdf') setMode('pair')
        setLang(next)
        selectText('')
      }
      function visit(hit) {
        setHitId(hit.item.id)
        move(hit.item, '', false, searchGroup.current ??= {})
      }
      function stepHit(delta) {
        if (!hits.length) return
        const i = hitIndex < 0 ? (delta > 0 ? 0 : hits.length - 1) : (hitIndex + delta + hits.length) % hits.length
        visit(hits[i])
      }
      function find(value) {
        setQuote('')
        setHitId('')
        search(value)
        if (!value.trim()) searchGroup.current = null
      }
      function closeSearch() {
        find('')
        show('')
        // In immersive mode the toolbar is hidden. Keep shortcuts in the
        // reader instead of leaving focus on the removed search input.
        const button = reader.current?.querySelector('[aria-label="搜索原文"]')
        const focus = button?.getClientRects().length ? button : reader.current
        focus?.focus({ preventScroll: true })
      }
      useEffect(() => {
        if (!searching || detail || preview.preview) return
        const escape = e => {
          const panel = reader.current?.closest('.paper-atlas')
          if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented || !panel || !reader.current.clientHeight ||
            panel.querySelector('dialog[open]') ||
            !reader.current.contains(e.target) && e.target.closest?.('input,textarea,select,[contenteditable=true]') ||
            !wide && !panel.contains(e.target) && !panel.matches(':hover')) return
          e.preventDefault()
          e.stopPropagation()
          closeSearch()
        }
        document.addEventListener('keydown', escape, true)
        return () => document.removeEventListener('keydown', escape, true)
      }, [searching, detail, preview.preview, wide])
      function capture(event) {
        const item = event.target.closest('[data-row]')
        if (!item || event.target.closest('button,summary')) return
        const range = event.currentTarget.ownerDocument.getSelection()
        const text = range && !range.isCollapsed && event.currentTarget.contains(range.anchorNode) &&
          event.currentTarget.contains(range.focusNode) ? range.toString().trim().slice(0, 2500) : ''
        const first = text && range.getRangeAt(0).startContainer
        const node = first && (first.nodeType === 1 ? first : first.parentElement)?.closest('[data-row]') || item
        move({ number: +node.closest('[data-page]').dataset.page, i: +node.dataset.row, cellRow: event.target.closest('tr')?.rowIndex }, 'text')
        const row = byId.get(node.closest('[data-page]').dataset.page + '-' + node.dataset.row)
        const span = text && annotations.textRange(range.getRangeAt(0), node, row)
        selectText(text, span || null)
        if (marking && text && !span) flash('请选择同一段内的原文，不含排版公式，最多 2500 字。')
      }
      function pickWords(span, first) {
        if (span.end - span.start > 500 || span.quote.length > 2500) {
          selectText('')
          return flash('一次最多选择 500 个词、2500 字。')
        }
        const rows = pages.find(p => p.number === span.page).rows
        const i = history.rowAt(rows, first.y + first.h / 2, first.x, first.x + first.w)
        move({ number: span.page, i }, 'pdf')
        selectText(span.quote, span)
      }
      const current = selected || readingRow
      const selectedPage = pages.find(p => p.number === current.number)
      const passage = selectedPage?.rows[current.i]
      const destination = references?.targets[current.number + '-' + current.i]
      const citation = previews.passage(passage, byId.get(destination?.caption)?.row.text || destination?.label,
        current.cellRow, selectedPage?.rows[current.i + 1])
      const source = citation.text || selectedPage?.rows.find(row => row.text)?.text || ''
      const isTranslation = !citation.structured && !range && selection && !source.includes(selection) && !!doc.translations?.[current.number]?.[current.i]
      const excerpt = isTranslation || citation.structured ? source : selection || source
      const note = () => take({ title: '第 ' + current.number + ' 页摘录', page: current.number,
        anchor: noteTools.anchor(current.i, passage, citation.selected || excerpt, range?.source === 'text' ? range.start : undefined),
        body: isTranslation ? excerpt + '\n\n译文摘录　' + selection : excerpt })
      const followUp = () => ask(isTranslation ? '我选中的译文是「' + selection + '」。请对照原文解释它的含义。' :
        citation.selected ? '请结合表头和单位解释「' + citation.selected + '」这行数据的意义和局限。' :
        '请解释这段内容的含义和它在论文中的作用。', current.number, null, excerpt, citation.notice)
      const original = async () => {
        try { saveFile(await api(state.session, { paper: paper.id, page: number, action: 'pdf' }), paper.title.slice(0, 90) + '.pdf') }
        catch (e) { fail(e.message) }
      }
      const zoomTo = v => magnify(Math.max(75, Math.min(330, v)))
      const zoomControls = showPDF && actions(icon('minus', '缩小原版', () => zoomTo(zoom - 15), { disabled: zoom <= 75 }),
        btn(zoom + '%', () => zoomTo(100), { className: 'pa-quiet', title: '适应页宽' }),
        icon('plus', '放大原版', () => zoomTo(zoom + 15), { disabled: zoom >= 330 }))
      const editLayout = paper.pdf && layout.geometry && (() => { preview.close(); closeSelection(); correct(current) })
      const bookmarked = nav.marks.some(m => history.same(m, cursor.current))
      const bookmark = () => nav.toggle(snapshot())
      const pin = () => pinned.pin(current.number + '-' + current.i)
      const peek = () => {
        const crop = paragraphCrop(passage)
        if (!crop) return setMode('pdf')
        preview.close()
        expand({ crop, label: '第 ' + current.number + ' 页 · 原版局部', ratio: selectedPage.aspect * crop.w / crop.h,
          load: visible => fetchPage(current.number, visible) })
      }
      const viewPage = (p, i, from) => {
        if (mode !== 'pair') setMode('pair')
        move({ number: p.number, i }, from)
      }
      function paragraph(p, row, i) {
        const kind = row.kind
        const matches = results?.get(p.number + '-' + i)?.parts
        const focus = selected?.number === p.number && selected.i === i ? selected.excerpt : null
        const highlights = lang => matches?.find(part => part.lang === lang && part.field !== 'structure')?.marks ||
          (focus && !focus.structure && lang === row.source ? focus.marks : quote)
        const pair = doc.translations?.[p.number]?.[i]
        const main = pair && language !== 'both' ? language : row.source
        const query = highlights(main)
        const shared = { key: i, 'data-row': i, className: 'pa-para is-' + kind +
          (kind === 'heading' ? ' level-' + (row.level || 1) : '') +
          (selected?.number === p.number && selected.i === i ? ' is-current' : '') }
        if (Object.hasOwn(blockLabels, kind)) {
          const graphic = row.crop && paper.pdf && h(Illustration, { page: p, row, fetchPage, expand })
          if (row.structured) return h('div', shared,
            h(Structured, { row, math: state.math, captionQuery: query, view: () => articleActions.current.viewPage(p, i, 'text'),
              query: focus?.structure ? focus.marks : row.structured.text === row.text ? query :
                matches?.find(part => part.field === 'structure')?.marks || quote }, graphic))
          return h('div', shared, kind === 'figure' ? graphic :
            h(Technical, { row, math: state.math, query, view: () => articleActions.current.viewPage(p, i, 'text') }, graphic))
        }
        const links = references?.links[p.number + '-' + i]
        const second = main === 'en' ? 'zh' : 'en'
        const heading = kind === 'title' ? 'h1' : kind === 'heading' ? 'h' + ((row.level || 1) + 1) : 'p'
        const id = p.number + '-' + i
        const original = !pair || main === row.source
        const marks = byRow.get(id)?.filter(a => row.text.slice(a.textStart, a.textStart + a.quote.length) === a.quote)
        const foldable = tree.branches.has(id)
        if (foldable) shared.className += ' has-fold'
        return h('div', shared,
          foldable && foldButton(byId.get(id)),
          h(heading, { lang: main, 'data-pa-source': original ? '' : undefined },
            typeset(pair?.[main] || row.text, state.math, query, links?.[main], referenceProps, original && marks, selected?.annotation)),
          (language === 'both' || matches?.some(part => part.lang === second) && hitId === p.number + '-' + i &&
            selected?.number === p.number && selected.i === i) &&
            pair && pair[main] !== pair[second] &&
            h('p', { lang: second, className: 'pa-translation', 'data-pa-source': original ? undefined : '' },
              typeset(pair[second], state.math, highlights(second), links?.[second], referenceProps, !original && marks, selected?.annotation)))
      }
      const viewport = showPDF && h('div', { className: 'pa-paper-view', ref: sheet, tabIndex: 0, 'aria-label': 'PDF 原版',
        onScroll: () => sync('pdf') },
        ...pages.map(p => h(PaperPage, { key: p.number + '/' + (layout.edit?.revision || ''), page: p, fetchPage, zoom, references, referenceProps,
          entries: byPage.get(p.number), target: selected?.annotation, range, pickWords: marking ? pickWords : null,
          selected: !selected?.annotation && selected?.number === p.number && selected.i, read: () => setMode('read'), pick: i => viewPage(p, i, 'pdf') })))
      // Updating the current row shouldn't typeset every paragraph in the paper.
      const articles = useMemo(() => showText && pages.map(p => {
        // Keep only visible DOM children so scroll hit testing remains ordered.
        const rows = p.rows.map((r, i) => tree.cover(p.number + '-' + i, folded) ? null : paragraph(p, r, i))
        if (!rows.some(Boolean) && tree.cover(p.number + '-0', folded)) return null
        return h('article', { className: 'pa-reading', 'data-page': p.number, key: p.number, 'aria-label': '正文第 ' + p.number + ' 页' },
          !rows.length && muted('本页没有可读文字，请查看原版。'), ...rows)
      }), [showText, pages, tree, folded, byId, byRow, language, doc.translations, state.math, paper.pdf,
        fetchPage, references, preview.preview?.ids, results, hitId, selected, quote])
      const text = showText && h('div', { className: 'pa-text-view', ref: textView, tabIndex: 0, 'aria-label': '连续正文',
        'data-face': format.face, 'data-measure': format.measure, 'data-leading': format.leading, 'data-gap': format.gap,
        onScroll: () => sync('text'), onMouseUp: capture, onKeyUp: capture },
        articles)
      function bookmarkTitle(m) {
        const item = byId.get(m.number + '-' + m.i)
        return (item && (cards.copyOf(item, model).row.text || model.targets[item.id]?.label) || '原版').slice(0, 42) + ' · p.' + m.number
      }
      const toc = openOutline && h(Navigator, {
        folding: { tree, ids: folded, set: changeFolds },
        rail: outlineRef, category, model, choose: setCategory, close: toggle('outline'),
        counts: { marks: nav.marks.length, outline: tree.count || outline.length || pages.length },
        marks: h('section', { className: 'pa-bookmarks' },
          h('div', { className: 'pa-bar' }, muted('书签 · ' + nav.marks.length),
            tag(nav.marks.some(m => history.same(m, cursor.current)) ? '移除当前书签' : '收藏当前位置', () => nav.toggle(snapshot()))),
          ...nav.marks.map(m => h('div', { key: m.number + '-' + m.i, className: 'pa-actions' },
            btn(bookmarkTitle(m),
              () => { move(m); show('') }, { className: 'pa-toc-item' }),
            icon('close', '移除第 ' + m.number + ' 页书签', () => nav.toggle(m))))),
        outline: outline.length ? outline.map(item => {
          const { row, id, number, pair } = item
          if (tree.cover(id, folded)) return null
          const entry = btn(h(Fragment, null,
            h('span', null, titleOf(item), language === 'both' && pair && pair.en !== pair.zh &&
              h('small', null, pair[row.source === 'en' ? 'zh' : 'en'])),
            h('span', { className: 'pa-folio' }, number)),
          () => { move(item); show('') },
          { key: id, className: 'pa-toc-item toc-' + (row.kind === 'title' ? 0 : row.level || 1),
            'aria-current': (tree.cover(chapter, folded)?.id || chapter) === id ? 'location' : undefined })
          return row.kind === 'title' ? entry : h('div', { key: id, className: 'pa-toc-row',
            style: { paddingLeft: ((row.level || 1) - 1) * 13 + 'px' } }, tree.branches.has(id) && foldButton(item), entry)
        }) : h(Fragment, null, muted('未识别到章节，可按页跳转。'),
          ...pages.map(p => btn('第 ' + p.number + ' 页', () => { locate(p.number); show('') },
            { key: p.number, className: 'pa-toc-item' }))),
      })
      const chapterHere = state.chapters?.findLast(c => {
        const [page, row] = c.anchor.split('-').map(Number)
        return page < current.number || page === current.number && row <= current.i
      })
      const status = progress?.refreshTerms && progress.status === 'running' ?
        h(Fragment, null, '正在更新术语相关译文…', tag('暂停', () => send({ action: 'pause-translation', paper: paper.id })))
        : progress?.status === 'running' ?
        h(Fragment, null, h('span', { className: 'pa-dot is-on' }), progress.chapter ? (progress.replace ? '正在重译本章…' : '正在翻译所选章节…') :
          progress.partial ? '已保存对齐的译文，正在补译缺失段落…' : progress.total > 1 ?
          '连续翻译中 · 已完成 ' + progress.done + ' / ' + progress.total + ' 批' : '正在翻译全文…',
          tag('暂停', () => send({ action: 'pause-translation', paper: paper.id })))
        : progress?.chapter ? h(Fragment, null, progress.error || '章节翻译已暂停。', tag('查看章节', toggle('center')))
        : need && h(Fragment, null,
          h('span', null, progress?.error || (doc.translations ? '已保留现有译文。' : '暂无译文，调用前将确认费用范围。')),
          state.chapters?.length > 1 && chapterHere && chapterHere.done < chapterHere.total &&
            tag(chapterHere.title === '篇首' ? '翻译篇首' : '翻译本章', () => send({ action: 'translate-article', paper: paper.id, chapter: chapterHere.id })),
          tag(progress?.error ? '重试翻译' : doc.translations ? '继续翻译' : '翻译全文', translate))
      const chapterItem = outline.find(o => o.id === chapter)
      return h('section', { className: 'pa-reader', ref: reader, tabIndex: -1, hidden: !active, style: { '--reading-size': size + 'px' },
        onKeyDown: e => {
          if (preview.preview || e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229 || e.target.isContentEditable ||
              e.target.closest('button,select,input,textarea,dialog,[role=dialog],[role=textbox]') ||
              e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            const next = pages[index + (e.key === 'ArrowLeft' ? -1 : 1)]
            if (next) { e.preventDefault(); locate(next.number) }
          }
        } },
        immersion.quiet && h('div', { className: 'pa-locator' },
          icon('chrome', '显示阅读工具栏', immersion.reveal, { 'aria-expanded': false }),
          h('span', { className: 'pa-now', title: paper.title }, chapterItem ? titleOf(chapterItem) : paper.title),
          state.record && toolkit.recordButton,
          h('span', { className: 'pa-folio' }, (index + 1) + ' / ' + pages.length),
          btn('退出沉浸', immersion.exit, { className: 'pa-quiet', title: '退出沉浸 · Esc' })),
        h('div', { className: 'pa-toolbar' }, navigation,
          h('div', { className: 'pa-controls' },
            actions(btn(h(Fragment, null, glyph('list'), '大纲'),
              () => directory('outline'), { className: 'pa-quiet', 'aria-label': '文章大纲', title: '文章大纲', 'aria-expanded': openOutline, 'aria-pressed': openOutline && category === 'outline' }),
            !sidebar && icon('gallery', '图表导航', () => directory('visual'), { 'aria-pressed': openOutline && category === 'visual' }),
            choices('伴读语言', { both: '双语', zh: '中文', en: '英文' }, showText ? language : null, setLanguage),
            !compact && icon('translation', '翻译管理', toggle('center'), { 'aria-haspopup': 'dialog' })),
            actions(!compact && zoomControls,
              !compact && btn('Aa', toggle('type'), { title: '阅读设置', 'aria-label': '阅读设置', className: 'pa-icon', 'aria-pressed': tools === 'type' }),
              icon('find', '搜索原文', toggle('search'), { 'aria-pressed': tools === 'search' }),
              sidebar && btn(h(Fragment, null, glyph('more'), '工具'), () => { preview.close(); setMore(true) },
                { className: 'pa-quiet', 'aria-label': '更多工具', 'aria-haspopup': 'dialog', title: '更多工具' })))),
        more && sidebar && active && h(ReaderTools, { close: () => setMore(false), zoom: compact && zoomControls,
          groups: [
            ['阅读', ['settings', '阅读设置', toggle('type')], ['keyboard', '阅读快捷键', openKeys],
              compact && ['quiet', toolkit.immersed ? '退出沉浸' : '沉浸阅读', toolkit.immerse],
              ['gallery', '图表导航', () => openDirectory('visual')],
              compact && ['translation', '翻译管理', toggle('center')],
              compact && ['terms', '术语管理', toolkit.glossary]],
            compact && ['当前位置',
              ['bookmark', bookmarked ? '移除书签' : '收藏当前位置', bookmark],
              passage && ['pin', '固定当前段落', pin]],
            ['文档', editLayout && ['annotate', '版面纠错', editLayout],
              paper.pdf && ['save', '下载原 PDF', original], ['open', '换一篇', toolkit.change]],
          ].filter(Boolean) }),
        tools === 'center' && h(center.Center, { state, send, close: () => show(''), jump, ui: { btn, icon, muted } }),
        searching && h(SearchPanel, { query: needle, change: find, scope, setScope, kind: kindFilter, setKind: setKindFilter,
          hits, current: hitIndex, translated: book.translated, visit, step: stepHit, close: closeSearch }),
        tools === 'type' && h(TypePanel, { format, size, change: changeType, warm, setWarm,
          editLayout,
          download: paper.pdf && original, close: () => show('') }),
        correcting && h(LayoutEditor, { doc, target: correcting, pick: correct, session: state.session, send, fetchPage,
          running: progress?.status === 'running', close: () => correct(null) }),
        status && h('div', { className: 'pa-options pa-progress', role: 'status' }, status),
        detail && h(Detail, { detail, close: () => expand(null) }),
        h('div', { className: 'pa-stage' }, toc, h(ReaderCanvas, { viewport, text, guard, reflow }),
          pinned.current && pinned.ids.every(id => byId.has(id)) && h(PinPanel, { api: pinned, model }),
          preview.preview && preview.preview.ids.every(id => model.targets[id]) && h(cards.Preview, { api: preview, model })),
        active && help && h(ReaderKeys, { commands, enabled: singleKeys, close: () => showHelp(false),
          change: value => { remember('reader-keys', value); enableKeys(value) } }),
        (marking || range) && h(AnnotationBar, { range, pdf: showPDF, flash, close: closeSelection,
          edit: entry => editAnnotation(entry, closeSelection), list: () => { closeSelection(); listAnnotations() } }),
        h('div', { className: 'pa-page-progress' }, h('span', { style: { width: 100 * (index + 1) / pages.length + '%' } })),
        h('div', { className: 'pa-pager' + (selection || selected ? ' has-target' : '') },
          actions(h('div', { className: 'pa-trail' },
            (!compact || nav.canBack) && icon('back', '后退', () => travel(-1), { title: '后退 · Alt + ←', disabled: !nav.canBack }),
            (!compact || nav.canForward) && icon('forward', '前进', () => travel(1), { title: '前进 · Alt + →', disabled: !nav.canForward }),
            !compact && icon('bookmark', '收藏当前位置', bookmark, { 'aria-pressed': bookmarked })),
            icon('prev', '上一页', () => locate(pages[index - 1].number), { disabled: !index }),
            h('select', { 'aria-label': '选择页码', value: number, onChange: e => locate(Number(e.target.value)) },
              ...pages.map(p => h('option', { key: p.number, value: p.number },
                p.number === number && pages.length > 1 ? number + ' / ' + pages.at(-1).number : '第 ' + p.number + ' 页'))),
            icon('next', '下一页', () => locate(pages[index + 1].number), { disabled: index === pages.length - 1 }),
            !sidebar && icon('keyboard', '阅读快捷键', openKeys, { title: singleKeys ? '阅读快捷键 · ?' : '阅读快捷键',
              'aria-haspopup': 'dialog', 'aria-keyshortcuts': singleKeys ? '?' : undefined })),
          h('span', { className: 'pa-extra pa-muted pa-now' }, selection ? '已选 ' + selection.length + ' 字' :
            chapterItem ? titleOf(chapterItem) : showPDF ? '点击原文定位段落' : '选中文字后追问'),
          actions(mode === 'pair' && icon('link', '同步滚动', toggleSync, { 'aria-pressed': linked }),
            paper.pdf && mode === 'read' && btn('原段', peek,
              { className: 'pa-quiet', 'aria-label': '查看原版段落', title: '查看原版段落' }),
            btn(compact ? '批注' : glyph('annotate'), () => {
              if (marking || range) closeSelection()
              else { preview.close(); mark(true) }
            }, { className: compact ? 'pa-quiet' : 'pa-icon', 'aria-label': '划词批注', 'aria-pressed': marking || !!range, title: marking || range ? '退出划词' : '划词批注' }),
            !compact && icon('pin', '固定当前段落', pin, { disabled: !passage }),
            btn(h(Fragment, null, glyph('ask'), '追问'), followUp,
              { className: 'pa-quiet', 'aria-label': '加入追问', title: '加入追问', disabled: !excerpt }),
            btn(h(Fragment, null, glyph('note'), '摘录'), note, { className: 'pa-quiet', 'aria-label': '摘录到笔记', title: '摘录到笔记', disabled: !excerpt }))))
    }



    return { ReadingPane, AnnotationEditor, AnnotationList }
  },
})
