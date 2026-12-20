// DSH loads client bundles as named factories. Use the host's React instance.
window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas',
  deps: ['./client.history.js', './client.preview.js', './client.index.js', './client.pin.js', './client.search.js',
    './client.annotations.js', './client.notes.js', './client.layout.js', './client.glossary.js', './client.center.js', './client.models.js'],
  factory(require) {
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
    const history = require('./client.history.js')
    const { createElement: h, useState, useEffect, useLayoutEffect, useMemo, useRef, Fragment } = require('react')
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
    .paper-atlas .pa-head.is-quiet,.paper-atlas .pa-head.is-quiet~.pa-reader>:is(.pa-toolbar,.pa-pager){display:none}
    .paper-atlas .pa-head.is-quiet~.pa-options{display:none}
    .paper-atlas .pa-locator{display:flex;flex-shrink:0;align-items:center;gap:10px;padding:3px clamp(8px,2cqi,26px);background:var(--base);border-bottom:1px solid var(--edge);color:var(--sub);font-size:12px}
    .paper-atlas .pa-locator .pa-now{font:500 14px/1.45 var(--prose);text-align:left;padding:0}
    .paper-atlas .pa-locator .pa-folio{white-space:nowrap}
    .paper-atlas .pa-locator .pa-quiet{color:var(--teal);padding:3px 6px}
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
    .paper-atlas .pa-trail{display:flex;align-items:center;border-right:1px solid var(--edge);padding-right:6px;margin-right:5px}
    .paper-atlas .pa-bookmarks{padding:0 3px 8px;border-bottom:1px solid var(--edge);margin:0 0 8px}
    .paper-atlas .pa-bookmarks .pa-bar{position:static;padding:0 3px 6px;border:0;margin:0;background:none}
    .paper-atlas .pa-bookmarks .pa-toc-item{flex:1;min-width:0;font-weight:400}
    .paper-atlas .pa-settings{padding:8px 18px 15px;overflow:auto;max-height:46%;border-bottom:1px solid var(--edge);flex-shrink:0;background:var(--sheet)}
    .paper-atlas .pa-settings .pa-check{padding-block:5px}
    .paper-atlas .pa-settings .pa-muted{margin:0 0 8px 22px}
    .paper-atlas.pa-ready>.pa-notice{margin:6px 12px;flex-shrink:0}
    .paper-atlas .pa-reader{min-height:0;display:flex;flex:1;flex-direction:column;--reading-size:18px}
    .paper-atlas .pa-canvas{display:flex;min-height:0;flex:1;container-type:inline-size}
    .paper-atlas .pa-panes{display:grid;min-width:0;min-height:0;flex:1;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);--grip:10px}
    .paper-atlas .pa-panes.is-pair{grid-template-rows:calc((100% - var(--grip)) * var(--rows)) var(--grip) minmax(0,1fr)}
    .paper-atlas .pa-divider{position:relative;z-index:1;display:grid;place-items:center;background:var(--pad);cursor:row-resize;user-select:none;touch-action:none;outline-offset:-2px}
    .paper-atlas .pa-divider:before{content:"";width:36px;height:3px;border-radius:4px;background:var(--sub);opacity:.58}
    .paper-atlas .pa-divider:is(:hover,:focus-visible,:active){background:var(--touch);outline-color:var(--teal)}
    .paper-atlas .pa-divider:is(:hover,:focus-visible,:active):before{background:var(--teal);opacity:1}
    .paper-atlas .pa-divider span{display:none;position:absolute;white-space:nowrap;pointer-events:none;padding:3px 10px;border-radius:6px;color:var(--base);background:var(--teal);font:12px/1.5 system-ui;font-variant-numeric:tabular-nums}
    .paper-atlas .pa-divider:is(:active,:focus-visible) span{display:block}
    @media (pointer:coarse){.paper-atlas .pa-panes{--grip:24px}}
    .paper-atlas .pa-paper-view{min-width:0;overflow:auto;position:relative;background:light-dark(#e9edec,#101413);overscroll-behavior:contain;scrollbar-width:thin}
    .paper-atlas .pa-leaf{position:relative;margin:0 auto;background:white;box-shadow:0 1px 9px #081b1918}
    .paper-atlas .pa-leaf img{display:block;margin:0;width:100%;height:auto;user-select:none;max-width:none}
    .paper-atlas .pa-overlay{position:absolute;background:transparent;border-radius:2px;border:0;min-width:0;min-height:0;padding:0;cursor:pointer;outline-offset:0}
    .paper-atlas .pa-overlay:hover,.paper-atlas .pa-overlay.is-current{background:rgba(27,158,126,.105);outline:1px solid #18826480}
    .paper-atlas .pa-overlay.is-current{background:#f5c33133;outline-color:#b5893255}
    .paper-atlas button.pa-ref{display:inline;background:none;font:inherit;line-height:inherit;letter-spacing:inherit;text-align:inherit;border:0;padding:0;border-radius:2px;color:var(--teal);text-decoration:underline;text-underline-offset:.17em;text-decoration-thickness:1px;text-decoration-color:color-mix(in srgb,var(--teal) 48%,transparent);cursor:pointer}
    .paper-atlas button.pa-ref:hover,.paper-atlas button.pa-ref[aria-expanded=true]{background:var(--touch);text-decoration-color:currentColor}
    .paper-atlas .pa-leaf .pa-hit{position:absolute;min-width:0;min-height:0;border:none;border-radius:0;box-shadow:inset 0 -1px #128c7966;background:transparent;padding:0}
    .paper-atlas .pa-leaf .pa-hit:hover,.paper-atlas .pa-leaf .pa-hit[aria-expanded=true]{background:#17b59033;outline:1px solid #138472}
    .paper-atlas .pa-text-view{min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;background:var(--sheet);scrollbar-width:thin;scroll-padding-block:16px}
    .paper-atlas .pa-reading{padding:20px clamp(19px,5%,48px) 56px;max-width:47em;margin:auto;font:var(--reading-size)/1.83 var(--prose);white-space:normal;letter-spacing:0}
    .paper-atlas .pa-reading .pa-para{position:relative;padding:5px 8px;margin:0 -8px .65em;cursor:text;border-radius:5px}
    .paper-atlas .pa-reading .pa-para:hover{background:light-dark(#17322a06,#ebfff308)}
    .paper-atlas .pa-reading .pa-para.is-current{background:light-dark(#ebf4ef,#243c35);box-shadow:inset 2px 0 var(--teal)}
    .paper-atlas .pa-para p{font:inherit;margin:0;white-space:pre-line;overflow-wrap:anywhere;user-select:text}
    .paper-atlas .pa-para p[lang=en]{line-height:1.73;font-size:1.055em;hyphens:auto}
    .paper-atlas .pa-para p[lang=zh]{letter-spacing:.017em;line-height:1.95}
    .paper-atlas .pa-text-view[data-face=sans] .pa-reading{--prose:system-ui,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif}
    .paper-atlas .pa-text-view[data-measure=narrow] .pa-reading{max-width:min(34em,90%)}
    .paper-atlas .pa-text-view[data-measure=full] .pa-reading{max-width:none}
    .paper-atlas .pa-text-view[data-leading=tight] .is-body p[lang=en]{line-height:1.48}
    .paper-atlas .pa-text-view[data-leading=tight] .is-body p[lang=zh]{line-height:1.65}
    .paper-atlas .pa-text-view[data-leading=loose] .is-body p[lang=en]{line-height:2}
    .paper-atlas .pa-text-view[data-leading=loose] .is-body p[lang=zh]{line-height:2.25}
    .paper-atlas .pa-text-view[data-gap=small] .is-body{margin-bottom:.2em}
    .paper-atlas .pa-text-view[data-gap=large] .is-body{margin-bottom:1.2em}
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
    .paper-atlas .pa-pager.has-target>.pa-actions:last-child .pa-quiet{color:var(--teal);background:var(--touch)}
    .paper-atlas .pa-tools .pa-tool-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
    .paper-atlas .pa-tools .pa-tool-grid button{display:flex;align-items:center;gap:8px;padding:10px 8px;border:0;background:var(--pad)}
    .paper-atlas .pa-tools .pa-tool-grid button:hover{background:var(--touch)}
    .paper-atlas .pa-tools .pa-tool-grid svg{color:var(--teal);flex-shrink:0}
    .paper-atlas .pa-tools .pa-tool-grid+div{margin-top:12px}
    .paper-atlas .pa-tools .pa-tool-grid+.pa-bar{padding:6px 2px;border:0;position:static}
    .paper-atlas .pa-tools .pa-tool-grid+.pa-bar button{min-width:38px;min-height:38px}
    .paper-atlas .pa-find input[type=search]{margin:0;padding:5px 8px;flex:1;min-width:85px}
    .paper-atlas .pa-info{padding:35px 24px;text-align:center;font:14px/1.75 system-ui,sans-serif;color:var(--sub)}
    .paper-atlas .pa-page-progress{height:2px;flex-shrink:0;background:var(--pad)}
    .paper-atlas .pa-page-progress span{display:block;background:var(--teal);height:100%;transition:width .16s}
    .paper-atlas dialog.pa-keys{width:min(414px,calc(100vw - 24px));max-height:88dvh;overflow:auto;overscroll-behavior:contain;padding:0;margin:auto;color:var(--ink);background:var(--base);border:1px solid var(--edge);border-radius:13px;box-shadow:0 16px 55px #051c2240}
    .paper-atlas .pa-keys::backdrop{background:#08161570}
    .paper-atlas .pa-keys .pa-bar{position:sticky;top:0;padding:10px 14px 10px 20px;background:var(--base);border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-keys .pa-bar strong{display:flex;align-items:center;gap:9px;color:var(--teal);font-size:16px}
    .paper-atlas .pa-keys section{padding:12px 20px 16px}
    .paper-atlas .pa-keys dl{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:7px 10px;font-size:13px;margin:12px 0 0}
    .paper-atlas .pa-keys dl+dl{padding-top:12px;border-top:1px solid var(--edge)}
    .paper-atlas .pa-keys dl[aria-disabled=true]{color:var(--sub);opacity:.75}
    .paper-atlas .pa-keys :is(dt,dd){margin:0;padding:0}
    .paper-atlas .pa-keys dd{display:flex;justify-content:flex-end;gap:4px}
    .paper-atlas .pa-keys kbd{min-width:25px;text-align:center;background:var(--pad);border:1px solid var(--edge);border-bottom-width:2px;border-radius:5px;padding:2px 6px;font:600 12px/1.4 system-ui}
    .paper-atlas .pa-essay{overflow:auto;min-height:0;flex:1;padding:20px clamp(16px,4%,40px) 50px;background:var(--sheet)}
    .paper-atlas .pa-essay[hidden]{display:none}
    .paper-atlas .pa-guide details{border-top:1px solid var(--edge);padding:14px 0}
    .paper-atlas .pa-guide summary{font-weight:600;line-height:1.5}
    .paper-atlas .pa-guide .pa-row{flex-wrap:wrap;gap:6px 12px}
    .paper-atlas .pa-evidence{margin:18px 0;border-left:3px solid var(--teal);padding-left:14px}
    .paper-atlas .pa-evidence>strong{font-size:13px;color:var(--teal)}
    .paper-atlas .pa-evidence>p{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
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
    .paper-atlas .pa-type{flex-shrink:0;max-height:min(36%,250px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;border-bottom:1px solid var(--edge);padding:7px 14px 12px}
    .paper-atlas .pa-type>div{max-width:1260px;margin:auto}
    .paper-atlas .pa-type .pa-bar{gap:3px;font-size:13px;margin-bottom:7px}
    .paper-atlas .pa-type-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 22px}
    .paper-atlas .pa-type-field{display:flex;align-items:center;gap:7px;color:var(--sub);font-size:12px;min-width:0;white-space:nowrap}
    .paper-atlas .pa-type-field .pa-cluster{flex:1}
    .paper-atlas .pa-type .pa-type-field .pa-cluster button{flex:1;text-align:center;padding:5px 1px;font-size:12px}
    .paper-atlas .pa-type-field .pa-actions{flex:1;justify-content:space-between;background:var(--pad);padding:1px 4px;border-radius:8px}
    .paper-atlas .pa-type-field .pa-level{color:var(--ink);text-align:center}
    @container (min-width:1160px){
      .paper-atlas .pa-type-grid{grid-template-columns:repeat(6,minmax(0,1fr))}
    }
    @container (max-width:560px){
      .paper-atlas .pa-type{padding:5px 10px 9px}
      .paper-atlas .pa-type-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 12px}
      .paper-atlas .pa-type-field{gap:4px}
    }
    @container (max-width:299px){
      .paper-atlas .pa-type-grid{grid-template-columns:1fr}
    }
    .paper-atlas.pa-warm{--base:light-dark(#fbf5e9,#26221c);--sheet:light-dark(#faf2e1,#211f1b);--ink:light-dark(#382f28,#f4e8d5);--edge:light-dark(#dfd5c3,#514435);--pad:light-dark(#eee6d6,#382f26)}
    @container (min-width:850px){
      .paper-atlas .pa-panes.is-pair{grid-template-columns:calc((100% - var(--grip)) * var(--columns)) var(--grip) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
      .paper-atlas .pa-divider{cursor:col-resize}
      .paper-atlas .pa-divider:before{width:3px;height:36px}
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
    .paper-atlas .pa-stage{position:relative;display:flex;flex:1;min-height:0;min-width:0;overflow:hidden}
    .paper-atlas .pa-canvas{min-width:0}
    .paper-atlas .pa-leaf{overflow:clip}
    .paper-atlas .pa-leaf>.pa-info{position:sticky;top:30%;color:#627771}
    .paper-atlas .pa-leaf+.pa-leaf{margin-top:14px}
    .paper-atlas .pa-leaf img{height:100%;position:absolute;inset:0}
    .paper-atlas .pa-overlay.is-current{background:#f9c63b52;outline:none}
    .paper-atlas .pa-paper-view,.paper-atlas .pa-text-view{overflow-anchor:none;scrollbar-gutter:stable}
    .paper-atlas .pa-reading{padding-block:0;line-height:1.8}
    .paper-atlas .pa-reading:first-child{padding-top:1.3em}
    .paper-atlas .pa-reading:last-child{padding-bottom:18vh}
    .paper-atlas .pa-reading+.pa-reading:before{content:"P. " attr(data-page);display:flex;align-items:center;color:var(--sub);font:500 10px/1.5 system-ui;letter-spacing:.1em;border-top:1px solid var(--edge);margin:20px 0 12px;padding-top:6px}
    .paper-atlas .pa-reading :is(h1,h2,h3,h4){color:var(--ink);font-family:var(--prose);line-height:1.3;text-wrap:pretty;letter-spacing:-.012em;margin:0;user-select:text}
    .paper-atlas .pa-reading h1{font-size:1.78em;font-weight:700;line-height:1.21;letter-spacing:-.027em}
    .paper-atlas .pa-reading h2{font-size:1.42em;font-weight:700}
    .paper-atlas .pa-reading h3{font-size:1.19em;color:var(--teal);font-weight:650}
    .paper-atlas .pa-reading h4{font-size:1.04em;font-weight:650;font-style:italic}
    .paper-atlas .pa-reading .pa-para.is-heading,.paper-atlas .pa-reading .pa-para.is-title{font-size:1em;font-weight:400;margin-top:1.2em;margin-bottom:.3em;line-height:1.45}
    .paper-atlas .pa-reading .pa-para.is-title{margin-top:0;margin-bottom:.7em}
    .paper-atlas .pa-reading .pa-para.is-heading.level-1{border-top:1px solid var(--edge);padding-top:1em;margin-top:1.6em}
    .paper-atlas .pa-reading .pa-para.is-heading:first-child{border-top:none;margin-top:0;padding-top:0}
    .paper-atlas .pa-reading .pa-para:is(.is-heading,.is-title) .pa-translation{font:550 1em/1.5 system-ui,sans-serif;margin-top:.32em;letter-spacing:.005em;border:0;padding:0;color:var(--teal)}
    .paper-atlas .pa-reading .is-title .pa-translation{font-size:1.18em}
    .paper-atlas .pa-reading .pa-para.is-meta,.paper-atlas .pa-reading .pa-para.is-caption{font:normal .81em/1.55 system-ui,sans-serif;color:var(--sub);text-align:center}
    .paper-atlas .pa-reading .pa-para.is-meta{margin-block:.2em;text-align:left}
    .paper-atlas .pa-reading .pa-para.is-caption p{line-height:1.6;padding:0;border:none}
    .paper-atlas .pa-reading .pa-para.is-figure{padding-block:0;margin-block:1.2em .25em}
    .paper-atlas .pa-figure{display:block;margin:0 auto}
    .paper-atlas .pa-figure .pa-crop,.paper-atlas .pa-detail .pa-crop{display:block;position:relative;overflow:hidden;background:white;width:100%;border:0;border-radius:3px;padding:0;text-align:center;cursor:zoom-in;color:#50615e}
    .paper-atlas .pa-crop img{position:absolute;max-width:none;max-height:none;pointer-events:none}
    .paper-atlas .pa-technical{border:1px solid var(--edge);background:var(--base);border-radius:7px;overflow:hidden;cursor:default}
    .paper-atlas .pa-data{max-width:100%;overflow:auto;padding:6px 12px 10px;user-select:text}
    .paper-atlas .pa-data table{border-collapse:collapse;width:100%;font:normal .88em/1.5 var(--prose);font-variant-numeric:tabular-nums}
    .paper-atlas .pa-data :is(th,td){padding:.45em .75em;white-space:nowrap;text-align:left;border-bottom:1px solid var(--edge)}
    .paper-atlas .pa-data tr:first-child{color:var(--teal);font-weight:600}
    .paper-atlas .pa-data tr:nth-child(even){background:var(--pad)}
    .paper-atlas .pa-structured>.pa-muted{margin:7px 12px}
    .paper-atlas .pa-procedure{font:600 .94em/1.5 var(--prose);padding:.65em .9em 0;user-select:text}
    .paper-atlas .pa-settings .pa-box .pa-muted{margin:4px 0}
    .paper-atlas .pa-drop.pa-companion{padding:8px 12px;margin:6px 0 9px}
    .paper-atlas .pa-technical .pa-figure{max-width:100%;padding:.65em;background:#fff}
    .paper-atlas .pa-legend,.paper-atlas .pa-detail .pa-bar{font:500 12px/1.5 system-ui;color:var(--sub);display:flex;align-items:center;flex-wrap:wrap;gap:4px 14px;padding:5px 12px;background:var(--pad)}
    .paper-atlas .pa-legend strong,.paper-atlas .pa-detail strong{color:var(--teal);margin-right:auto}
    .paper-atlas .pa-legend .pa-link{font-size:12px}
    .paper-atlas .pa-technical pre{font:normal .83em/1.65 ui-monospace,SFMono-Regular,Consolas,monospace;overflow:auto;padding:.85em 1em;margin:0;white-space:pre;tab-size:4;user-select:text;cursor:text}
    .paper-atlas .pa-technical summary{font:12px/1.5 system-ui;padding:7px 12px;color:var(--sub);cursor:pointer}
    .paper-atlas .pa-technical summary:hover{color:var(--teal)}
    .paper-atlas .pa-math{display:inline-block;vertical-align:middle;line-height:normal;max-width:100%;overflow-x:auto;overflow-y:hidden;padding:.15em 0}
    .paper-atlas .pa-technical .pa-math,.paper-atlas .pa-math:has(math[display=block]){display:block;padding:.85em;text-align:center}
    .paper-atlas dialog.pa-detail{width:min(94vw,1350px);max-width:100%;padding:0;border:none;margin:auto;border-radius:10px;overflow:hidden;color:var(--ink);background:var(--base);box-shadow:0 10px 48px #0004}
    .paper-atlas dialog.pa-detail.is-passage{width:min(94vw,800px)}
    .paper-atlas .pa-detail::backdrop{background:#081615ab}
    .paper-atlas .pa-detail .pa-scroll{overflow:auto;overscroll-behavior:contain;max-height:80vh;padding:14px;background:white}
    .paper-atlas .pa-detail .pa-crop{margin:auto;cursor:default}
    .paper-atlas .pa-progress{font-size:12px;background:var(--pad);padding-block:5px;justify-content:flex-start;gap:10px;color:var(--sub)}
    .paper-atlas .pa-progress .pa-link{margin-left:auto}
    .paper-atlas .pa-outline{position:absolute;z-index:3;inset:0 auto 0 0;background:var(--base);width:min(340px,92%);padding:0 13px 24px;overflow:auto;overscroll-behavior:contain;border-right:1px solid var(--edge);box-shadow:8px 0 24px #0c27160e;scrollbar-width:thin}
    .paper-atlas .pa-toc-item{display:flex;align-items:baseline;justify-content:space-between;gap:12px;width:100%;border:none;padding:8px 10px;margin-bottom:2px;line-height:1.5;border-radius:5px;background:none;font-weight:600}
    .paper-atlas .pa-toc-item.toc-0{font:bold 15px/1.4 var(--prose);margin-bottom:9px}
    .paper-atlas .pa-toc-item.toc-2,.paper-atlas .pa-toc-item.toc-3{font-weight:400;color:var(--sub);padding-left:24px}
    .paper-atlas .pa-toc-item.toc-3{padding-left:38px;font-size:12px}
    .paper-atlas .pa-toc-item small{display:block;font:400 12px/1.5 system-ui,sans-serif;margin-top:3px;color:var(--sub)}
    .paper-atlas button.pa-toc-item[aria-current]{background:var(--touch);color:var(--teal)}
    .paper-atlas .pa-folio{font:12px/1.6 system-ui,sans-serif;color:var(--sub);font-variant-numeric:tabular-nums}
    .paper-atlas .pa-now{min-width:0;flex:1;text-overflow:ellipsis;white-space:nowrap;text-align:center;overflow:hidden;padding-inline:10px}
    @container (min-width:1280px){
      .paper-atlas .pa-outline{position:relative;flex:0 0 clamp(270px,21cqi,342px);box-shadow:none}
    }
    @container (max-width:559px){
      .paper-atlas .pa-trail{margin:0 2px 0 0;padding-right:2px}
      .paper-atlas .pa-trail:empty{display:none}
      .paper-atlas .pa-pager{padding:5px 6px}
      .paper-atlas .pa-pager .pa-quiet{padding:5px 6px;font-size:13px}
      .paper-atlas .pa-pager .pa-quiet svg{display:none}
      .paper-atlas .pa-pager .pa-now{display:none}
      .paper-atlas .pa-controls{padding-block:4px}
      .paper-atlas .pa-reading:first-child{padding-top:.8em}
      .paper-atlas .pa-reading .pa-para.is-heading.level-1{margin-top:1.1em;padding-top:.6em}
    }
    @container (max-width:415px){
      .paper-atlas .pa-pager .pa-icon{min-width:25px;padding:4px}
      .paper-atlas .pa-pager select{max-width:66px;padding-inline:0}
      .paper-atlas .pa-controls{gap:0;padding-inline:5px}
      .paper-atlas .pa-controls .pa-cluster button{padding:4px 5px;font-size:12px}
      .paper-atlas .pa-controls :is(.pa-icon,.pa-quiet){min-width:27px;padding:5px}
      .paper-atlas .pa-pager .pa-quiet{padding:5px 4px}
      .paper-atlas .pa-reading h1{font-size:1.42em}
      .paper-atlas .pa-reading h2{font-size:1.25em}
    }
    @container (max-width:339px){
      .paper-atlas .pa-pager .pa-quiet{padding-inline:3px}
      .paper-atlas .pa-controls .pa-quiet svg{display:none}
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

    const paths = {
      back: 'M21 12H3m8-8-8 8 8 8', forward: 'M3 12h18m-8-8 8 8-8 8',
      annotate: 'M4 15L15 4l5 5L9 20H4zM12 7l5 5M3 21h18',
      bookmark: 'M6 3h12v18l-6-4-6 4z',
      translation: 'M3 5h11M8 3v2m4 0c-1 6-5 10-9 11m2-8 5 6m1 7 5-12 5 12m-8-4h6',
      gallery: 'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
      pin: 'M14 3l7 7-4 1-4 4-1 5-8-8 5-1 4-4zM8 16l-6 6',
      dock: 'M3 4h18v16H3zM13 4v16m3-12h2m-2 4h2',
      float: 'M3 7V4h18v16h-3M3 11h11v9H3z',
      resize: 'M13 20l7-7M7 20L20 7',
      keyboard: 'M2 5h20v14H2zM5 9h.2M9.5 9h.2M14 9h.2M18.5 9h.2M5 12h.2M9.5 12h.2M14 12h.2M18.5 12h.2M8 15h8',
      copy: 'M8 8h12v13H8zM15 5V3H3v13h2',
      list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
      link: 'M10 14l4-4m-7 1-2 2a4 4 0 0 0 6 6l2-2m-2-10 2-2a4 4 0 0 1 6 6l-2 2',
      prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', minus: 'M5 12h14', plus: 'M12 5v14M5 12h14',
      focus: 'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
      exit: 'M4 8h4V4m12 4h-4V4M8 20v-4H4m12 4v-4h4',
      quiet: 'M3 4h18M3 20h18M7 9h10M7 12h10M7 15h6',
      chrome: 'M3 4h18v16H3zM3 9h18M3 15h18',
      settings: 'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m4 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      terms: 'M5 3h15v15H6a2 2 0 0 0 0 4h14M4 20V5a2 2 0 0 1 2-2m3 11 3-8 3 8m-5-2h4',
      find: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
      note: 'M5 4h11l3 3v13H5zM8 10h7m-7 4h5',
      ask: 'M4 5h16v12H9l-5 4V5zm5 5.9h.1m3 0h.1m3 0h.1',
      close: 'M6 6l12 12M18 6 6 18', save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
      more: 'M5 12h.3m6.7 0h.3m6.7 0h.3',
      open: 'M3 7V4h7l2 3h9v13H3zM3 11h18',
    }
    const glyph = key => h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[key] }))
    const icon = (name, title, onClick, extra = {}) => btn(glyph(name), onClick,
      { className: 'pa-icon', title, 'aria-label': title, ...extra })
    const actions = (...children) => h('div', { className: 'pa-actions' }, ...children)

    function ReaderTools({ close, groups, zoom }) {
      const ref = useRef()
      useLayoutEffect(() => { ref.current.showModal() }, [])
      return h('dialog', { ref, className: 'pa-keys pa-tools', 'aria-label': '阅读工具', onClose: close,
        onClick: e => { if (e.target === ref.current) ref.current.close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, '阅读工具'), icon('close', '关闭阅读工具', () => ref.current.close())),
        h('section', null,
          ...groups.map(([title, ...items]) => h(Fragment, { key: title },
            muted(title),
            h('div', { className: 'pa-tool-grid', role: 'group', 'aria-label': title },
              ...items.filter(Boolean).map(([key, label, run]) =>
                btn(h(Fragment, null, glyph(key), label), () => {
                  ref.current.close()
                  run()
                }, { key: label }))))),
          zoom && h('div', { className: 'pa-bar' }, muted('原版缩放'), zoom)))
    }

    function ReaderKeys({ commands, enabled, change, close }) {
      const ref = useRef()
      useLayoutEffect(() => { ref.current.showModal() }, [])
      const row = (name, ...keys) => h(Fragment, { key: name }, h('dt', null, name),
        h('dd', null, ...keys.map(key => h('kbd', { key }, key))))
      return h('dialog', { ref, className: 'pa-keys', 'aria-label': '阅读快捷键', onClose: close,
        onClick: e => { if (e.target === ref.current) ref.current.close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, glyph('keyboard'), '阅读快捷键'),
          icon('close', '关闭快捷键说明', () => ref.current.close())),
        h('section', null,
          tick('启用单键快捷键', enabled, change),
          muted('在原文区内聚焦，或进入专注阅读后使用。输入文字时暂停。'),
          h('dl', { 'aria-disabled': !enabled },
            ...Object.entries(commands).map(([key, [name]]) => row(name, key.toUpperCase()))),
          h('dl', null, row('原文翻页', '←', '→'), row('阅读历史', 'Alt', '← / →'), row('逐层关闭', 'Esc'))))
    }

    const choices = (name, labels, active, pick) => h('div', { className: 'pa-cluster', role: 'group', 'aria-label': name },
      ...Object.entries(labels).map(([key, label]) => btn(label, () => pick(key), { key, 'aria-pressed': key === active })))
    const condensed = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    function preference(key, fallback) {
      try { return JSON.parse(localStorage.getItem('paper-atlas:' + key)) ?? fallback } catch { return fallback }
    }
    function remember(key, value) {
      try { localStorage.setItem('paper-atlas:' + key, JSON.stringify(value)) } catch {}
    }
    const typeOptions = {
      face: { serif: '衬线', sans: '无衬线' },
      leading: { tight: '紧凑', normal: '标准', loose: '舒展' },
      gap: { small: '小', normal: '中', large: '大' },
      measure: { narrow: '窄', normal: '适中', full: '满栏' },
    }
    const defaultType = { face: 'serif', leading: 'normal', gap: 'normal', measure: 'normal' }
    function readType() {
      const saved = preference('typography', {}) || {}
      const result = { ...defaultType }
      for (const key of Object.keys(typeOptions)) {
        if (typeof saved[key] === 'string' && Object.hasOwn(typeOptions[key], saved[key])) result[key] = saved[key]
      }
      return result
    }
    function TypePanel({ format, size, change, warm, setWarm, download, editLayout, close }) {
      const field = (label, control) => h('div', { className: 'pa-type-field' }, label, control)
      const option = (label, key) => field(label, choices(label, typeOptions[key], format[key],
        value => change({ ...format, [key]: value }, size)))
      return h('section', { className: 'pa-type', 'aria-label': '阅读设置' },
        h('div', { className: 'pa-bar' }, h('strong', null, '正文排版'),
          actions(editLayout && btn('版面纠错', editLayout, { className: 'pa-quiet' }),
            download && btn('下载原 PDF', download, { className: 'pa-quiet' }),
            btn('重置排版', () => change(defaultType, 18), { className: 'pa-quiet', title: '恢复默认字号与排版，保留背景' }),
            icon('close', '关闭阅读设置', close))),
        h('div', { className: 'pa-type-grid' },
          field('字号', actions(icon('minus', '缩小字号', () => change(format, size - 1), { disabled: size <= 14 }),
            h('span', { className: 'pa-level' }, size + 'px'),
            icon('plus', '放大字号', () => change(format, size + 1), { disabled: size >= 28 }))),
          option('字体', 'face'), option('行距', 'leading'), option('段距', 'gap'), option('行宽', 'measure'),
          field('背景', choices('背景', { normal: '默认', warm: '暖纸' }, warm ? 'warm' : 'normal', v => setWarm(v === 'warm')))))
    }
    function saveFile(blob, filename) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = filename.replace(/[\\/:*?"<>|]/g, '-')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }
    function highlighted(text, query, offset = 0) {
      if (Array.isArray(query)) return bookSearch.marked(text, query, offset)
      const literal = query.trim().slice(0, 320)
      if (!literal) return text
      const pattern = literal.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
      const m = new RegExp(pattern, 'iu').exec(text)
      return !m ? text : h(Fragment, null, text.slice(0, m.index), h('mark', null, m[0]), text.slice(m.index + m[0].length))
    }
    // Keep the page dimensions even when a raster is evicted. Image requests
    // are shared by the full page and any figures on that page.
    function usePageImage(ref, number, fetchPage) {
      const [asset, set] = useState(null)
      const [retry, tryAgain] = useState(0)
      useEffect(() => {
        let timer, pending = false
        // Fast resizes can enqueue both exit and re-entry before a delivery.
        const observer = new IntersectionObserver(entries => {
          if (!entries.at(-1).isIntersecting) {
            pending = false
            clearTimeout(timer)
            set(null)
          } else if (!pending) {
            pending = true
            timer = setTimeout(() => {
              fetchPage(number, () => pending).then(value => {
                if (pending && value) set(value)
                else if (pending) tryAgain(n => n + 1)
              }).catch(error => { if (pending) set({ error: error.message }) })
            }, 45)
          }
        }, { rootMargin: '420px 0px', scrollMargin: '420px 0px' })
        observer.observe(ref.current)
        return () => { pending = false; clearTimeout(timer); observer.disconnect() }
      }, [number, fetchPage, retry])
      return [asset, () => { set(null); tryAgain(retry + 1) }]
    }

    function PaperPage({ page, fetchPage, selected, pick, zoom, read, references, referenceProps, entries, target, range, pickWords }) {
      const ref = useRef()
      const [asset, retry] = usePageImage(ref, page.number, fetchPage)
      return h('div', { ref, className: 'pa-leaf', 'data-page': page.number, 'aria-label': '原版第 ' + page.number + ' 页',
        style: { width: zoom + '%', '--zoom': zoom / 100, aspectRatio: asset?.width ? asset.width / asset.height : page.aspect } },
        asset?.image ? h(Fragment, null,
          h('img', { src: asset.image, alt: 'PDF 第 ' + page.number + ' 页', draggable: false }),
          h(annotations.Ink, { entries, target }),
          pickWords ? h(annotations.Words, { page: page.number, words: asset.words, selection: range, pick: pickWords }) :
          h(Fragment, null, ...page.rows.flatMap((row, i) => (row.boxes || []).map((b, j) => btn('', () => pick(i), {
            key: i + '-' + j, className: 'pa-overlay' + (selected === i ? ' is-current' : ''),
            'data-row': i, 'aria-hidden': j ? true : undefined, 'aria-label': j ? undefined : '对照这段原文 · ' + (row.text || '图表').slice(0, 48),
            tabIndex: j ? -1 : 0,
            style: { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' },
          }))),
          ...(asset.anchors || []).flatMap(({ i, start, end, boxes }) => {
            const row = page.rows[i]
            const link = references?.links[page.number + '-' + i]?.[row.source]?.find(l => l.start === start && l.end === end)
            return !link ? [] : boxes.map((b, j) => h('button', {
              key: 'ref-' + i + '-' + start + '-' + j, type: 'button', className: 'pa-hit',
              ...referenceProps(link, row.text.slice(start, end)), tabIndex: j ? -1 : 0, 'aria-hidden': !!j,
              style: { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' },
            }))
          })))
          : h('div', { className: 'pa-info' }, asset?.error ? h(Fragment, null, asset.error, ' ', tag('重试', retry), ' ', tag('阅读文字', read))
            : '第 ' + page.number + ' 页'))
    }

    // Only the host's freshly typeset MathML goes into the math container.
    // Prose, code and unsupported expressions always remain React text nodes.
    function typeset(text, math, query, links, referenceProps, marks, target) {
      const parts = math && Object.hasOwn(math, text) ? math[text] : null
      const display = (value, offset) => marks?.length
        ? annotations.paint(value, offset, marks, target, (s, start) => highlighted(s, query, start)) : highlighted(value, query, offset)
      if (!parts && !links?.length) return display(text, 0)
      let offset = 0
      const nodes = []
      const plain = (str, start) => {
        let last = 0
        for (const link of links || []) {
          const a = link.start - start, b = link.end - start
          if (a < last || b > str.length) continue
          if (a > last) nodes.push(display(str.slice(last, a), start + last))
          const label = str.slice(a, b)
          nodes.push(btn(display(label, start + a), undefined,
            { key: link.start, className: 'pa-ref', ...referenceProps(link, label) }))
          last = b
        }
        if (last < str.length) nodes.push(display(str.slice(last), start + last))
      }
      for (const part of parts || [{ text }]) {
        if (part.html) nodes.push(h('span', { key: offset, className: 'pa-math', title: part.text, dangerouslySetInnerHTML: { __html: part.html } }))
        else plain(part.text, offset)
        offset += part.text.length
      }
      return h(Fragment, null, ...nodes)
    }
    const blockLabels = { figure: '图表', equation: '公式', algorithm: '伪代码', formal: '形式化语言', code: '代码' }

    function cropImage({ image, crop, label }) {
      const { x, y, w, h: height } = crop
      return h('img', { src: image, alt: label, draggable: false,
        style: { left: -100 * x / w + '%', top: -100 * y / height + '%', width: 100 / w + '%', height: 100 / height + '%' } })
    }

    function paragraphCrop(row) {
      if (row?.crop) return row.crop
      if (!row?.boxes?.length) return
      let left = 1, right = 0, top = 1, bottom = 0
      for (const b of row.boxes) {
        left = Math.min(left, b.x)
        right = Math.max(right, b.x + b.w)
        top = Math.min(top, b.y)
        bottom = Math.max(bottom, b.y + b.h)
      }
      if (left >= right || top >= bottom) return
      const x = Math.max(0, left - .01), y = Math.max(0, top - .005)
      return { x, y, w: Math.min(1, right + .01) - x, h: Math.min(1, bottom + .005) - y }
    }

    function Detail({ detail, close }) {
      const ref = useRef()
      const [scale, change] = useState(100)
      const [image, setImage] = useState(detail.image)
      const [error, warn] = useState(false)
      const [attempt, retry] = useState(0)
      useEffect(() => {
        if (!detail.load) return
        let active = true
        warn(false)
        detail.load(() => active).then(asset => {
          if (active && asset?.image) setImage(asset.image)
          else if (active) warn(true)
        }, () => { if (active) warn(true) })
        return () => { active = false }
      }, [detail, attempt])
      useLayoutEffect(() => { ref.current.showModal() }, [])
      return h('dialog', { ref, className: 'pa-detail' + (detail.load ? ' is-passage' : ''), 'aria-label': detail.label, onClose: close,
        onClick: e => { if (e.target === ref.current) ref.current.close() } },
        h('div', { className: 'pa-bar' }, h('strong', null, detail.label),
          actions(icon('minus', '缩小', () => change(Math.max(50, scale - 25)), { disabled: scale <= 50 }),
            btn(scale + '%', () => change(100), { className: 'pa-quiet', title: '适应窗口' }),
            icon('plus', '放大', () => change(Math.min(400, scale + 25)), { disabled: scale >= 400 }),
            icon('close', '关闭大图', () => ref.current.close()))),
        !image ? h('div', { className: 'pa-info', role: 'status' }, error
          ? line('原版载入失败', tag('重试', () => retry(attempt + 1))) : '正在载入原版…') :
          h('div', { className: 'pa-scroll' }, h('div', { className: 'pa-crop',
            style: { width: scale + '%', maxWidth: 75 * detail.ratio * scale / 100 + 'vh', aspectRatio: detail.ratio } },
            cropImage({ ...detail, image }))))
    }

    function Illustration({ page, row, fetchPage, expand }) {
      const ref = useRef()
      const [asset, retry] = usePageImage(ref, page.number, fetchPage)
      const { crop, kind } = row
      const label = '第 ' + page.number + ' 页' + blockLabels[kind]
      const ratio = page.aspect * crop.w / crop.h
      const detail = { label, crop, ratio, image: asset?.image }
      const title = asset?.error ? '图片加载失败，点击重试' : '放大' + label
      // Size small equations to the surrounding type. Tables and algorithms
      // tend to use finer print, so let them take more of the column.
      const width = useMemo(() => {
        const sizes = page.rows.flatMap(r => r.kind === 'body' ? (r.boxes || []).map(b => b.h) : [])
          .filter(v => v > .004 && v < .035).sort((a, b) => a - b)
        const em = sizes[Math.floor(sizes.length / 2)] || .013
        const large = ['figure', 'algorithm', 'code'].includes(kind)
        return Math.max(10, crop.w * page.aspect / em * (large ? 1.15 : 1))
      }, [page, kind, crop])
      return h('figure', { ref, className: 'pa-figure', style: { width: 'min(100%, ' + width + 'em)' } },
        btn(asset?.image ? cropImage(detail) : asset?.error ? title : '正在加载原图…',
          asset?.error ? retry : () => expand(detail),
          { className: 'pa-crop', disabled: !asset, style: { aspectRatio: ratio }, title, 'aria-label': title }))
    }

    function StructureStatus({ info }) {
      const { formats, counts, origin, notes, id } = info
      const title = formats.length ? origin + ' · ' + formats.join(' + ') : 'PDF 版面解析'
      const summary = Object.entries({ heading: '章节', equation: '公式', table: '表格', algorithm: '算法' })
        .filter(([key]) => counts[key]).map(([key, name]) => name + ' ' + counts[key]).join(' · ')
      return h('div', { className: 'pa-box' },
        line(h('strong', null, '解析来源'), h('span', { className: 'pa-badge' }, title)),
        id && muted('arXiv ' + id),
        summary && h('div', null, summary),
        notes.length > 0 && muted(notes.join('。') + '。'),
        summary && muted('只在对应位置补充源文件内容，未匹配处保留 PDF。请对照原图核对数值与符号。'))
    }

    function Structured({ row, children, view, math, query, captionQuery }) {
      const { kind, text, cells, num, format, stacked } = row.structured
      const [copied, setCopied] = useState('')
      const copy = async () => {
        try { await navigator.clipboard.writeText(text); setCopied('已复制') }
        catch { setCopied('请选中文本复制') }
      }
      const label = kind === 'table' ? '表格' : blockLabels[kind]
      const equation = kind === 'equation'
      // The searchable table source is TSV. Tabs and newlines each occupy one offset.
      let offset = 0
      function tableCell(cell, key) {
        const result = h('td', { key }, highlighted(cell, query, offset))
        offset += cell.length + 1
        return result
      }
      const raw = h('pre', null, h('code', null, highlighted(text, query)))
      return h('div', { className: 'pa-technical pa-structured' },
        h('div', { className: 'pa-legend' },
          h('strong', null, label, num && ' ' + num, ' · ', format),
          tag('定位原版', view), tag(copied || (cells ? '复制表格' : equation || format === 'LaTeX' ? '复制源码' : '复制文本'), copy)),
        kind === 'algorithm' && h('div', { className: 'pa-procedure' }, highlighted(row.text.split('\n')[0], captionQuery)),
        cells ? h('div', { className: 'pa-data' }, h('table', { 'aria-label': '表格 ' + num },
          h('tbody', null, ...cells.map((line, i) => h('tr', { key: i },
            ...line.map(tableCell)))))) :
          equation && math && Object.hasOwn(math, text) ? h(Fragment, null,
            typeset(text, math, query), h('details', null, h('summary', null, '查看公式源码'), raw)) : raw,
        children && (stacked ? h(Fragment, null, muted('分式按符号和编号匹配，请对照原图核实。'), children)
          : h('details', null, h('summary', null, '对照 PDF 原图'), children)))
    }

    function Technical({ row, children, view, math, query }) {
      const [copied, setCopied] = useState('')
      const typesetMath = row.kind === 'equation' && !row.crop && math && Object.hasOwn(math, row.text)
      const copy = async () => {
        try { await navigator.clipboard.writeText(row.text); setCopied('已复制') }
        catch { setCopied('请选中文本复制') }
      }
      const source = h('pre', null, h('code', null, highlighted(row.text, query)))
      return h('div', { className: 'pa-technical' },
        h('div', { className: 'pa-legend' }, h('strong', null, blockLabels[row.kind]),
          row.crop && tag('定位原版', view), tag(copied || (typesetMath ? '复制源码' : '复制文本'), copy)),
        children, typesetMath && typeset(row.text, math, query),
        children || typesetMath ? h('details', null, h('summary', null, typesetMath ? '查看公式源码' : '查看提取文本（以原图为准）'), source) : source)
    }

    // Search among real layout positions. Large documents do not require a
    // bounding-box read for every paragraph on every mouse wheel event.
    function atHeight(items, y) {
      let l = 0, r = items.length
      while (l < r) {
        const m = (l + r) >>> 1
        if (items[m].getBoundingClientRect().top <= y) l = m + 1
        else r = m
      }
      return items[Math.max(0, l - 1)]
    }

    // Each pane may be reading a different page when synchronized scrolling
    // is off. Keep a point on its own page/paragraph in view during reflow.
    function holdPane(view, pane, guard) {
      const line = () => view.getBoundingClientRect().top + Math.min(110, view.clientHeight * .26)
      const y = line()
      const page = atHeight(view.children, y)
      const target = pane === 'text' ? atHeight(page.children, y) || page : page
      const bounds = target.getBoundingClientRect()
      const fraction = (y - bounds.top) / (bounds.height || 1)
      const left = view.scrollLeft / view.scrollWidth
      const atStart = view.scrollTop === 0
      return () => {
        const r = target.getBoundingClientRect()
        view.scrollTop = atStart ? 0 : view.scrollTop + r.top + fraction * r.height - line()
        if (pane === 'pdf') view.scrollLeft = left * view.scrollWidth
        guard.current[pane] = { top: view.scrollTop, left: view.scrollLeft }
      }
    }

    // Keep resize state here so dragging doesn't rerender the entire paper.
    function ReaderCanvas({ viewport, text, guard, reflow }) {
      const pair = !!(viewport && text)
      const panes = useRef(), handle = useRef(), drag = useRef(), restore = useRef()
      const defaults = { columns: 50, rows: 41 }
      const clamp = n => Math.max(30, Math.min(70, Math.round(n)))
      const [sizes, resize] = useState(() => {
        const saved = preference('split', {}) || {}
        const get = key => Number.isFinite(saved[key]) ? clamp(saved[key]) : defaults[key]
        return { columns: get('columns'), rows: get('rows') }
      })
      const [columns, orient] = useState(false)
      const onResize = useRef()
      useLayoutEffect(() => { onResize.current = reflow })
      const axis = columns ? 'columns' : 'rows'
      const value = sizes[axis]
      useLayoutEffect(() => {
        const grid = panes.current
        let width = grid.clientWidth
        const measure = () => {
          if (!grid.clientWidth) return
          const node = handle.current
          if (node?.clientWidth) orient(node.clientHeight > node.clientWidth)
          if (width && grid.clientWidth !== width) onResize.current()
          width = grid.clientWidth
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(grid)
        return () => observer.disconnect()
      }, [pair])
      useLayoutEffect(() => {
        restore.current?.forEach(apply => apply())
        restore.current = null
      }, [sizes])
      function anchors() {
        const node = handle.current
        return [holdPane(node.previousElementSibling, 'pdf', guard), holdPane(node.nextElementSibling, 'text', guard)]
      }
      function change(n) {
        const next = clamp(n)
        if (next === value) return
        restore.current = drag.current?.anchors || anchors()
        const result = { ...sizes, [axis]: next }
        resize(result)
        if (!drag.current) remember('split', result)
      }
      function start(e) {
        if (e.button !== 0 || !e.isPrimary) return
        const node = e.currentTarget
        const space = columns ? node.parentElement.clientWidth - node.clientWidth : node.parentElement.clientHeight - node.clientHeight
        if (space <= 0) return
        node.setPointerCapture(e.pointerId)
        node.focus({ preventScroll: true })
        drag.current = { id: e.pointerId, axis, value, space, start: columns ? e.clientX : e.clientY, anchors: anchors() }
      }
      function slide(e) {
        const d = drag.current
        if (!d || d.id !== e.pointerId || axis !== d.axis) return
        change(d.value + 100 * ((columns ? e.clientX : e.clientY) - d.start) / d.space)
      }
      function finish(e) {
        if (drag.current?.id !== e.pointerId) return
        drag.current = null
        remember('split', sizes)
      }
      function keydown(e) {
        if (e.altKey || e.metaKey || e.ctrlKey) return
        const step = e.shiftKey ? 10 : 2
        const delta = columns ? { ArrowLeft: -step, ArrowRight: step } : { ArrowUp: -step, ArrowDown: step }
        if (e.key.startsWith('Arrow')) e.stopPropagation()
        const next = { Home: 30, End: 70, Enter: defaults[axis] }[e.key] ?? value + delta[e.key]
        if (!Number.isFinite(next)) return
        e.preventDefault()
        e.stopPropagation()
        change(next)
      }
      const label = '原版 ' + value + '% · 正文 ' + (100 - value) + '%'
      return h('div', { className: 'pa-canvas' },
        h('div', { ref: panes, className: 'pa-panes' + (pair ? ' is-pair' : ''),
          style: { '--columns': sizes.columns / 100, '--rows': sizes.rows / 100 } },
          viewport, pair && h('div', {
            className: 'pa-divider', ref: handle, role: 'separator', tabIndex: 0,
            'aria-label': '调整原版和正文比例', 'aria-orientation': columns ? 'vertical' : 'horizontal',
            'aria-valuemin': 30, 'aria-valuemax': 70, 'aria-valuenow': value, 'aria-valuetext': label,
            title: '拖动或按方向键调整比例，双击或按回车复位',
            onPointerDown: start, onPointerMove: slide, onLostPointerCapture: finish,
            onDoubleClick: () => change(defaults[axis]), onKeyDown: keydown,
          }, h('span', { 'aria-hidden': true }, label)), text))
    }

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
            btn(h(Fragment, null, glyph(expanded ? 'exit' : 'focus'), h('span', { className: 'pa-extra' }, expanded ? '退出' : '专注')), wide,
              { className: 'pa-quiet', 'aria-label': expanded ? '退出专注阅读' : '专注阅读', title: expanded ? '退出专注阅读' : '专注阅读' }))),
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
