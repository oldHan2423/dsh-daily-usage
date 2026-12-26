// dsh-daily-usage browser half: yearly activity heatmap centred at the top,
// with the remaining usage breakdown below; the sidebar foot carries a compact
// today preview that expands into a today card and opens this panel.
window.__ModuleLoader__.load({
  id: 'dsh-daily-usage',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')
    var h = React.createElement
    var name = 'dsh-daily-usage'
    var inject = ['slots']
    var API = '/dsh-daily-usage/api'
    var ID = 'daily-usage'
    var STYLE_ID = 'ddu-style'

    var CSS = [
      // Theme tokens: light defaults follow DSH's semantic aliases; the dark block applies under body[data-ds-dark-theme]. Data colours (heat scale, bars, ring) stay fixed.
      ".ddu-root,.ddu-foot-wrap{--ddu-blue:#5b9dff;--ddu-violet:#b18cff;--ddu-mint:#3ddbb5;",
      "--ddu-t1:var(--dsw-alias-label-primary,#1b2437);--ddu-t2:var(--dsw-alias-label-secondary,#55617a);--ddu-t3:var(--dsw-alias-label-tertiary,#8791a6);",
      "--ddu-line:var(--dsw-alias-border-l2,rgba(15,23,42,.12));--ddu-line2:var(--dsw-alias-border-l1,rgba(15,23,42,.06));",
      "--ddu-soft:var(--dsw-alias-bg-skeleton,rgba(15,23,42,.05));--ddu-hover:var(--dsw-alias-interactive-bg-hover,rgba(15,23,42,.045));",
      "--ddu-inset:0 1px 0 rgba(255,255,255,.65) inset;--ddu-card-bg:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.55));",
      "--ddu-fc-bg:linear-gradient(155deg,#f6f9ff,#e9eff9 70%);",
      "--ddu-fc-grad:radial-gradient(280px 130px at 100% 0%,rgba(91,157,255,.22),transparent 70%),radial-gradient(220px 140px at 0% 110%,rgba(177,140,255,.14),transparent 70%),linear-gradient(155deg,#f8fbff,#eaf0fa 70%);",
      "--ddu-hero-bg:radial-gradient(560px 260px at 0% 0%,rgba(91,157,255,.16),transparent 68%),radial-gradient(480px 240px at 100% 100%,rgba(177,140,255,.12),transparent 70%),linear-gradient(155deg,#f8fbff 0%,#eff4fc 58%,#e9eff9 100%);",
      "--ddu-hero-border:rgba(15,23,42,.10);--ddu-hero-shadow:inset 0 1px 0 rgba(255,255,255,.75),0 18px 36px -28px rgba(15,23,42,.4);",
      "--ddu-hero-text:#101c3b;--ddu-hero-muted:#4d5b78;--ddu-hero-grad-text:linear-gradient(95deg,#101c3b 10%,#1e3f8f 60%,#2f5fd0 100%);",
      "--ddu-hero-chip:rgba(15,23,42,.05);--ddu-hero-track:rgba(15,23,42,.09);--ddu-contrast:rgba(15,23,42,.7);--ddu-ring-hole:#f2f6fd;",
      "--ddu-accent:#1d4ed8;--ddu-accent-border:rgba(37,99,235,.35);--ddu-danger:#b42318;",
      "--ddu-hm1:linear-gradient(135deg,#dbeafe,#bfdbfe);--ddu-hm2:linear-gradient(135deg,#93c5fd,#60a5fa);--ddu-hm3:linear-gradient(135deg,#3b82f6,#2563eb);--ddu-hm4:linear-gradient(135deg,#8b5cf6,#7c3aed);--ddu-hm-hover:brightness(.97);}",
      "body[data-ds-dark-theme] .ddu-root,body[data-ds-dark-theme] .ddu-foot-wrap{",
      "--ddu-t1:var(--dsw-alias-label-primary,#e9ecf3);--ddu-t2:var(--dsw-alias-label-secondary,#9aa4b8);--ddu-t3:var(--dsw-alias-label-tertiary,#6d778c);",
      "--ddu-line:var(--dsw-alias-border-l2,rgba(255,255,255,.12));--ddu-line2:var(--dsw-alias-border-l1,rgba(255,255,255,.06));",
      "--ddu-soft:var(--dsw-alias-bg-skeleton,rgba(255,255,255,.08));--ddu-hover:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06));",
      "--ddu-inset:0 1px 0 rgba(255,255,255,.04) inset;--ddu-card-bg:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,.012));",
      "--ddu-fc-bg:linear-gradient(155deg,#1a2030,#11151f 70%);",
      "--ddu-fc-grad:radial-gradient(280px 130px at 100% 0%,rgba(91,157,255,.30),transparent 70%),radial-gradient(220px 140px at 0% 110%,rgba(177,140,255,.20),transparent 70%),linear-gradient(155deg,#1a2030,#10141d 70%);",
      "--ddu-hero-bg:radial-gradient(560px 260px at 0% 0%,rgba(91,157,255,.22),transparent 68%),radial-gradient(480px 240px at 100% 100%,rgba(177,140,255,.16),transparent 70%),linear-gradient(155deg,#1a2030 0%,#11151f 58%,#0d1017 100%);",
      "--ddu-hero-border:rgba(255,255,255,.075);--ddu-hero-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 22px 40px -30px rgba(0,0,0,.9);",
      "--ddu-hero-text:#f1f5ff;--ddu-hero-muted:#8ea2c9;--ddu-hero-grad-text:linear-gradient(95deg,#ffffff 10%,#cfe0ff 60%,#a9c4ff 100%);",
      "--ddu-hero-chip:rgba(255,255,255,.055);--ddu-hero-track:rgba(255,255,255,.08);--ddu-contrast:rgba(255,255,255,.9);--ddu-ring-hole:#12161f;",
      "--ddu-accent:#bfe0ff;--ddu-accent-border:rgba(125,211,252,.4);--ddu-danger:#fca5a5;",
      "--ddu-hm1:linear-gradient(135deg,#17335e,#1f4079);--ddu-hm2:linear-gradient(135deg,#1c56a8,#2c79dd);--ddu-hm3:linear-gradient(135deg,#1e9be0,#38bdf8);--ddu-hm4:linear-gradient(135deg,#7dd3fc,#a78bfa);--ddu-hm-hover:brightness(1.3);}",
      // Foot preview: collapsed row and expanded today card.
      ".ddu-foot-seat{display:block;box-sizing:border-box;padding:2px 7px 4px;}",
      ".ddu-foot-wrap{position:relative;font-family:var(--ds-font-family-sans,ui-sans-serif,system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif);}",
      ".ddu-footcard{display:flex;align-items:center;gap:6px;width:100%;min-height:32px;text-align:left;border:1px solid var(--ddu-hero-border);border-radius:9px;padding:0 9px;cursor:pointer;color:var(--ddu-hero-text);font-family:inherit;font-size:12px;background:var(--ddu-fc-bg);box-shadow:var(--ddu-inset);transition:border-color .15s ease,filter .15s ease;}",
      ".ddu-footcard:hover{border-color:var(--ddu-accent-border);filter:brightness(1.08);}",
      ".ddu-footcard:active{filter:brightness(.96);}",
      ".ddu-fc-label{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--ddu-hero-muted);letter-spacing:.02em;pointer-events:none;white-space:nowrap;}",
      ".ddu-fc-val{display:inline-flex;align-items:baseline;gap:3px;margin-left:2px;font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap;}",
      ".ddu-fc-val b{font-size:13px;font-weight:600;letter-spacing:-.005em;color:var(--ddu-hero-text);line-height:1;}",
      ".ddu-fc-val i{font-style:normal;font-size:10.5px;color:var(--ddu-hero-muted);}",
      ".ddu-fc-chev{margin-left:auto;flex:none;display:inline-flex;align-items:center;color:var(--ddu-hero-muted);pointer-events:none;transition:transform .15s ease,color .15s ease;}",
      ".ddu-footcard:hover .ddu-fc-chev{color:var(--ddu-accent);transform:translateX(2px);}",
      ".ddu-foot-wrap[data-expanded='1'] .ddu-footcard{display:none;}",
      ".ddu-fc-panel{display:none;position:relative;width:100%;box-sizing:border-box;border-radius:14px;padding:11px 12px 10px;cursor:pointer;color:var(--ddu-hero-text);border:1px solid var(--ddu-hero-border);background:var(--ddu-fc-grad);box-shadow:var(--ddu-hero-shadow);transition:border-color .15s ease,filter .15s ease;}",
      ".ddu-fc-panel:hover{border-color:var(--ddu-accent-border);filter:brightness(1.04);}",
      ".ddu-foot-wrap[data-expanded='1'] .ddu-fc-panel{display:block;}",
      ".ddu-fcp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}",
      ".ddu-fcp-title{font-size:10.5px;font-weight:600;letter-spacing:.06em;color:var(--ddu-hero-muted);}",
      ".ddu-fc-collapse{width:20px;height:20px;border-radius:6px;border:1px solid var(--ddu-line);background:var(--ddu-hero-chip);color:var(--ddu-hero-muted);font:inherit;font-size:13px;line-height:1;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center;flex:none;}",
      ".ddu-fc-collapse:hover{color:var(--ddu-hero-text);border-color:var(--ddu-accent-border);}",
      ".ddu-fcp-main{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;}",
      ".ddu-fcp-left{min-width:0;}",
      ".ddu-fcp-big{font-size:27px;font-weight:600;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums;background:var(--ddu-hero-grad-text);-webkit-background-clip:text;background-clip:text;color:transparent;white-space:nowrap;}",
      ".ddu-fcp-big small{font-size:12px;font-weight:500;margin-left:2px;letter-spacing:0;}",
      ".ddu-fcp-sub{font-size:10px;color:var(--ddu-hero-muted);margin-top:3px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".ddu-fcp-ring{position:relative;width:46px;height:46px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:600;color:var(--ddu-hero-text);font-variant-numeric:tabular-nums;}",
      ".ddu-fcp-ring::after{content:'';position:absolute;inset:5px;border-radius:50%;background:var(--ddu-ring-hole);}",
      ".ddu-fcp-ring span{position:relative;z-index:1;}",
      ".ddu-fcp-ringwrap{display:flex;flex-direction:column;align-items:center;gap:4px;flex:none;cursor:help;}",
      ".ddu-fcp-ringlabel{font-size:9.5px;line-height:1;color:var(--ddu-hero-muted);white-space:nowrap;letter-spacing:.02em;}",
      ".ddu-fcp-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;}",
      ".ddu-fcp-chip{display:inline-flex;align-items:center;gap:4px;font-size:10px;color:var(--ddu-hero-text);background:var(--ddu-hero-chip);border:1px solid var(--ddu-hero-border);padding:2px 6px;border-radius:999px;font-variant-numeric:tabular-nums;white-space:nowrap;}",
      ".ddu-fcp-chip i{width:6px;height:6px;border-radius:50%;display:inline-block;flex:none;}",
      ".ddu-fcp-bars{display:flex;flex-direction:column;gap:4px;margin-top:9px;}",
      ".ddu-fcp-bar{display:flex;align-items:center;gap:6px;font-size:10px;color:var(--ddu-hero-muted);}",
      ".ddu-fcp-bar .lab{flex:none;width:32px;color:var(--ddu-hero-muted);}",
      ".ddu-fcp-bar .track{flex:1;height:4px;border-radius:99px;background:var(--ddu-hero-track);overflow:hidden;}",
      ".ddu-fcp-bar .track i{display:block;height:100%;border-radius:99px;}",
      ".ddu-fcp-bar b{flex:none;width:42px;text-align:right;color:var(--ddu-hero-text);font-weight:500;font-variant-numeric:tabular-nums;}",
      ".ddu-fcp-open{display:flex;align-items:center;justify-content:space-between;margin-top:8px;font-size:10px;color:var(--ddu-hero-muted);}",
      // Main panel.
      ".ddu-root{min-height:100%;box-sizing:border-box;padding:20px 28px 26px;color:var(--ddu-t1);font-size:13px;font-family:var(--ds-font-family-sans,ui-sans-serif,system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif);-webkit-font-smoothing:antialiased;overflow-y:auto;}",
      ".ddu-root *{box-sizing:border-box;}",
      ".ddu-wrap{max-width:1180px;width:100%;margin:0 auto;}",
      ".ddu-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:14px;flex-wrap:wrap;}",
      ".ddu-titlewrap{display:flex;align-items:center;gap:12px;}",
      ".ddu-logo{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#3b82f6,#8b5cf6);box-shadow:0 8px 24px -8px rgba(99,102,241,.7),inset 0 1px 0 rgba(255,255,255,.25);color:#fff;}",
      ".ddu-h2{margin:0;font-size:19px;font-weight:600;letter-spacing:-.01em;}",
      ".ddu-sub{margin:3px 0 0;font-size:12px;color:var(--ddu-t2);}",
      ".ddu-status{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--ddu-t2);padding:6px 12px;border-radius:999px;border:1px solid var(--ddu-line);background:var(--ddu-soft);white-space:nowrap;}",
      ".ddu-dot{width:6px;height:6px;border-radius:50%;background:var(--ddu-mint);box-shadow:0 0 0 3px rgba(61,219,181,.16);flex:none;}",
      ".ddu-board{position:relative;overflow:hidden;border-radius:18px;padding:16px 22px 14px;display:flex;flex-direction:column;gap:10px;width:fit-content;max-width:100%;margin:14px auto 0;background:var(--ddu-hero-bg);border:1px solid var(--ddu-hero-border);box-shadow:var(--ddu-hero-shadow);}",
      ".ddu-board-head{display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;}",
      ".ddu-board-title{font-size:14px;font-weight:600;letter-spacing:-.005em;color:var(--ddu-hero-text);}",
      ".ddu-board-meta{font-size:11.5px;color:var(--ddu-hero-muted);font-variant-numeric:tabular-nums;}",
      ".ddu-hm{display:flex;flex-direction:column;gap:5px;}",
      ".ddu-hm-row{display:flex;align-items:center;gap:10px;}",
      ".ddu-hm-day{flex:none;width:16px;text-align:right;font-size:10.5px;line-height:1;color:var(--ddu-hero-muted);}",
      ".ddu-hm-cells{display:flex;gap:5px;}",
      ".ddu-hm-cell{flex:none;width:16px;height:16px;border-radius:5px;background:var(--ddu-soft);transition:transform .12s ease,filter .12s ease,box-shadow .12s ease;position:relative;}",
      ".ddu-hm-cell.off{background:transparent;}",
      ".ddu-hm-cell.lv1{background:var(--ddu-hm1);}",
      ".ddu-hm-cell.lv2{background:var(--ddu-hm2);}",
      ".ddu-hm-cell.lv3{background:var(--ddu-hm3);}",
      ".ddu-hm-cell.lv4{background:var(--ddu-hm4);}",
      ".ddu-hm-cell:not(.off):hover{transform:scale(1.5);z-index:2;filter:var(--ddu-hm-hover);box-shadow:0 0 0 2px var(--ddu-contrast),0 0 14px rgba(125,211,252,.7);}",
      ".ddu-hm-cell.today{outline:2px solid var(--ddu-contrast);outline-offset:1px;}",
      ".ddu-hm-cell.peak{box-shadow:0 0 10px rgba(167,139,250,.5);}",
      ".ddu-hm-month{flex:none;width:16px;height:15px;font-size:10.5px;line-height:15px;color:var(--ddu-hero-muted);white-space:nowrap;overflow:visible;}",
      ".ddu-board-foot{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-top:2px;}",
      ".ddu-hoverline{font-size:12px;color:var(--ddu-hero-muted);font-variant-numeric:tabular-nums;}",
      ".ddu-hoverline b{color:var(--ddu-hero-text);font-weight:600;}",
      ".ddu-legend{display:flex;align-items:center;gap:4px;font-size:10.5px;color:var(--ddu-hero-muted);}",
      ".ddu-legend i{display:block;width:11px;height:11px;border-radius:3px;}",
      ".ddu-legend i.lv0{background:var(--ddu-soft);}",
      ".ddu-legend i.lv1{background:var(--ddu-hm1);}",
      ".ddu-legend i.lv2{background:var(--ddu-hm2);}",
      ".ddu-legend i.lv3{background:var(--ddu-hm3);}",
      ".ddu-legend i.lv4{background:var(--ddu-hm4);}",
      ".ddu-stats{display:flex;align-items:center;margin-top:12px;flex-wrap:wrap;}",
      ".ddu-stat{display:flex;flex-direction:column;gap:3px;padding:0 22px;border-left:1px solid var(--ddu-line);min-width:0;flex:1;}",
      ".ddu-stat:first-child{padding-left:2px;border-left:0;}",
      ".ddu-stat .k{font-size:11.5px;color:var(--ddu-t3);letter-spacing:.02em;}",
      ".ddu-stat .v{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap;}",
      ".ddu-stat .v small{font-size:11.5px;font-weight:400;color:var(--ddu-t3);margin-left:5px;}",
      ".ddu-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px;}",
      ".ddu-kpi{border-radius:16px;padding:14px 18px;border:1px solid var(--ddu-line);background:var(--ddu-card-bg);display:flex;flex-direction:column;justify-content:space-between;gap:8px;min-height:98px;}",
      ".ddu-kpi-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--ddu-t2);}",
      ".ddu-kpi-val{font-size:24px;font-weight:600;letter-spacing:-.01em;font-variant-numeric:tabular-nums;}",
      ".ddu-kpi-val small{font-size:12px;font-weight:500;color:var(--ddu-t3);margin-left:6px;letter-spacing:0;}",
      ".ddu-kpi-sub{font-size:11.5px;color:var(--ddu-t3);font-variant-numeric:tabular-nums;}",
      ".ddu-kpi-bar{height:5px;border-radius:99px;background:var(--ddu-soft);overflow:hidden;display:flex;}",
      ".ddu-kpi-bar i{display:block;height:100%;border-radius:99px;}",
      ".ddu-kpi-spark{display:flex;align-items:flex-end;gap:4px;height:24px;}",
      ".ddu-kpi-spark i{display:block;flex:1;max-width:22px;border-radius:3px 3px 2px 2px;background:linear-gradient(180deg,var(--ddu-blue),rgba(91,157,255,.28));min-height:2px;}",
      ".ddu-card.ddu-trend{margin-top:16px;padding:18px 22px 14px;}",
      ".ddu-card{border-radius:16px;border:1px solid var(--ddu-line);background:var(--ddu-card-bg);padding:16px 18px;box-shadow:var(--ddu-inset);}",
      ".ddu-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap;}",
      ".ddu-card-title{font-size:14px;font-weight:600;letter-spacing:-.005em;}",
      ".ddu-card-meta{font-size:12px;color:var(--ddu-t3);font-variant-numeric:tabular-nums;}",
      ".ddu-seg{display:inline-flex;gap:2px;padding:2px;border-radius:9px;background:var(--ddu-soft);border:1px solid var(--ddu-line);}",
      ".ddu-seg button{border:0;background:transparent;color:var(--ddu-t2);font-size:12px;padding:4px 10px;border-radius:7px;cursor:pointer;font-family:inherit;}",
      ".ddu-seg button.on{background:rgba(91,157,255,.22);color:var(--ddu-accent);}",
      ".ddu-hoverline2{font-size:12px;color:var(--ddu-t2);margin:2px 0 6px;min-height:18px;font-variant-numeric:tabular-nums;}",
      ".ddu-hoverline2 b{color:var(--ddu-t1);font-weight:600;}",
      ".ddu-hist{margin-top:16px;}",
      ".ddu-tablewrap{overflow-x:auto;}",
      ".ddu-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;}",
      ".ddu-table th{text-align:right;font-size:11px;font-weight:600;color:var(--ddu-t3);letter-spacing:.06em;padding:9px 10px;border-bottom:1px solid var(--ddu-line);white-space:nowrap;}",
      ".ddu-table th.l{text-align:left;}",
      ".ddu-table td{text-align:right;padding:10px 10px;border-bottom:1px solid var(--ddu-line2);white-space:nowrap;font-size:12.5px;}",
      ".ddu-table td.l{text-align:left;}",
      ".ddu-table tbody tr{transition:background .12s ease;}",
      ".ddu-table tbody tr:hover{background:var(--ddu-hover);}",
      ".ddu-table tbody tr.today{background:linear-gradient(90deg,rgba(91,157,255,.12),rgba(91,157,255,.02) 55%,transparent);}",
      ".ddu-table tbody tr:last-child td{border-bottom:0;}",
      ".ddu-date{font-weight:600;color:var(--ddu-t1);}",
      ".ddu-week{color:var(--ddu-t3);margin-left:8px;font-size:11.5px;}",
      ".ddu-todaypill{display:inline-block;margin-left:8px;font-size:10.5px;font-weight:600;color:var(--ddu-accent);background:rgba(91,157,255,.18);border:1px solid rgba(91,157,255,.3);border-radius:999px;padding:1px 7px;vertical-align:1px;}",
      ".ddu-dbar{display:flex;height:6px;width:120px;border-radius:99px;overflow:hidden;background:var(--ddu-soft);margin-left:auto;}",
      ".ddu-dbar i{display:block;height:100%;}",
      ".ddu-total{font-weight:600;}",
      ".ddu-muted{color:var(--ddu-t2);}",
      ".ddu-btn{border:1px solid var(--ddu-line);background:var(--ddu-soft);color:var(--ddu-t2);font-size:12px;padding:5px 12px;border-radius:8px;cursor:pointer;font-family:inherit;}",
      ".ddu-btn:hover{border-color:var(--ddu-accent-border);color:var(--ddu-t1);}",
      ".ddu-err{margin-bottom:12px;padding:10px 14px;border-radius:12px;border:1px solid rgba(248,113,113,.35);background:rgba(248,113,113,.08);color:var(--ddu-danger);font-size:12.5px;}",
      ".ddu-scan{padding:10px 14px;border-radius:12px;border:1px solid rgba(91,157,255,.28);background:rgba(91,157,255,.07);margin-bottom:12px;font-size:12.5px;color:var(--ddu-accent);}",
      ".ddu-empty{padding:36px 0;text-align:center;color:var(--ddu-t3);}",
      ".ddu-foot{margin-top:12px;font-size:11.5px;color:var(--ddu-t3);line-height:1.6;}",
      "@media (max-width:1100px){.ddu-kpis{grid-template-columns:1fr}.ddu-stat{padding:0 12px}.ddu-stat .v{font-size:16px}}",
    ].join('\n')

    function pad(n) { return n < 10 ? '0' + n : '' + n }
    function todayKey() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
    function parseYmd(s) { var p = s.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])) }
    function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n) }
    function trimZero(s) { return s.replace(/\.?0+$/, '') }
    function fmt(n) {
      if (typeof n !== 'number' || !isFinite(n) || n <= 0) return '0'
      // 亿级（>= 1e8）起一律用 B 展示并最多保留两位小数、去掉尾随零：602.82M 显示为 0.6B。
      if (n >= 1e8) return trimZero((n / 1e9).toFixed(2)) + 'B'
      if (n >= 1e6) return trimZero((n / 1e6).toFixed(2)) + 'M'
      if (n >= 1e5) return Math.round(n / 1e3) + 'K'
      if (n >= 1e3) return trimZero((n / 1e3).toFixed(1)) + 'K'
      return String(Math.round(n))
    }
    function fmtShort(n) {
      if (typeof n !== 'number' || !isFinite(n) || n <= 0) return '0'
      if (n >= 1e8) return trimZero((n / 1e9).toFixed(2)) + 'B'
      if (n >= 1e6) return Math.round(n / 1e6) + 'M'
      if (n >= 1e3) return Math.round(n / 1e3) + 'K'
      return String(Math.round(n))
    }
    function fmtInt(n) { return typeof n === 'number' ? Math.round(n).toLocaleString('en-US') : '0' }
    function weekDay(key) { var p = key.split('-'); var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] }
    function pct(x) { return Math.round(x * 100) + '%' }
    // The panel polls every 5 s, the host rescans every 60 s: skip the state
    // write (and the full re-render) when nothing in the response changed.
    function sameSummary(a, b) {
      if (!a || !b) return false
      var pa = a.progress || {}, pb = b.progress || {}
      return a.status === b.status && a.updatedAt === b.updatedAt && a.dataUpdatedAt === b.dataUpdatedAt &&
        a.decodeErrors === b.decodeErrors && a.error === b.error && pa.done === pb.done && pa.total === pb.total
    }
    function clock(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) }

    function TrendChart(props) {
      var series = props.series
      var hover = props.hover
      var onHover = props.onHover
      var n = series.length
      var W = 1000, H = 210, L = 62, R = 8, T = 10, B = 24
      var pw = W - L - R, ph = H - T - B
      var max = 1
      for (var i = 0; i < n; i++) if (series[i].total > max) max = series[i].total
      var slot = pw / Math.max(1, n)
      var bw = Math.max(3, Math.min(26, slot * 0.58))
      var kids = []
      for (var gi = 0; gi <= 4; gi++) {
        var gy = T + ph * gi / 4
        kids.push(h('line', { key: 'g' + gi, x1: L, x2: W - R, y1: gy, y2: gy, style: { stroke: gi === 4 ? 'var(--ddu-line)' : 'var(--ddu-line2)' }, strokeWidth: 1, strokeDasharray: gi === 4 ? undefined : '3 5' }))
        kids.push(h('text', { key: 'gl' + gi, x: L - 10, y: gy + 4, textAnchor: 'end', fontSize: 11, style: { fill: 'var(--ddu-t3)' } }, fmtShort(max * (1 - gi / 4))))
      }
      for (var bi = 0; bi < n; bi++) {
        var s = series[bi]
        var x = L + bi * slot + (slot - bw) / 2
        var active = hover === bi
        var baseY = T + ph
        if (s.total > 0) {
          var rootH = s.root / max * ph
          var subH = s.sub / max * ph
          if (rootH > 0) kids.push(h('rect', { key: 'r' + bi, x: x, y: baseY - rootH, width: bw, height: Math.max(rootH, 2), rx: Math.min(4, bw / 2), fill: active ? '#8ab8ff' : 'url(#ddu-g-bar)' }))
          if (subH > 0) kids.push(h('rect', { key: 's' + bi, x: x, y: baseY - rootH - subH, width: bw, height: Math.max(subH, 2), rx: Math.min(4, bw / 2), fill: active ? '#d2b2ff' : 'url(#ddu-g-bar2)' }))
        }
        kids.push(h('rect', { key: 'h' + bi, x: L + bi * slot, y: T, width: slot, height: ph, fill: 'transparent', onMouseEnter: function () { onHover(bi) }, onMouseLeave: function () { onHover(-1) } }))
      }
      var step = Math.max(1, Math.ceil(n / 7))
      for (var li = 0; li < n; li += step) {
        kids.push(h('text', { key: 'x' + li, x: L + li * slot + slot / 2, y: H - 8, textAnchor: 'middle', fontSize: 11.5, style: { fill: 'var(--ddu-t2)' } }, series[li].date.slice(5)))
      }
      if ((n - 1) % step >= step / 2) {
        kids.push(h('text', { key: 'xlast', x: L + (n - 1) * slot + slot / 2, y: H - 8, textAnchor: 'end', fontSize: 11.5, style: { fill: 'var(--ddu-t2)' } }, series[n - 1].date.slice(5)))
      }
      return h('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', height: 210, preserveAspectRatio: 'none', style: { display: 'block' }, role: 'img', 'aria-label': '每日 Token 用量趋势' },
        h('defs', null,
          h('linearGradient', { id: 'ddu-g-bar', x1: '0', y1: '1', x2: '0', y2: '0' }, h('stop', { offset: '0%', stopColor: '#3b82f6' }), h('stop', { offset: '100%', stopColor: '#38bdf8' })),
          h('linearGradient', { id: 'ddu-g-bar2', x1: '0', y1: '1', x2: '0', y2: '0' }, h('stop', { offset: '0%', stopColor: '#7c3aed' }), h('stop', { offset: '100%', stopColor: '#c084fc' })),
        ),
        kids)
    }

    function Page() {
      var s = React.useState(null); var snap = s[0], setSnap = s[1]
      var e = React.useState(''); var err = e[0], setErr = e[1]
      var hv = React.useState(-1); var hover = hv[0], setHover = hv[1]
      var th = React.useState(-1); var trendHover = th[0], setTrendHover = th[1]
      var tr = React.useState(30); var trendRange = tr[0], setTrendRange = tr[1]
      var ex = React.useState(false); var expanded = ex[0], setExpanded = ex[1]

      React.useEffect(function () {
        var alive = true
        var lastData = null
        var lastToday = ''
        function load() {
          fetch(API + '/summary', { cache: 'no-store' })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() })
            .then(function (d) {
              if (!alive) return
              // Redraw only when the response changed or the local date rolled over
              // (the "today" row and highlight follow the local date).
              var todayNow = todayKey()
              if (!sameSummary(lastData, d) || todayNow !== lastToday) {
                lastData = d
                lastToday = todayNow
                setSnap(d)
              }
              setErr('')
            })
            .catch(function (x) { if (alive) setErr('读取失败：' + String((x && x.message) || x)) })
        }
        load()
        var t = setInterval(load, 5000)
        return function () { alive = false; clearInterval(t) }
      }, [])

      var days = snap && Array.isArray(snap.days) ? snap.days : []
      var byDate = {}
      for (var i = 0; i < days.length; i++) byDate[days[i].date] = days[i]
      var today = todayKey()
      var todayRow = byDate[today] || null
      var dates = Object.keys(byDate).sort()
      var earliest = dates.length ? dates[0] : today

      var header = h('div', { className: 'ddu-head' },
        h('div', { className: 'ddu-titlewrap' },
          h('div', { className: 'ddu-logo' }, h('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M4 18V11M9 18V5M14 18V9M19 18V13' }))),
          h('div', null,
            h('h2', { className: 'ddu-h2' }, 'Token 用量'),
            h('p', { className: 'ddu-sub' }, '本机全部会话日志 · 含子代理 · 数据仅保存在本地'),
          ),
        ),
        h('div', { className: 'ddu-status' }, h('span', { className: 'ddu-dot' }), snap && snap.updatedAt ? '更新于 ' + clock(snap.updatedAt) + ' · 每 60 秒自动刷新' : '正在加载…'),
      )

      if (snap === null) {
        return h('div', { className: 'ddu-root' }, h('div', { className: 'ddu-wrap' }, header, err ? h('div', { className: 'ddu-err' }, err) : null, h('div', { className: 'ddu-empty' }, '正在加载用量数据…')))
      }

      var alerts = []
      if (err) alerts.push(h('div', { className: 'ddu-err', key: 'err' }, err))
      if (snap.status === 'scanning') {
        var prog = snap.progress || { done: 0, total: 0 }
        alerts.push(h('div', { className: 'ddu-scan', key: 'scan' }, '首次扫描会话日志：' + prog.done + ' / ' + prog.total + ' · 完成后自动显示'))
      }
      if (snap.status === 'error') alerts.push(h('div', { className: 'ddu-err', key: 'scanerr' }, '扫描失败：' + (snap.error || 'unknown')))
      if (snap.decodeErrors > 0) alerts.push(h('div', { className: 'ddu-err', key: 'decode' }, snap.decodeErrors + ' 个会话日志暂时无法解析，将在下一次扫描时重试'))

      if (days.length === 0) {
        return h('div', { className: 'ddu-root' }, h('div', { className: 'ddu-wrap' }, header, alerts.length > 0 ? h('div', null, alerts) : null,
          h('div', { className: 'ddu-board' }, h('div', { className: 'ddu-empty' }, snap.status === 'ready' ? '暂无用量记录' : '正在扫描会话日志…'))))
      }

      // Yearly heatmap grid: rolling 365 days ending today, Monday-first weeks.
      var startD = addDays(parseYmd(today), -364)
      var gridStart = addDays(startD, -((startD.getDay() + 6) % 7))
      var endD = parseYmd(today)
      var cells = []
      var cursor = gridStart
      var startStr = ymd(startD)
      while (cursor <= endD) {
        var key = ymd(cursor)
        var row = byDate[key] || null
        var inRange = key >= startStr && key <= today
        cells.push({
          date: key,
          total: !inRange ? -1 : (row ? row.all.total : 0),
          r: row ? row.all.r : 0,
          sub: row ? row.sub.total : 0,
          root: row ? row.root.total : 0,
        })
        cursor = addDays(cursor, 1)
      }
      while (cells.length % 7 !== 0) cells.push({ date: '', total: -1, r: 0, sub: 0, root: 0 })
      var weekCount = cells.length / 7

      var pos = []
      var sum = 0, active = 0, winDays = 0, maxVal = 0, maxDate = '', maxR = 0
      for (var c0 = 0; c0 < cells.length; c0++) {
        var cc = cells[c0]
        if (cc.total < 0) continue
        winDays++
        if (cc.total > 0) {
          pos.push(cc.total)
          sum += cc.total
          active++
          if (cc.total > maxVal) { maxVal = cc.total; maxDate = cc.date; maxR = cc.r }
        }
      }
      pos.sort(function (a, b) { return a - b })
      function q(p) { return pos.length > 0 ? pos[Math.min(pos.length - 1, Math.floor((pos.length - 1) * p))] : Infinity }
      var t1 = q(0.25), t2 = q(0.5), t3 = q(0.75)
      function lvl(total) { if (!(total > 0)) return 0; return total <= t1 ? 1 : total <= t2 ? 2 : total <= t3 ? 3 : 4 }

      var monthRow = []
      var prevMonth = -1
      for (var w = 0; w < weekCount; w++) {
        var label = ''
        for (var k = 0; k < 7; k++) {
          var mc = cells[w * 7 + k]
          if (mc.total < 0) continue
          var m = Number(mc.date.slice(5, 7)) - 1
          if (m !== prevMonth) { label = (m + 1) + ' 月'; prevMonth = m }
          break
        }
        monthRow.push(h('div', { className: 'ddu-hm-month', key: w }, label))
      }

      var dayLabels = ['一', '', '三', '', '五', '', '日']
      var gridRows = []
      gridRows.push(h('div', { className: 'ddu-hm-row', key: 'm' }, h('span', { className: 'ddu-hm-day' }), h('div', { className: 'ddu-hm-cells' }, monthRow)))
      for (var rIdx = 0; rIdx < 7; rIdx++) {
        var rowCells = []
        for (var wIdx = 0; wIdx < weekCount; wIdx++) {
          var idx = wIdx * 7 + rIdx
          var c = cells[idx]
          var cls = 'ddu-hm-cell' + (c.total < 0 ? ' off' : ' lv' + lvl(c.total)) + (c.date === today ? ' today' : '') + (c.date === maxDate ? ' peak' : '')
          var tip = c.total < 0 ? '' : c.date + ' · ' + weekDay(c.date) + ' · ' + (c.total > 0 ? fmtInt(c.total) + ' tokens' : '无记录')
          rowCells.push(h('div', {
            className: cls, key: wIdx, 'data-date': c.date, title: tip, 'aria-label': tip,
            onMouseEnter: function (ev) { var t = ev.currentTarget.getAttribute('data-date'); if (t) { var ix = cells.findIndex(function (x) { return x.date === t }); if (ix >= 0) setHover(ix) } },
            onMouseLeave: function () { setHover(-1) },
          }))
        }
        gridRows.push(h('div', { className: 'ddu-hm-row', key: 'r' + rIdx }, h('span', { className: 'ddu-hm-day' }, dayLabels[rIdx]), h('div', { className: 'ddu-hm-cells' }, rowCells)))
      }

      var hovered = hover >= 0 && hover < cells.length && cells[hover].total >= 0 ? cells[hover] : null
      var hoverline
      if (hovered && hovered.date !== today) {
        hoverline = hovered.total > 0
          ? [h('b', { key: 'd' }, hovered.date + ' ' + weekDay(hovered.date)), ' · ' + fmtInt(hovered.total) + ' tokens · ' + fmtInt(hovered.r) + ' 次调用 · 主会话 ' + fmt(hovered.root) + ' · 子代理 ' + fmt(hovered.sub)]
          : [h('b', { key: 'd' }, hovered.date + ' ' + weekDay(hovered.date)), ' · 无记录']
      } else {
        var tt = todayRow ? todayRow.all.total : 0
        var trq = todayRow ? todayRow.all.r : 0
        var ts = todayRow ? todayRow.sub.total : 0
        hoverline = [h('b', { key: 'd' }, '今日 ' + today), ' · ' + fmtInt(tt) + ' tokens · ' + fmtInt(trq) + ' 次调用 · 子代理 ' + fmt(ts)]
      }

      var board = h('div', { className: 'ddu-board' },
        h('div', { className: 'ddu-board-head' },
          h('span', { className: 'ddu-board-title' }, '近一年活跃热力图'),
          h('span', { className: 'ddu-board-meta' }, ymd(startD) + ' — ' + today + ' · ' + days.length + ' 天有记录'),
        ),
        h('div', { className: 'ddu-hm' }, gridRows),
        h('div', { className: 'ddu-board-foot' },
          h('div', { className: 'ddu-hoverline' }, hoverline),
          h('div', { className: 'ddu-legend' }, h('span', null, '少'), [0, 1, 2, 3, 4].map(function (n) { return h('i', { key: n, className: 'lv' + n }) }), h('span', null, '多')),
        ),
      )

      // ---- below the heatmap ----
      var todayAll = todayRow ? todayRow.all : { i: 0, o: 0, cr: 0, cw: 0, r: 0, total: 0 }
      var tRoot = todayRow ? todayRow.root.total : 0
      var tSub = todayRow ? todayRow.sub.total : 0
      var hitDenom = todayAll.i + todayAll.cr + todayAll.cw
      var hitRate = hitDenom > 0 ? todayAll.cr / hitDenom * 100 : 0
      var hitText = hitRate.toFixed(1) + '%'
      var allTotal = 0
      for (var s1 = 0; s1 < days.length; s1++) allTotal += days[s1].all.total

      function statEl(k, v, extra) {
        return h('div', { className: 'ddu-stat', key: k },
          h('div', { className: 'k' }, k),
          h('div', { className: 'v' }, v, extra ? h('small', null, extra) : null))
      }
      var stats = h('div', { className: 'ddu-stats' },
        statEl('今日', fmt(todayAll.total), fmtInt(todayAll.r) + ' 次'),
        statEl('峰值', fmt(maxVal), maxDate ? maxDate.slice(5) : ''),
        statEl('日均', fmt(sum / Math.max(1, winDays)), 'tokens'),
        statEl('累计', fmt(sum), 'tokens'),
        statEl('活跃天数', String(active), '/ ' + winDays + ' 天'),
      )

      var weekSum = 0, weekSub = 0, weekReq = 0
      var cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - 6)
      var cutoff = ymd(cutoffDate)
      for (var w0 = 0; w0 < days.length; w0++) {
        if (days[w0].date < cutoff || days[w0].date > today) continue
        weekSum += days[w0].all.total
        weekSub += days[w0].sub.total
        weekReq += days[w0].all.r
      }
      var series7 = []
      for (var k3 = 6; k3 >= 0; k3--) {
        var d7 = addDays(new Date(nowYear(), nowMonth(), nowDay()), -k3)
        var r7 = byDate[ymd(d7)]
        series7.push(r7 ? r7.all.total : 0)
      }
      var max7 = 1
      for (var k4 = 0; k4 < series7.length; k4++) if (series7[k4] > max7) max7 = series7[k4]

      var kpis = h('div', { className: 'ddu-kpis' },
        h('div', { className: 'ddu-kpi' },
          h('div', { className: 'ddu-kpi-head' }, '近 7 天'),
          h('div', { className: 'ddu-kpi-val' }, fmt(weekSum), h('small', null, 'tokens')),
          h('div', { className: 'ddu-kpi-sub' }, '日均 ' + fmt(weekSum / 7) + ' · ' + fmtInt(weekReq) + ' 次调用 · 其中子代理 ' + fmt(weekSub)),
          h('div', { className: 'ddu-kpi-spark' }, series7.map(function (v, idx) { return h('i', { key: idx, style: { height: Math.max(6, Math.round(v / max7 * 100)) + '%' }, title: fmt(v) }) })),
        ),
        h('div', { className: 'ddu-kpi' },
          h('div', { className: 'ddu-kpi-head' }, '今日缓存命中率'),
          h('div', { className: 'ddu-kpi-val' }, hitText),
          h('div', { className: 'ddu-kpi-bar' }, h('i', { style: { width: hitText, background: 'linear-gradient(90deg,#2dd4bf,#38bdf8)' } })),
          h('div', { className: 'ddu-kpi-sub' }, '缓存读 ' + fmt(todayAll.cr) + ' · 输入 ' + fmt(todayAll.i) + ' · 输出 ' + fmt(todayAll.o)),
        ),
        h('div', { className: 'ddu-kpi' },
          h('div', { className: 'ddu-kpi-head' }, '历史累计'),
          h('div', { className: 'ddu-kpi-val' }, fmt(allTotal), h('small', null, 'tokens')),
          h('div', { className: 'ddu-kpi-sub' }, days.length + ' 天有记录 · 最早 ' + earliest),
        ),
      )

      var nowD = new Date()
      var series = []
      for (var k2 = trendRange - 1; k2 >= 0; k2--) {
        var dd = addDays(nowD, -k2)
        var key2 = ymd(dd)
        var row2 = byDate[key2]
        series.push({ date: key2, total: row2 ? row2.all.total : 0, root: row2 ? row2.root.total : 0, sub: row2 ? row2.sub.total : 0, r: row2 ? row2.all.r : 0 })
      }
      var hov2 = trendHover >= 0 && trendHover < series.length ? series[trendHover] : null
      var rangeSum = 0
      for (var k5 = 0; k5 < series.length; k5++) rangeSum += series[k5].total
      var trendCard = h('div', { className: 'ddu-card ddu-trend' },
        h('div', { className: 'ddu-card-head' },
          h('div', { className: 'ddu-card-title' }, '每日趋势'),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' } },
            h('div', { className: 'ddu-legend' },
              h('span', null, h('i', { className: 'ddu-sw', style: { background: '#5b9dff', borderRadius: '50%', width: 8, height: 8, display: 'inline-block' } }), '主会话'),
              h('span', null, h('i', { className: 'ddu-sw', style: { background: '#b18cff', borderRadius: '50%', width: 8, height: 8, display: 'inline-block' } }), '子代理'),
            ),
            h('div', { className: 'ddu-seg' },
              h('button', { className: trendRange === 30 ? 'on' : '', onClick: function () { setTrendRange(30); setTrendHover(-1) } }, '30 天'),
              h('button', { className: trendRange === 90 ? 'on' : '', onClick: function () { setTrendRange(90); setTrendHover(-1) } }, '90 天'),
            ),
          ),
        ),
        h('div', { className: 'ddu-hoverline2' },
          hov2
            ? [h('b', { key: 'd' }, hov2.date), ' · 合计 ' + fmt(hov2.total) + ' · 主会话 ' + fmt(hov2.root) + ' · 子代理 ' + fmt(hov2.sub) + ' · ' + fmtInt(hov2.r) + ' 次调用']
            : ['近 ' + trendRange + ' 天合计 ', h('b', { key: 'v' }, fmt(rangeSum)), ' tokens · 悬停柱子查看某一天'],
        ),
        h(TrendChart, { series: series, hover: trendHover, onHover: setTrendHover }),
      )

      var shown = expanded ? days : days.slice(0, 14)
      var histBody = shown.map(function (d) {
        var rootPct = d.all.total > 0 ? d.root.total / d.all.total * 100 : 0
        var subPct = d.all.total > 0 ? d.sub.total / d.all.total * 100 : 0
        return h('tr', { key: d.date, className: d.date === today ? 'today' : '' },
          h('td', { className: 'l' },
            h('span', { className: 'ddu-date' }, d.date),
            h('span', { className: 'ddu-week' }, weekDay(d.date)),
            d.date === today ? h('span', { className: 'ddu-todaypill' }, '今天') : null,
          ),
          h('td', null, h('div', { className: 'ddu-dbar', title: '主会话 ' + fmt(d.root.total) + ' / 子代理 ' + fmt(d.sub.total) },
            h('i', { style: { width: rootPct + '%', background: 'linear-gradient(90deg,#3b82f6,#38bdf8)' } }),
            h('i', { style: { width: subPct + '%', background: 'linear-gradient(90deg,#8b5cf6,#c084fc)' } }),
          )),
          h('td', { className: 'ddu-total' }, fmt(d.all.total)),
          h('td', null, fmt(d.root.total)),
          h('td', null, fmt(d.sub.total)),
          h('td', { className: 'ddu-muted' }, fmt(d.all.i)),
          h('td', { className: 'ddu-muted' }, fmt(d.all.o)),
          h('td', { className: 'ddu-muted' }, fmt(d.all.cr)),
          h('td', null, fmtInt(d.all.r)),
        )
      })
      var histCard = h('div', { className: 'ddu-card ddu-hist' },
        h('div', { className: 'ddu-card-head' },
          h('div', { className: 'ddu-card-title' }, '历史（按日）'),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h('span', { className: 'ddu-card-meta' }, days.length + ' 天有记录'),
            days.length > 14 ? h('button', { className: 'ddu-btn', onClick: function () { setExpanded(!expanded) } }, expanded ? '收起' : '展开全部 ' + days.length + ' 天') : null,
          ),
        ),
        h('div', { className: 'ddu-tablewrap' },
          h('table', { className: 'ddu-table' },
            h('thead', null, h('tr', null,
              h('th', { className: 'l' }, '日期'),
              h('th', null, '主会话 / 子代理'),
              h('th', null, '合计 Token'),
              h('th', null, '主会话'),
              h('th', null, '子代理'),
              h('th', null, '输入'),
              h('th', null, '输出'),
              h('th', null, '缓存读'),
              h('th', null, '调用'),
            )),
            h('tbody', null, histBody),
          ),
        ),
      )

      var note = h('div', { className: 'ddu-foot' },
        '口径：按本地日期汇总会话日志 assistant/message、assistant/attempt（重试实际消耗）与 compaction/summary 的用量；色阶按一年内有记录日的 Token 数四分位分档。子代理会话单独统计，seeded 会话只计自有部分。' +
        (snap.updatedAt ? ' 上次扫描 ' + clock(snap.updatedAt) + '。' : ''))

      return h('div', { className: 'ddu-root' },
        h('div', { className: 'ddu-wrap' },
          header,
          alerts.length > 0 ? h('div', null, alerts) : null,
          kpis,
          board,
          stats,
          trendCard,
          histCard,
          note,
        ),
      )
    }

    function nowYear() { return new Date().getFullYear() }
    function nowMonth() { return new Date().getMonth() }
    function nowDay() { return new Date().getDate() }

    // Sidebar-foot preview seated above Settings. Collapsed it is one compact
    // line; a click expands it into a today card (big number, chips, breakdown
    // bars, subagent ring). Clicking that card opens the full heatmap panel and
    // the minus button collapses it again. The expanded state is remembered in
    // localStorage.
    var FOOT_EXPANDED_KEY = 'ddu.foot.expanded'
    function readFootExpanded() {
      try { return window.localStorage.getItem(FOOT_EXPANDED_KEY) === '1' } catch (e) { return false }
    }
    function writeFootExpanded(value) {
      try { window.localStorage.setItem(FOOT_EXPANDED_KEY, value ? '1' : '0') } catch (e) { /* ignore storage failures */ }
    }
    function mountFootCard(ctx) {
      if (typeof document === 'undefined') return function () {}
      var container = document.createElement('div')
      container.setAttribute('data-ddu-foot', '')
      container.className = 'ddu-foot-seat'
      container.innerHTML = [
        '<div class="ddu-foot-wrap" data-expanded="0">',
        '<button type="button" class="ddu-footcard" title="展开今日用量">',
        '<span class="ddu-fc-label"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 13V8M6 13V3M10 13V6M14 13V10"/></svg>今日用量</span>',
        '<span class="ddu-fc-val"><b data-ddu-mini>…</b><i>tokens</i></span>',
        '<span class="ddu-fc-chev" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3l5 5-5 5"/></svg></span>',
        '</button>',
        '<div class="ddu-fc-panel" title="打开 Token 用量热力图">',
        '<div class="ddu-fcp-head"><span class="ddu-fcp-title">今日用量 · <span data-ddu-date></span></span><button type="button" class="ddu-fc-collapse" title="收起" aria-label="收起今日用量">−</button></div>',
        '<div class="ddu-fcp-main"><div class="ddu-fcp-left"><div class="ddu-fcp-big"><span data-ddu-total>…</span><small>tokens</small></div><div class="ddu-fcp-sub" data-ddu-sub>读取中…</div></div><div class="ddu-fcp-ringwrap" data-ddu-ringwrap><div class="ddu-fcp-ring" data-ddu-ring><span data-ddu-share>0%</span></div><span class="ddu-fcp-ringlabel">子代理占比</span></div></div>',
        '<div class="ddu-fcp-chips">',
        '<span class="ddu-fcp-chip"><i style="background:#5b9dff"></i>主会话 <span data-ddu-root>0</span></span>',
        '<span class="ddu-fcp-chip"><i style="background:#b18cff"></i>子代理 <span data-ddu-subval>0</span></span>',
        '<span class="ddu-fcp-chip"><i style="background:#3ddbb5"></i>命中 <span data-ddu-hit>0%</span></span>',
        '</div>',
        '<div class="ddu-fcp-bars">',
        '<div class="ddu-fcp-bar"><span class="lab">输入</span><span class="track"><i data-ddu-bar="in" style="background:linear-gradient(90deg,#3b82f6,#38bdf8)"></i></span><b data-ddu-in>0</b></div>',
        '<div class="ddu-fcp-bar"><span class="lab">输出</span><span class="track"><i data-ddu-bar="out" style="background:linear-gradient(90deg,#14b8a6,#3ddbb5)"></i></span><b data-ddu-out>0</b></div>',
        '<div class="ddu-fcp-bar"><span class="lab">缓存读</span><span class="track"><i data-ddu-bar="cr" style="background:linear-gradient(90deg,#8b5cf6,#b18cff)"></i></span><b data-ddu-cr>0</b></div>',
        '</div>',
        '<div class="ddu-fcp-open"><span>点击打开热力图</span><span>→</span></div>',
        '</div>',
        '</div>',
      ].join('')
      var wrap = container.querySelector('.ddu-foot-wrap')
      var button = container.querySelector('.ddu-footcard')
      var panel = container.querySelector('.ddu-fc-panel')
      var collapse = container.querySelector('.ddu-fc-collapse')
      var miniEl = container.querySelector('[data-ddu-mini]')
      var totalEl = container.querySelector('[data-ddu-total]')
      var dateEl = container.querySelector('[data-ddu-date]')
      var subEl = container.querySelector('[data-ddu-sub]')
      var shareEl = container.querySelector('[data-ddu-share]')
      var ringEl = container.querySelector('[data-ddu-ring]')
      var ringTipEl = container.querySelector('[data-ddu-ringwrap]')
      var rootEl = container.querySelector('[data-ddu-root]')
      var subValEl = container.querySelector('[data-ddu-subval]')
      var hitEl = container.querySelector('[data-ddu-hit]')
      var inEl = container.querySelector('[data-ddu-in]')
      var outEl = container.querySelector('[data-ddu-out]')
      var crEl = container.querySelector('[data-ddu-cr]')
      var barIn = container.querySelector('[data-ddu-bar="in"]')
      var barOut = container.querySelector('[data-ddu-bar="out"]')
      var barCr = container.querySelector('[data-ddu-bar="cr"]')
      dateEl.textContent = todayKey()
      var expanded = readFootExpanded()
      function renderExpanded() {
        wrap.setAttribute('data-expanded', expanded ? '1' : '0')
      }
      renderExpanded()

      function openPanel() {
        try {
          var layout = typeof ctx.get === 'function' ? ctx.get('layout') : undefined
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(ID)
        } catch (e) { /* layout unavailable */ }
      }
      // 0.1.0–0.1.5-alpha.1 have no main slot and no layout.selectPanel: there
      // the full page is registered as a settings section instead of being
      // opened from this card, so the hint says where to find it. This uses
      // the same capability test as apply().
      try {
        var modernSlots = !!(ctx.slots && typeof ctx.slots.inject === 'function')
        if (!modernSlots) {
          var openHintEl = container.querySelector('.ddu-fcp-open span')
          if (openHintEl) openHintEl.textContent = '完整面板在 设置 → Token 用量'
          panel.setAttribute('title', '展开今日用量')
        }
      } catch (e) { /* keep the default hint */ }
      function onButtonClick() {
        expanded = true
        renderExpanded()
        writeFootExpanded(true)
      }
      function onPanelClick() { openPanel() }
      function onCollapseClick(ev) {
        ev.stopPropagation()
        expanded = false
        renderExpanded()
        writeFootExpanded(false)
      }
      button.addEventListener('click', onButtonClick)
      panel.addEventListener('click', onPanelClick)
      collapse.addEventListener('click', onCollapseClick)

      var alive = true
      var lastSig = ''
      function update() {
        fetch(API + '/summary', { cache: 'no-store' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() })
          .then(function (d) {
            if (!alive || !d) return
            var today = todayKey()
            if (dateEl.textContent !== today) dateEl.textContent = today
            var row = null
            if (Array.isArray(d.days)) {
              for (var i = 0; i < d.days.length; i++) if (d.days[i].date === today) { row = d.days[i]; break }
            }
            var pa = d.progress || {}
            // Also keyed on the shown values, so a missing timestamp cannot hide a change.
            var rowSig = row ? [row.all.total, row.all.r, row.all.i, row.all.o, row.all.cr, row.root.total, row.sub.total].join(',') : 'none'
            var sig = [d.status, d.updatedAt, d.dataUpdatedAt, pa.done, pa.total, today, rowSig].join('|')
            if (sig === lastSig) return
            lastSig = sig
            if (d.status === 'scanning') {
              miniEl.textContent = '…'
              totalEl.textContent = '…'
              subEl.textContent = d.progress ? '扫描会话日志 ' + d.progress.done + ' / ' + d.progress.total : '首次扫描中…'
              return
            }
            var all = row ? row.all : { i: 0, o: 0, cr: 0, cw: 0, r: 0, total: 0 }
            var rootT = row ? row.root.total : 0
            var subT = row ? row.sub.total : 0
            miniEl.textContent = fmt(all.total)
            totalEl.textContent = fmt(all.total)
            subEl.textContent = fmtInt(all.total) + ' tokens · ' + fmtInt(all.r) + ' 次调用'
            rootEl.textContent = fmt(rootT)
            subValEl.textContent = fmt(subT)
            var denom = all.i + all.cr + all.cw
            hitEl.textContent = (denom > 0 ? all.cr / denom * 100 : 0).toFixed(1) + '%'
            inEl.textContent = fmt(all.i)
            outEl.textContent = fmt(all.o)
            crEl.textContent = fmt(all.cr)
            var tot = all.total > 0 ? all.total : 1
            barIn.style.width = Math.max(2, all.i / tot * 100) + '%'
            barOut.style.width = Math.max(2, all.o / tot * 100) + '%'
            barCr.style.width = all.cr > 0 ? Math.max(2, all.cr / tot * 100) + '%' : '0%'
            var share = all.total > 0 ? Math.round(subT / all.total * 100) : 0
            shareEl.textContent = share + '%'
            var deg = share * 3.6
            ringEl.style.background = 'conic-gradient(#b18cff 0deg ' + deg + 'deg, #3b82f6 ' + deg + 'deg 360deg)'
            var ringTip = '子代理用量占今日总用量的比例：子代理 ' + fmt(subT) + ' / 今日 ' + fmt(all.total) + '（' + share + '%），其余 ' + (100 - share) + '% 为主会话'
            ringTipEl.setAttribute('title', ringTip)
            ringTipEl.setAttribute('aria-label', ringTip)
          })
          .catch(function () { /* keep the last reading */ })
      }
      update()
      var timer = setInterval(update, 30000)

      function place() {
        var col = document.querySelector('[data-pane="sidebar"], [class*="sidebarCol"]')
        var foot = col ? col.querySelector('[class*="footArea"]') : null
        if (!foot) return
        var settings = foot.querySelector('[class*="settingsArea"]')
        if (settings) {
          if (container.nextElementSibling !== settings) foot.insertBefore(container, settings)
          return
        }
        if (foot.lastElementChild !== container) foot.appendChild(container)
      }
      place()
      var scheduled = false
      var observer = new MutationObserver(function () {
        if (scheduled) return
        scheduled = true
        var run = function () { scheduled = false; place() }
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run)
        else setTimeout(run, 30)
      })
      try { observer.observe(document.body, { childList: true, subtree: true }) } catch (e) { /* seat once */ }

      return function () {
        alive = false
        clearInterval(timer)
        try { observer.disconnect() } catch (e) { /* already gone */ }
        try { button.removeEventListener('click', onButtonClick) } catch (e) { /* already gone */ }
        try { panel.removeEventListener('click', onPanelClick) } catch (e) { /* already gone */ }
        try { collapse.removeEventListener('click', onCollapseClick) } catch (e) { /* already gone */ }
        container.remove()
      }
    }

    function apply(ctx) {
      var slots = ctx && ctx.slots
      if (!slots || typeof slots.register !== 'function') return
      ctx.effect(function () {
        var style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = CSS
        document.head.appendChild(style)
        var offPanel
        if (typeof slots.inject === 'function') {
          // 0.1.5-alpha.2+: a keyed page in the main panel, opened from the foot card.
          offPanel = slots.inject('main', function () {
            return slots.register({ name: 'main', key: ID }, Page)
          })
        } else {
          // 0.1.0-rc.2–0.1.5-alpha.1: no `main` slot and no layout.selectPanel;
          // the same page is registered as a settings section instead.
          try {
            offPanel = slots.register({ name: 'settings.section', id: ID, order: 10, label: 'Token 用量' }, Page)
          } catch (e) {
            offPanel = null
            if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('[dsh-daily-usage] settings section unavailable', e)
          }
        }
        var offFoot = mountFootCard(ctx)
        return function () {
          try { if (typeof offPanel === 'function') offPanel() } catch (e) { /* slot already released */ }
          try { offFoot() } catch (e) { /* already removed */ }
          try { style.remove() } catch (e) { /* already removed */ }
        }
      }, 'dsh-daily-usage: panel')
    }

    exports.name = name
    exports.inject = inject
    exports.apply = apply
    return module.exports
  },
})
