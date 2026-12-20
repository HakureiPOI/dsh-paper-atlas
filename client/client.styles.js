window.__ModuleLoader__.load({
  id: 'dsh-paper-atlas', chunk: 'client.styles.js',
  factory() {
    return `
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
    /* Desktop already insets the docked sidebar. The popover and modal
       dialogs use viewport coordinates and must clear the native drag row. */
    .paper-atlas{--pa-chrome-top:var(--dsh-frame-chrome-top,var(--dsh-windows-titlebar-height,0px))}
    .paper-atlas.pa-wide{position:fixed;inset:var(--pa-chrome-top) 0 0;z-index:10000;margin:0;border:0;width:100vw;height:calc(100dvh - var(--pa-chrome-top));max-width:none;max-height:none}
    .paper-atlas :is(.pa-head,.pa-locator,dialog),.paper-atlas.pa-wide{-webkit-app-region:no-drag}
    html[data-windows-titlebar]:not([data-fullscreen]) .paper-atlas dialog:modal{top:var(--pa-chrome-top);max-height:min(92dvh,calc(100dvh - var(--pa-chrome-top) - 16px))}
    html[data-windows-titlebar] .paper-atlas dialog.pa-detail:modal{display:flex;flex-direction:column}
    .paper-atlas [hidden]{display:none!important}
    .paper-atlas .pa-head,.paper-atlas .pa-switch,.paper-atlas .pa-controls,.paper-atlas .pa-pager,.paper-atlas .pa-options,.paper-atlas .pa-find,.paper-atlas .pa-actions,.paper-atlas .pa-cluster{display:flex;align-items:center;gap:6px;min-width:0;flex-shrink:0}
    .paper-atlas .pa-head,.paper-atlas .pa-switch,.paper-atlas .pa-controls,.paper-atlas .pa-pager,.paper-atlas .pa-options,.paper-atlas .pa-find{padding:6px 15px;justify-content:space-between}
    .paper-atlas .pa-head{padding-top:10px;padding-bottom:3px;gap:9px}
    @media(any-pointer:coarse){
      .paper-atlas :is(.pa-head,.pa-locator) button{min-height:36px}
    }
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
      .paper-atlas .pa-locator{gap:4px}
      .paper-atlas .pa-head .pa-actions,.paper-atlas .pa-record{flex-shrink:1}
      .paper-atlas .pa-record{min-width:0;white-space:normal}
      .paper-atlas .pa-record .pa-dot{flex-shrink:0}
      .paper-atlas .pa-head :is(.pa-immerse[aria-pressed=true],.pa-exit) svg{display:none}
      .paper-atlas .pa-head .pa-immerse[aria-pressed=true] .pa-extra{display:inline}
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
  },
})
