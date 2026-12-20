window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.preview.js',
  factory(require) {
    const { createElement: h, useRef, useState, useEffect, useLayoutEffect, Fragment } = require('react')
    const styles = `
    .paper-atlas .pa-preview{position:absolute;z-index:9;display:flex;flex-direction:column;width:min(425px,calc(100% - 20px));max-height:min(490px,calc(100% - 16px));background:var(--base);color:var(--ink);border:1px solid var(--edge);border-radius:12px;box-shadow:0 12px 50px #0b24262b,0 1px 6px #03191612;overflow:hidden;font:14px/1.6 system-ui}
    .paper-atlas .pa-ref-head,.paper-atlas .pa-ref-actions{display:flex;flex-wrap:wrap;align-items:center;gap:3px;padding:7px 11px;flex-shrink:0}
    .paper-atlas .pa-ref-head{background:var(--pad);border-bottom:1px solid var(--edge);font-size:13px;gap:7px}
    .paper-atlas .pa-ref-head strong{letter-spacing:.01em;color:var(--teal);font-weight:650;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .paper-atlas .pa-ref-head small{color:var(--sub);font:12px/1.5 system-ui;font-variant-numeric:tabular-nums}
    .paper-atlas .pa-ref-content{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;min-height:0;flex:1 1 auto;padding:14px 16px;user-select:text;text-align:left;cursor:text}
    .paper-atlas .pa-ref-content .pa-figure{width:100%!important;max-width:100%;margin:0 auto;background:#fff;border-radius:5px;padding:7px;border:1px solid var(--edge)}
    .paper-atlas .pa-ref-content .pa-figure+.pa-ref-copy{margin-top:10px;font:13px/1.6 system-ui;color:var(--sub)}
    .paper-atlas .pa-ref-content pre{font:13px/1.65 ui-monospace,monospace;overflow:auto;white-space:pre;padding:8px;margin:0;background:var(--pad)}
    .paper-atlas .pa-ref-copy{font:16px/1.65 var(--prose);white-space:pre-line}
    .paper-atlas .pa-ref-copy+.pa-ref-copy{margin-top:.65em}
    .paper-atlas .pa-ref-copy.is-heading{font-weight:650;line-height:1.4;font-size:18px}
    .paper-atlas .pa-ref-copy [lang=zh]{line-height:1.8}
    .paper-atlas .pa-ref-secondary{display:block;margin-top:.4em;color:var(--teal)}
    .paper-atlas .pa-ref-actions{border-top:1px solid var(--edge)}
    .paper-atlas .pa-ref-actions button{display:inline-flex;align-items:center;justify-content:center;gap:4px;font-size:12px;padding:4px 8px;white-space:nowrap}
    .paper-atlas .pa-ref-actions .pa-main{margin-left:auto;border-radius:6px}
    .paper-atlas .pa-ref-tabs{display:flex;align-items:center;gap:4px;padding:6px 10px;overflow:auto;flex-shrink:0;border-bottom:1px solid var(--edge);scrollbar-width:thin}
    .paper-atlas .pa-ref-tabs button{flex-shrink:0;white-space:nowrap}
    `

    // Delay transient hover so crossing references during ordinary reading
    // doesn't start extra raster work. A tap or keyboard activation sticks.
    function usePreview(active, jump) {
      const [preview, set] = useState(null)
      const timer = useRef(), panel = useRef()
      const cancel = () => clearTimeout(timer.current)
      const close = () => { cancel(); set(null) }
      function onScroll(view) {
        cancel()
        // Focusing an off-screen citation scrolls it into view synchronously,
        // but the scroll event can arrive after Enter opened the preview.
        set(p => p?.sticky && view.contains(p.anchor) &&
          view.scrollTop === p.top && view.scrollLeft === p.left ? p : null)
      }
      const leave = () => {
        cancel()
        timer.current = setTimeout(() => set(p => p?.sticky ? p : null), 300)
      }
      const choose = index => set(p => p && { ...p, index, sticky: true })
      useEffect(() => {
        if (!active) close()
        return cancel
      }, [active])
      useEffect(() => {
        if (!preview) return
        function outside(e) {
          if (!panel.current?.contains(e.target) && !preview.anchor.contains(e.target) &&
              !e.target.closest('dialog') && !panel.current?.closest('.paper-atlas')?.querySelector('dialog[open]')) close()
        }
        function escape(e) {
          if (e.key !== 'Escape' || panel.current?.closest('.paper-atlas')?.querySelector('dialog[open]')) return
          e.stopPropagation()
          e.preventDefault()
          if (preview.sticky) preview.anchor.focus({ preventScroll: true })
          close()
        }
        document.addEventListener('pointerdown', outside, true)
        document.addEventListener('keydown', escape, true)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          document.removeEventListener('keydown', escape, true)
        }
      }, [preview])
      function props(link, label) {
        const ids = link.targets
        function open(anchor, sticky) {
          cancel()
          if (sticky) {
            const view = anchor.closest('.pa-text-view,.pa-paper-view')
            set({ anchor, ids, index: 0, sticky, top: view?.scrollTop, left: view?.scrollLeft })
          } else timer.current = setTimeout(() => {
            if (anchor.isConnected && anchor.matches(':hover')) set(p => p?.sticky ? p : { anchor, ids, index: 0 })
          }, 230)
        }
        return {
          'data-ref': ids.join(' '), 'aria-haspopup': 'dialog',
          'aria-expanded': preview?.ids === ids, 'aria-label': '预览 ' + label,
          onPointerEnter: e => { if (e.pointerType === 'mouse') open(e.currentTarget, false) },
          onPointerLeave: leave,
          onClick: e => {
            if (e.detail === 0 || e.nativeEvent.pointerType === 'touch' || ids.length > 1 ||
                !window.matchMedia('(hover: hover)').matches) return open(e.currentTarget, true)
            close()
            jump(ids[0])
          },
        }
      }
      return { preview, props, panel, cancel, close, onScroll, leave, choose }
    }

    // The page raster is shared with the PDF view. Only the selected crop
    // leaves the viewer, even when the entire page is cached.
    async function cropPNG(item, model) {
      const asset = await model.fetchPage(item.number, () => true)
      if (!asset?.image) throw Error('页面还未加载')
      const image = new Image()
      image.src = asset.image
      await image.decode()
      const { x, y, w, h } = item.row.crop
      const canvas = document.createElement('canvas')
      const left = Math.floor(x * image.naturalWidth), top = Math.floor(y * image.naturalHeight)
      canvas.width = Math.ceil((x + w) * image.naturalWidth) - left
      canvas.height = Math.ceil((y + h) * image.naturalHeight) - top
      canvas.getContext('2d').drawImage(image, -left, -top)
      return new Promise((resolve, reject) => canvas.toBlob(blob =>
        blob ? resolve(blob) : reject(Error('无法导出图片')), 'image/png'))
    }

    // Use the same matched source that is displayed and searched in the reader.
    // Never silently substitute a figure caption for its data.
    function passage(row, caption, cellRow, context) {
      const block = row?.structured
      if (!block?.text || block.kind === 'heading') {
        const text = row?.text || caption || ''
        return row?.kind === 'figure'
          ? { text: text || '原图', notice: '仅有图注或编号，未附原图。需要读图时，请先复制原图并粘贴到对话。' }
          : { text }
      }
      const title = { table: '表', equation: '式', algorithm: '算法' }[block.kind]
      const prefix = title + (block.num ? ' ' + block.num : '')
      const lines = block.cells && block.text.split('\n')
      const selected = cellRow > 0 && lines?.[cellRow]
      const label = block.kind === 'algorithm' ? row.text.split('\n')[0] : block.cells && caption
      const header = [prefix, label && label.slice(0, 180)].filter(Boolean).join('　') + '\n'
      const limit = 2500 - header.length
      let text = block.text
      if (text.length > limit) {
        if (selected) text = lines[0] + '\n[…]\n' + selected
        if (text.length > limit) text = text.slice(0, limit - 4).replace(/[\uD800-\uDBFF]$/, '') + '\n[…]'
      }
      const nearby = context?.kind === 'body' && !block.cells && text.length + 80 < limit
        ? '\n\n' + context.text.slice(0, Math.min(360, limit - text.length - 2)) : ''
      return { text: header + text + nearby, selected, structured: true }
    }

    function components({ btn, icon, glyph, typeset, Illustration, saveFile }) {
      function copyOf(item, model) {
        const target = model.targets[item.id]
        const caption = model.byId.get(target?.caption)
        if (caption) return caption
        return item
      }
      function Text({ item, model }) {
        const { row, pair } = item
        const other = row.source === 'en' ? 'zh' : 'en'
        if (!row.text) return null
        if (['algorithm', 'code', 'formal'].includes(row.kind)) return h('pre', null, row.text)
        return h('div', { className: 'pa-ref-copy is-' + row.kind },
          h('span', { lang: row.source }, typeset(row.text, model.math, '')),
          pair?.[other] && pair[other] !== row.text && h('span', { className: 'pa-ref-secondary', lang: other },
            typeset(pair[other], model.math, '')))
      }
      function Body({ item, model, compact }) {
        const target = model.targets[item.id]
        const caption = copyOf(item, model)
        const context = model.byId.get(item.number + '-' + (item.i + 1))
        return h(Fragment, null,
          item.row.crop && h(Illustration, {
            page: model.pages.get(item.number), row: item.row, fetchPage: model.fetchPage, expand: model.expand,
          }),
          (!item.row.crop || caption !== item) && h(Text, { item: caption, model }),
          !compact && ['section', 'equation', 'formal'].includes(target?.kind) && context?.row.kind === 'body' &&
            h(Text, { item: context, model }))
      }
      function Actions({ item, model, jump, pinned }) {
        const target = model.targets[item.id]
        const caption = copyOf(item, model).row
        const citation = passage(item.row, caption.text || target?.label, null, model.byId.get(item.number + '-' + (item.i + 1))?.row)
        const source = citation.text || '原图'
        const label = target?.label || '选中段落'
        async function image(download) {
          try {
            if (download) saveFile(await cropPNG(item, model), label + '-p' + item.number + '-' + (item.i + 1) + '.png')
            else {
              if (!navigator.clipboard?.write || !window.ClipboardItem) throw Error()
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': cropPNG(item, model) })])
              model.flash('原图已复制。')
            }
          } catch { model.flash(download ? '原图导出失败，请稍后重试。' : '无法复制图片，可下载 PNG。') }
        }
        const copy = async () => {
          try { await navigator.clipboard.writeText(source); model.flash('已复制引用文本。') }
          catch { model.flash('剪贴板不可用，请选中文本复制。') }
        }
        return h('div', { className: 'pa-ref-actions' },
          btn(h(Fragment, null, glyph('ask'), '追问'), () => model.ask('请解释' + label + '在文中的作用。', item.number, null, source, citation.notice),
            { className: 'pa-quiet', title: '将问题与出处加入输入框' }),
          btn('复制', copy, { className: 'pa-quiet', title: '复制引用文本' }),
          item.row.crop && icon('copy', '复制原图', () => image(false)),
          item.row.crop && icon('save', '下载原图', () => image(true)),
          !pinned && icon('pin', '固定到参考窗口', () => model.pin(item.id)),
          btn(h(Fragment, null, '跳转', glyph('forward')), jump, { className: 'pa-main', 'aria-label': '跳转至 ' + label }))
      }

      function Preview({ api, model }) {
        const { panel, preview, close, choose, cancel, leave } = api
        const { ids, anchor, index, sticky } = preview
        const id = ids[index], target = model.targets[id], item = model.byId.get(id)
        useLayoutEffect(() => {
          const el = panel.current
          if (!el || !anchor.isConnected) { close(); return }
          const stage = el.parentElement
          function position() {
            const trigger = anchor.getBoundingClientRect(), space = stage.getBoundingClientRect()
            const w = el.offsetWidth, height = el.offsetHeight
            const x = trigger.left - space.left + trigger.width / 2 - w / 2
            const below = trigger.bottom - space.top + 8, above = trigger.top - space.top - height - 8
            const y = below + height <= space.height - 8 || above < 8 && trigger.top < space.top + space.height / 2 ? below : above
            el.style.left = Math.max(8, Math.min(x, space.width - w - 8)) + 'px'
            el.style.top = Math.max(8, Math.min(y, space.height - height - 8)) + 'px'
          }
          position()
          const observer = new ResizeObserver(position)
          observer.observe(stage)
          observer.observe(el)
          if (sticky) el.focus({ preventScroll: true })
          return () => observer.disconnect()
        }, [anchor, sticky])
        if (!target || !item) return null
        return h('div', { className: 'pa-preview', ref: panel, tabIndex: -1, role: 'dialog', 'aria-label': '引用预览',
          onKeyDown: e => {
            if (e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
            e.stopPropagation()
            e.preventDefault()
            choose((ids.length + index + (e.key === 'ArrowLeft' ? -1 : 1)) % ids.length)
          },
          onPointerEnter: cancel, onPointerLeave: leave, onFocus: cancel,
          onPointerDown: () => { cancel(); if (!sticky) choose(index) } },
          h('div', { className: 'pa-ref-head' }, h('strong', null, target.label),
            h('small', null, '第 ' + item.number + ' 页'), icon('close', '关闭预览', () => {
              anchor.focus({ preventScroll: true })
              close()
            })),
          ids.length > 1 && h('div', { className: 'pa-ref-tabs' },
            ...ids.map((key, i) => btn(model.targets[key].label, () => choose(i),
              { key, className: 'pa-quiet', 'aria-pressed': index === i }))),
          h('div', { className: 'pa-ref-content', key: id }, h(Body, { item, model })),
          h(Actions, { item, model, jump: () => { close(); model.jump(id) } }))
      }
      return { Preview, Body, Actions, Text, copyOf }
    }
    return { styles, components, usePreview, passage }
  },
})
