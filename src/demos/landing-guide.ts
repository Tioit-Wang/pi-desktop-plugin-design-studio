// 墨线 INKLINE · 组件实战 · 官网（教学画板）
// 仅由本文件组成：两张 1440×900 可编辑画布 lp-kit-a / lp-kit-b，离线的真实组件实例 + 绑定演示数据。
// 所有组件实例都经 ./kit 的 kit() 渲染；官方样式与组件定义由主控统一调用 registerKits(p) 注入。
import { framesOf, type Board, type Flow, type Item, type Link, type Project } from '../model';
import { kit } from './kit';

/* ------------------------------------------------------------------ 固定标识与演示数据 */
const BOARD_ID = 'lp-board-kits';
const FLOW_ID = 'lp-flow-kits';
const FRAME_A = 'lp-kit-a';
const FRAME_B = 'lp-kit-b';

/** 与官网预约表单 lp-book 共用同一组 lead.* 演示数据；minutes 只用于本页「期望演示时长」滑块。 */
const LEAD_DEFAULTS: Record<string, unknown> = {
  name: '',
  company: '',
  phone: '',
  interest: 'M1 标准版',
  slot: '周三 10:00',
  note: '',
  consent: false,
  minutes: 45,
};

/* ------------------------------------------------------------------ 图标（原创内联 SVG） */
const MARK = '<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#14181C"/><path d="M8.5 22.5L22.5 8.5" fill="none" stroke="#E8451C" stroke-width="4" stroke-linecap="round"/><circle cx="22.5" cy="22.5" r="3.5" fill="#F4F0E7"/></svg>';
const CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 6.3l2.7 2.7L10 3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ------------------------------------------------------------------ 样式（墨线落地页：米白 · 墨黑 · 橙红；4/8px 节奏；只做具体属性过渡） */
const GUIDE_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper,#F4F0E7);color:var(--ink,#14181C);font-family:var(--font-body,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif);font-size:14px;line-height:1.55;-webkit-font-smoothing:antialiased}
[hidden]{display:none!important}
h1,h2,h3,p,ol,ul{margin:0}
ol,ul{padding:0;list-style:none}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
svg{display:block}
:focus-visible{outline:2px solid var(--accent,#E8451C);outline-offset:3px}
.gd{display:flex;flex-direction:column;width:1440px;height:900px;margin:0 auto;background:var(--paper,#F4F0E7);color:var(--ink,#14181C);text-align:left}
.gd-head{flex:none;display:flex;align-items:center;height:64px;padding:0 48px;border-bottom:1px solid var(--border,rgba(20,24,28,.14));background:var(--paper,#F4F0E7)}
.gd-brand{flex:none;display:flex;align-items:center;gap:10px}
.gd-brand-cn{font:800 19px/1 var(--font-body,"PingFang SC",sans-serif);letter-spacing:.08em}
.gd-brand-en{padding-top:3px;font:600 9px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.22em;color:var(--text-soft,#6E6B62);white-space:nowrap}
.gd-crumb{display:flex;align-items:center;gap:8px;margin-left:16px;padding-left:16px;border-left:1px solid var(--border,rgba(20,24,28,.14));font:600 12px/1 var(--font-body,"PingFang SC",sans-serif);letter-spacing:.06em;color:var(--text-2,#2E353B);white-space:nowrap}
.gd-crumb i{font-style:normal;color:var(--text-soft,#6E6B62)}
.gd-steps{margin-left:auto;display:flex;align-items:center;gap:8px}
.gd-step{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px 0 5px;border:1px solid transparent;border-radius:999px;font:600 12px/1 var(--font-body,"PingFang SC",sans-serif);letter-spacing:.05em;color:var(--text-soft,#6E6B62);white-space:nowrap}
.gd-step i{display:grid;place-items:center;width:22px;height:22px;border:1px solid var(--border,rgba(20,24,28,.2));border-radius:50%;font:700 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);font-style:normal;color:var(--text-soft,#6E6B62)}
.gd-step.is-on{border-color:var(--ink,#14181C);background:var(--surface,#FBF9F4);color:var(--ink,#14181C)}
.gd-step.is-on i{border-color:var(--accent,#E8451C);background:var(--accent,#E8451C);color:#fff}
.gd-step.is-goal i{border-style:dashed}
.gd-step-sep{display:block;width:18px;height:1px;background:var(--border,rgba(20,24,28,.24))}
/* —— 01 认识组件 —— */
.gd-main{flex:1;min-height:0;display:flex;flex-direction:column;padding:22px 48px 0}
.gd-intro{flex:none;display:grid;grid-template-columns:minmax(0,1.14fr) minmax(0,.86fr);gap:44px;align-items:center;padding-bottom:16px}
.gd-eyebrow{display:inline-flex;align-items:center;gap:9px;font:600 11px/1.2 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.18em;color:var(--text-2,#2E353B)}
.gd-eyebrow i{flex:none;width:8px;height:8px;background:var(--accent,#E8451C)}
.gd-h1{margin-top:11px;font:800 50px/1.05 var(--font-display,"Bahnschrift","DIN Alternate","PingFang SC","Microsoft YaHei",sans-serif);letter-spacing:-.03em;color:var(--ink,#14181C)}
.gd-h1 em{font-style:normal;color:var(--accent,#E8451C)}
.gd-lede{margin-top:11px;max-width:38em;font:400 14.5px/1.7 var(--font-body,"PingFang SC",sans-serif);color:var(--text-2,#2E353B)}
.gd-lede b{font-weight:700;color:var(--ink,#14181C)}
.gd-how{display:flex;flex-direction:column;border:1px solid var(--border,rgba(20,24,28,.18));border-radius:12px;background:var(--surface,#FBF9F4);box-shadow:4px 4px 0 var(--paper-2,#EAE4D7)}
.gd-how li{display:flex;gap:11px;align-items:flex-start;padding:9px 14px;border-bottom:1px solid var(--border,rgba(20,24,28,.1))}
.gd-how li:last-child{border-bottom:0}
.gd-how li>i{flex:none;display:grid;place-items:center;width:26px;height:26px;margin-top:1px;border:1px solid var(--ink,#14181C);border-radius:50%;background:var(--paper,#F4F0E7);font:700 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);font-style:normal;color:var(--ink,#14181C)}
.gd-how li:first-child>i{border-color:var(--accent,#E8451C);background:var(--accent,#E8451C);color:#fff}
.gd-how b{display:flex;align-items:baseline;gap:7px;font:700 13px/1.35 var(--font-body,"PingFang SC",sans-serif);color:var(--ink,#14181C)}
.gd-how b em{font:500 11px/1 var(--font-body,"PingFang SC",sans-serif);font-style:normal;color:var(--text-soft,#6E6B62);white-space:nowrap}
.gd-how span{display:block;margin-top:1px;font:400 11.5px/1.55 var(--font-body,"PingFang SC",sans-serif);color:var(--text-soft,#6E6B62)}
.gd-panels{flex:1;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}
.gd-panel{min-width:0;min-height:0;display:flex;flex-direction:column;border:1px solid var(--ink,#14181C);border-radius:14px;background:var(--surface,#FBF9F4);box-shadow:5px 5px 0 var(--paper-2,#EAE4D7)}
.gd-ph{flex:none;display:flex;align-items:center;gap:12px;padding:14px 18px 12px;border-bottom:1px solid var(--border,rgba(20,24,28,.14))}
.gd-tag{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:8px;background:var(--ink,#14181C);color:var(--paper,#F4F0E7);font:700 15px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace)}
.gd-tag-b{background:var(--accent,#E8451C);color:#fff}
.gd-ph-t{flex:1;min-width:0}
.gd-ph h2{font:800 21px/1.12 var(--font-display,"Bahnschrift","PingFang SC",sans-serif);letter-spacing:-.02em;color:var(--ink,#14181C)}
.gd-ph p{margin-top:2px;font:400 11.5px/1.45 var(--font-body,"PingFang SC",sans-serif);color:var(--text-soft,#6E6B62)}
.gd-code{flex:none;padding:5px 8px;border:1px dashed var(--border,rgba(20,24,28,.3));border-radius:6px;background:var(--paper,#F4F0E7);font:600 10px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.02em;color:var(--text-soft,#6E6B62);white-space:nowrap}
.gd-stage{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-evenly;gap:13px;margin:13px 18px 0;padding:14px 16px;border:1px solid var(--border,rgba(20,24,28,.14));border-radius:10px;background-color:var(--card,#FBF9F4);background-image:linear-gradient(rgba(20,24,28,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(20,24,28,.045) 1px,transparent 1px);background-size:24px 24px}
.gd-row{min-width:0;display:flex;flex-direction:column;gap:7px}
.gd-cap{display:flex;align-items:baseline;gap:7px;font:700 10px/1.2 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.15em;color:var(--text-2,#2E353B);text-transform:uppercase;white-space:nowrap}
.gd-cap em{font:500 10.5px/1.2 var(--font-body,"PingFang SC",sans-serif);font-style:normal;letter-spacing:.03em;color:var(--text-soft,#6E6B62);text-transform:none}
.gd-ctrls{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.gd-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:13px 18px}
.gd [data-ds-bs] .form-check-input{font-size:inherit}
.gd-cell{min-width:0;display:flex;flex-direction:column;gap:6px}
.gd-pf{flex:none;display:flex;gap:8px;align-items:flex-start;padding:11px 18px 12px;font:400 11.5px/1.58 var(--font-body,"PingFang SC",sans-serif);color:var(--text-2,#2E353B)}
.gd-pf>i{flex:none;width:6px;height:6px;margin-top:6px;background:var(--accent,#E8451C)}
.gd-pf code{padding:1px 4px;border-radius:4px;background:var(--paper-2,#EAE4D7);font:600 10.5px/1.4 var(--font-mono,"Cascadia Mono",Consolas,monospace);color:var(--ink,#14181C)}
.gd-next{flex:none;display:flex;align-items:center;gap:28px;margin:14px 48px 18px;padding:12px 16px 12px 20px;border:1px solid var(--ink,#14181C);border-radius:14px;background:var(--surface,#FBF9F4);box-shadow:5px 5px 0 var(--paper-2,#EAE4D7)}
.gd-next-copy{flex:1;min-width:0}
.gd-kicker{display:inline-flex;align-items:center;gap:8px;font:700 10.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.16em;color:var(--accent,#E8451C)}
.gd-kicker i{flex:none;width:7px;height:7px;background:var(--accent,#E8451C)}
.gd-next-copy p{margin-top:6px;max-width:60em;font:400 13px/1.55 var(--font-body,"PingFang SC",sans-serif);color:var(--text-2,#2E353B)}
.gd-next-copy b{font-weight:700;color:var(--ink,#14181C)}
.gd-next-cta{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.gd-next-note{font:500 10.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.03em;color:var(--text-soft,#6E6B62)}
/* —— 02 业务实战 —— */
.gd-b-main{flex:1;min-height:0;display:flex;flex-direction:column;padding:20px 48px 0}
.gd-b-intro{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:30px;padding-bottom:14px}
.gd-h1-b{margin-top:10px;font:800 42px/1.08 var(--font-display,"Bahnschrift","DIN Alternate","PingFang SC","Microsoft YaHei",sans-serif);letter-spacing:-.03em;color:var(--ink,#14181C)}
.gd-h1-b em{font-style:normal;color:var(--accent,#E8451C)}
.gd-b-intro .gd-lede{margin-top:8px;max-width:54em;font-size:13.5px}
.gd-route{flex:none;display:flex;align-items:center;gap:7px;padding-bottom:5px}
.gd-route span{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 11px;border:1px solid var(--border,rgba(20,24,28,.22));border-radius:999px;background:var(--surface,#FBF9F4);font:600 12px/1 var(--font-body,"PingFang SC",sans-serif);color:var(--text-2,#2E353B);white-space:nowrap}
.gd-route span i{font:700 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);font-style:normal;letter-spacing:.08em;color:var(--text-soft,#6E6B62)}
.gd-route span.is-goal{border-color:var(--accent,#E8451C);background:#fff;color:var(--accent,#E8451C)}
.gd-route span.is-goal i{color:var(--accent,#E8451C)}
.gd-route>b{font:600 12px/1 var(--font-mono,Consolas,monospace);color:var(--text-soft,#6E6B62)}
.gd-b-grid{flex:1;min-height:0;display:grid;grid-template-columns:600px 420px minmax(0,1fr);gap:20px}
.gd-card{min-width:0;min-height:0;display:flex;flex-direction:column;border:1px solid var(--ink,#14181C);border-radius:14px;background:var(--surface,#FBF9F4);box-shadow:5px 5px 0 var(--paper-2,#EAE4D7);padding:18px 20px}
.gd-ch{flex:none;display:flex;align-items:center;gap:10px;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--border,rgba(20,24,28,.14))}
.gd-num{flex:none;display:grid;place-items:center;width:30px;height:30px;border:1px solid var(--ink,#14181C);border-radius:8px;background:var(--ink,#14181C);color:var(--paper,#F4F0E7);font:700 11px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace)}
.gd-ch h2{flex:1;font:800 19px/1.15 var(--font-display,"Bahnschrift","PingFang SC",sans-serif);letter-spacing:-.02em;color:var(--ink,#14181C)}
.gd-mini{flex:none;height:30px;padding:0 12px;border:1px dashed var(--border,rgba(20,24,28,.34));border-radius:999px;background:var(--paper,#F4F0E7);font:600 11.5px/1 var(--font-body,"PingFang SC",sans-serif);letter-spacing:.03em;color:var(--ink,#14181C);transition:background-color .16s,border-color .16s,transform .16s var(--ease,cubic-bezier(.2,.8,.2,1))}
.gd-mini:hover{border-style:solid;border-color:var(--accent,#E8451C);background:#fff}
.gd-mini:active{transform:scale(.97)}
.gd-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px 16px}
.gd-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.gd-field>span:first-child{display:flex;align-items:baseline;gap:6px;font:700 10px/1.2 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.1em;color:var(--text-soft,#6E6B62);white-space:nowrap}
.gd-field>span:first-child b{font:600 11.5px/1.2 var(--font-body,"PingFang SC",sans-serif);letter-spacing:.04em;color:var(--text-2,#2E353B)}
.gd-field>span:first-child code{font:500 9.5px/1.2 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:0;color:#9A7A70}
.gd-range{display:flex;align-items:center;gap:8px;height:36px;padding:0 2px;min-width:0}
.gd-range [data-ds-bs]{flex:1;min-width:0}
.gd [data-ds-bs] .form-range{margin:0}
.gd-out{flex:none;display:inline-grid;place-items:center;min-width:30px;height:28px;padding:0 6px;border:1px solid var(--ink,#14181C);border-radius:6px;background:var(--paper,#F4F0E7);font:700 13px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);color:var(--ink,#14181C)}
.gd-range i{flex:none;font-style:normal;font-size:11.5px;color:var(--text-soft,#6E6B62)}
.gd-group{display:flex;flex-direction:column;gap:6px;margin-top:16px;min-width:0}
.gd-opts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.gd-opt{display:block;width:100%;height:38px;padding:0;border:0;border-radius:8px;background:none;color:var(--ink,#14181C);font:600 12.5px/1 var(--font-body,"PingFang SC",sans-serif);text-align:center}
.gd-opt>span{display:flex;align-items:center;justify-content:center;gap:5px;width:100%;height:100%;padding:0 6px;border:1px solid rgba(20,24,28,.32);border-radius:8px;background:#FFFEFB;color:var(--ink,#14181C);white-space:nowrap;transition:background-color .16s,border-color .16s,color .16s,transform .16s var(--ease,cubic-bezier(.2,.8,.2,1))}
.gd-opt:hover>span{border-color:var(--ink,#14181C)}
.gd-opt:active>span{transform:scale(.975)}
.gd-opt>span.gd-opt-on{border-color:var(--ink,#14181C);background:var(--ink,#14181C);color:var(--paper,#F4F0E7)}
.gd-opt>span.gd-opt-on svg{color:#FF9C7A}
.gd-note{margin-top:16px}
.gd-consent{display:flex;align-items:center;gap:8px;margin-top:14px}
.gd-consent [data-ds-bs]{flex:1;min-width:0}
.gd-consent code{margin-left:auto;font:500 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);color:#9A7A70;white-space:nowrap}
.gd-config{justify-content:space-between}
.gd-cf{display:flex;gap:8px;align-items:flex-start;padding-top:12px;border-top:1px dashed var(--border,rgba(20,24,28,.22));font:400 11px/1.55 var(--font-body,"PingFang SC",sans-serif);color:var(--text-soft,#6E6B62)}
.gd-cf i{flex:none;width:6px;height:6px;margin-top:5px;background:var(--ink,#14181C)}
.gd-cf code{font:600 10.5px/1.4 var(--font-mono,"Cascadia Mono",Consolas,monospace);color:var(--ink,#14181C)}
.gd-brief{justify-content:flex-start;background:#FFFEFB}
.gd-brief-top{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:11px;border-bottom:1px solid var(--border,rgba(20,24,28,.14))}
.gd-brief-kicker{font:600 10.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.14em;color:var(--text-soft,#6E6B62);white-space:nowrap}
.gd-live{display:inline-flex;align-items:center;gap:6px;font:700 10px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.08em;color:var(--accent,#E8451C);white-space:nowrap}
.gd-live i{flex:none;width:7px;height:7px;border-radius:50%;background:var(--accent,#E8451C);box-shadow:0 0 0 3px rgba(232,69,28,.16)}
.gd-brief-main{margin-top:14px}
.gd-brief-lab{font:700 10px/1.2 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.14em;color:var(--text-soft,#6E6B62)}
.gd-brief-big{display:block;margin-top:5px;font:800 30px/1.1 var(--font-display,"Bahnschrift","PingFang SC",sans-serif);letter-spacing:-.02em;color:var(--ink,#14181C)}
.gd-facts{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin-top:14px}
.gd-fact{min-width:0;padding:11px 12px;border:1px solid var(--border,rgba(20,24,28,.16));border-radius:9px;background:var(--paper,#F4F0E7)}
.gd-fact small{display:block;font:700 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.1em;color:var(--text-soft,#6E6B62)}
.gd-fact b{display:block;margin-top:5px;font:700 14px/1.25 var(--font-body,"PingFang SC",sans-serif);color:var(--ink,#14181C);white-space:nowrap}
.gd-fact b span[data-ds-bind]{font-family:var(--font-mono,"Cascadia Mono",Consolas,monospace);font-size:15px}
.gd-perf{position:relative;flex:none;height:1px;margin:18px -20px 10px;border-top:1px dashed rgba(20,24,28,.3)}
.gd-perf::before,.gd-perf::after{content:"";position:absolute;top:-7px;width:14px;height:14px;border-radius:50%;background:var(--paper,#F4F0E7)}
.gd-perf::before{left:-8px}
.gd-perf::after{right:-8px}
.gd-rows{display:flex;flex-direction:column}
.gd-r{display:flex;align-items:baseline;gap:10px;padding:9px 0;border-bottom:1px dashed rgba(20,24,28,.14);font:500 12.5px/1.45 var(--font-body,"PingFang SC",sans-serif)}
.gd-r:last-child{border-bottom:0}
.gd-r small{flex:none;width:52px;font:700 9.5px/1.6 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.1em;color:var(--text-soft,#6E6B62)}
.gd-r b{flex:1;min-width:0;font-weight:700;color:var(--ink,#14181C);overflow-wrap:anywhere}
.gd-tbd{font-weight:500;color:var(--text-soft,#6E6B62)}
.gd-advice{margin-top:14px;padding:12px 13px;border-left:3px solid var(--accent,#E8451C);border-radius:0 8px 8px 0;background:var(--paper,#F4F0E7);font:400 12px/1.6 var(--font-body,"PingFang SC",sans-serif);color:var(--text-2,#2E353B)}
.gd-advice span[data-ds-if]{display:flex;gap:7px;align-items:flex-start}
.gd-advice svg{flex:none;margin-top:4px;color:var(--accent,#E8451C)}
.gd-handoff{display:flex;align-items:center;gap:9px;margin-top:auto;padding:10px 11px;border:1px dashed var(--border,rgba(20,24,28,.32));border-radius:8px;font:600 11px/1.4 var(--font-body,"PingFang SC",sans-serif);color:var(--text-2,#2E353B)}
.gd-handoff i{flex:none;font:700 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);font-style:normal;letter-spacing:.08em;color:var(--accent,#E8451C);white-space:nowrap}
.gd-rail{border-color:var(--ink,#14181C);background:var(--ink,#14181C);color:var(--paper,#F4F0E7);box-shadow:5px 5px 0 var(--accent,#E8451C)}
.gd-rail .gd-kicker{color:#FF9C7A}
.gd-rail .gd-kicker i{background:#FF9C7A}
.gd-rail h2{margin-top:9px;font:800 23px/1.22 var(--font-display,"Bahnschrift","PingFang SC",sans-serif);letter-spacing:-.01em;color:var(--paper,#F4F0E7)}
.gd-rail>p{margin-top:9px;font:400 12.5px/1.72 var(--font-body,"PingFang SC",sans-serif);color:rgba(244,240,231,.72)}
.gd-binds{margin-top:14px;padding-top:13px;border-top:1px solid rgba(244,240,231,.16);display:flex;flex-direction:column;gap:11px}
.gd-binds li{display:flex;gap:9px;align-items:flex-start}
.gd-binds li>i{flex:none;font:700 9.5px/1.7 var(--font-mono,"Cascadia Mono",Consolas,monospace);font-style:normal;letter-spacing:.08em;color:#FF9C7A}
.gd-binds b{display:block;font:700 12px/1.35 var(--font-body,"PingFang SC",sans-serif);color:var(--paper,#F4F0E7)}
.gd-binds span{display:block;margin-top:1px;font:500 10.5px/1.5 var(--font-mono,"Cascadia Mono",Consolas,monospace);color:rgba(244,240,231,.6);overflow-wrap:anywhere}
.gd-acts{margin-top:auto;padding-top:14px;display:flex;flex-direction:column;gap:12px}
.gd-act{display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.gd-act-tag{display:inline-flex;align-items:center;gap:6px;font:700 9.5px/1 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.14em;color:#FF9C7A}
.gd-act small{font:500 10px/1.45 var(--font-mono,"Cascadia Mono",Consolas,monospace);color:rgba(244,240,231,.56)}
.gd-rule{height:1px;background:rgba(244,240,231,.16)}
.gd-rail :focus-visible{outline-color:#FF9C7A}
.gd-b-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:11px 0 12px;font:500 10.5px/1.4 var(--font-mono,"Cascadia Mono",Consolas,monospace);letter-spacing:.04em;color:var(--text-soft,#6E6B62)}
.gd-b-foot b{font-weight:700;color:var(--text-2,#2E353B)}
/* —— 手机视口（390px 入口）：同源响应式降级，桌面 1440 画布保持原样 —— */
@media (max-width:760px){
.gd{width:100%;max-width:100%;height:auto;min-height:100vh;margin:0}
.gd-head{height:auto;min-height:56px;padding:10px 16px;flex-wrap:wrap;gap:8px 10px}
.gd-brand-en{display:none}
.gd-crumb{margin-left:0;padding-left:0;border-left:0;font-size:11.5px}
.gd-steps{width:100%;margin-left:0;flex-wrap:wrap;gap:6px}
.gd-step{height:28px;padding:0 9px 0 4px;gap:6px;font-size:11px}
.gd-step i{width:18px;height:18px;font-size:8.5px}
.gd-step-sep{display:none}
.gd-main{padding:14px 16px 0}
.gd-intro{display:flex;flex-direction:column;align-items:stretch;gap:14px;padding-bottom:14px}
.gd-h1{font-size:32px}
.gd-lede{font-size:13px}
.gd-how li{padding:8px 12px}
.gd-how li>div{min-width:0}
.gd-how b{flex-wrap:wrap;gap:4px 7px}
.gd-how b em{white-space:normal}
.gd-panels{display:flex;flex-direction:column;gap:14px}
.gd-panel{box-shadow:3px 3px 0 var(--paper-2,#EAE4D7)}
.gd-ph{flex-wrap:wrap;gap:8px 10px;padding:12px 12px 10px}
.gd-ph-t{flex:1 1 auto;min-width:120px}
.gd-code{font-size:9.5px}
.gd-stage{margin:10px 12px 0;padding:12px;gap:10px}
.gd-cap{white-space:normal;flex-wrap:wrap}
.gd-grid2{grid-template-columns:minmax(0,1fr);gap:12px}
.gd-pf{padding:10px 12px;flex-wrap:wrap}
.gd-next{flex-direction:column;align-items:stretch;gap:10px;margin:12px 16px 16px;padding:12px 14px;box-shadow:3px 3px 0 var(--paper-2,#EAE4D7)}
.gd-next-cta{align-items:flex-start}
.gd-b-main{padding:14px 16px 0}
.gd-b-intro{flex-direction:column;align-items:flex-start;gap:10px;padding-bottom:12px}
.gd-h1-b{font-size:28px}
.gd-b-intro .gd-lede{font-size:12.5px}
.gd-route{flex-wrap:wrap;gap:6px;padding-bottom:0}
.gd-route span{height:28px;padding:0 9px;font-size:11px}
.gd-b-grid{display:flex;flex-direction:column;gap:14px}
.gd-card{padding:14px 12px;box-shadow:3px 3px 0 var(--paper-2,#EAE4D7)}
.gd-ch{gap:8px;margin-bottom:12px;padding-bottom:10px}
.gd-ch h2{font-size:17px;min-width:0}
.gd-mini{height:28px;padding:0 10px;font-size:11px}
.gd-fields{grid-template-columns:minmax(0,1fr);gap:12px}
.gd-field>span:first-child{flex-wrap:wrap;white-space:normal;gap:4px 6px}
.gd-range{height:34px}
.gd-opts{gap:6px}
.gd-opt{height:36px}
.gd-opt>span{padding:0 4px;font-size:11.5px}
.gd-note{margin-top:12px}
.gd-consent{flex-wrap:wrap;gap:8px}
.gd-consent [data-ds-bs]{flex:1 1 100%}
.gd-consent code{margin-left:0}
.gd-brief-big{font-size:26px}
.gd-facts{gap:8px}
.gd-fact{padding:9px 10px}
.gd-fact b{white-space:normal;overflow-wrap:anywhere}
.gd-r small{width:44px}
.gd-rail h2{font-size:21px}
.gd-b-foot{flex-direction:column;align-items:flex-start;gap:6px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition-duration:.01ms!important;animation-duration:.01ms!important}}
`.replace(/\n+/g, '').trim();

/* ------------------------------------------------------------------ 页眉 / 选项片段 */
function head(tag: 'a' | 'b', active: 1 | 2, crumb: string): string {
  const p = `lp-kit-${tag}`;
  const step = (no: string, label: string, on: boolean, goal = false) =>
    `<span class="gd-step${on ? ' is-on' : ''}${goal ? ' is-goal' : ''}"${on ? ' aria-current="step"' : ''}><i>${no}</i>${label}</span>`;
  return `<header class="gd-head" data-ds-id="${p}-head">` +
    `<div class="gd-brand" data-ds-id="${p}-brand">${MARK}<span class="gd-brand-cn">墨线</span><span class="gd-brand-en">INKLINE ROBOTICS</span></div>` +
    `<span class="gd-crumb" data-ds-id="${p}-crumb">组件实战<i>/</i>${crumb}</span>` +
    `<nav class="gd-steps" aria-label="学习进度" data-ds-id="${p}-steps">${step('01', '认识组件', active === 1)}<i class="gd-step-sep"></i>${step('02', '业务实战', active === 2)}<i class="gd-step-sep"></i>${step('03', '预约演示', false, true)}</nav>` +
    `</header>`;
}

/** 双态选项按钮：选中态与未选态都来自同一条数据判断，静态 hidden 与初始 lead.* 对齐。 */
function opt(id: string, path: string, value: string, on: boolean): string {
  return `<button type="button" class="gd-opt" data-ds-id="${id}">` +
    `<span class="gd-opt-on"${on ? '' : ' hidden'} data-ds-if="${path} == ${value}">${CHECK}${value}</span>` +
    `<span${on ? ' hidden' : ''} data-ds-if="${path} != ${value}">${value}</span>` +
    `</button>`;
}

/* ------------------------------------------------------------------ 画布 01 · 认识组件（A） */
function frameA(): string {
  return `<style>${GUIDE_CSS}</style>\n` +
    `<div class="gd gd-a" data-ds-id="lp-kit-a-root">` +
    head('a', 1, '01 认识组件') +
    `<main class="gd-main" data-ds-id="lp-kit-a-main">` +
    `<section class="gd-intro" data-ds-id="lp-kit-a-intro">` +
    `<div data-ds-id="lp-kit-a-copy">` +
    `<p class="gd-eyebrow"><i></i>COMPONENT FIELD GUIDE · 01 / 02</p>` +
    `<h1 class="gd-h1" data-ds-id="lp-kit-a-title">先认识组件，<br>再<em>改造</em>它。</h1>` +
    `<p class="gd-lede" data-ds-id="lp-kit-a-lede">下面两套都是真实控件：<b>shadcn/ui</b> 是可改的设计适配，<b>Bootstrap</b> 直接运行官方 CSS。每一枚按钮、输入框都是主组件的实例，不是截图。</p>` +
    `</div>` +
    `<ol class="gd-how" data-ds-id="lp-kit-a-how" aria-label="三步上手">` +
    `<li data-ds-id="lp-kit-a-how1"><i>01</i><div><b>定位<em>资源 → 组件</em></b><span>在库列表选 shadcn/ui 或 Bootstrap，再点选画布里的同款实例。</span></div></li>` +
    `<li data-ds-id="lp-kit-a-how2"><i>02</i><div><b>修改参数<em>Playground</em></b><span>改文字、变体或状态；点「应用覆盖」应用到选中实例，或「编辑主组件 → 保存」更新全部实例。</span></div></li>` +
    `<li data-ds-id="lp-kit-a-how3"><i>03</i><div><b>核对<em>回到画布</em></b><span>实例保留自己的参数覆盖；主组件保存后，所有同款实例同步。</span></div></li>` +
    `</ol>` +
    `</section>` +
    `<section class="gd-panels" data-ds-id="lp-kit-a-panels" aria-label="两套组件实例对照">` +
    `<article class="gd-panel" data-ds-id="lp-kit-a-panel-shadcn">` +
    `<header class="gd-ph"><span class="gd-tag">A</span><div class="gd-ph-t"><h2>shadcn/ui</h2><p>设计适配 · 可编辑 HTML / CSS，无官方运行时</p></div><code class="gd-code">kit-shadcn-*</code></header>` +
    `<div class="gd-stage" data-ds-id="lp-kit-a-stage-shadcn">` +
    `<div class="gd-row" data-ds-id="lp-kit-a-s-btn"><span class="gd-cap">按钮 BUTTON <em>默认 / 次要 / 禁用</em></span><div class="gd-ctrls">` +
    kit('kit-shadcn-button', 'lp-kit-a-btn-default', { text: '预约演示' }) +
    kit('kit-shadcn-button', 'lp-kit-a-btn-secondary', { text: '了解方案' }, '次要') +
    kit('kit-shadcn-button', 'lp-kit-a-btn-disabled', { text: '已提交' }, '', '禁用') +
    `</div></div>` +
    `<div class="gd-grid2">` +
    `<div class="gd-cell"><span class="gd-cap">输入框 <em>kit-shadcn-input</em></span>${kit('kit-shadcn-input', 'lp-kit-a-input', { text: '请输入公司名称' })}</div>` +
    `<div class="gd-cell"><span class="gd-cap">选择器 <em>kit-shadcn-select</em></span>${kit('kit-shadcn-select', 'lp-kit-a-select', { text: '按时间排序', slot: '按名称排序' })}</div>` +
    `<div class="gd-cell"><span class="gd-cap">复选框 <em>kit-shadcn-check</em></span>${kit('kit-shadcn-check', 'lp-kit-a-check', { text: '接收演示通知' })}</div>` +
    `<div class="gd-cell"><span class="gd-cap">内容卡片 <em>kit-shadcn-card</em></span>${kit('kit-shadcn-card', 'lp-kit-a-card', { text: '最近更新', slot: '所有内容已同步' })}</div>` +
    `</div></div>` +
    `<p class="gd-pf"><i></i><span>在「资源 → 组件」选中 shadcn/ui：按钮切「次要」变体或「禁用」状态；输入框、选择器改 <code>text</code> 参数；点「应用覆盖」只改选中实例。</span></p>` +
    `</article>` +
    `<article class="gd-panel" data-ds-id="lp-kit-a-panel-bootstrap">` +
    `<header class="gd-ph"><span class="gd-tag gd-tag-b">B</span><div class="gd-ph-t"><h2>Bootstrap</h2><p>官方 CSS · 真实 .btn / .form-control，无 JS 插件</p></div><code class="gd-code">kit-bootstrap-*</code></header>` +
    `<div class="gd-stage" data-ds-id="lp-kit-a-stage-bootstrap">` +
    `<div class="gd-row" data-ds-id="lp-kit-a-s-btn2"><span class="gd-cap">按钮 BUTTON <em>默认 / 次要 / 禁用</em></span><div class="gd-ctrls">` +
    kit('kit-bootstrap-button', 'lp-kit-a-bbtn-default', { text: '提交预约' }) +
    kit('kit-bootstrap-button', 'lp-kit-a-bbtn-secondary', { text: '返回修改' }, '次要') +
    kit('kit-bootstrap-button', 'lp-kit-a-bbtn-disabled', { text: '已约满' }, '', '禁用') +
    `</div></div>` +
    `<div class="gd-grid2">` +
    `<div class="gd-cell"><span class="gd-cap">输入框 <em>form-control</em></span>${kit('kit-bootstrap-input', 'lp-kit-a-binput', { text: '请输入公司名称' })}</div>` +
    `<div class="gd-cell"><span class="gd-cap">选择器 <em>form-select</em></span>${kit('kit-bootstrap-select', 'lp-kit-a-bselect', { text: '按时间排序', slot: '按名称排序' })}</div>` +
    `<div class="gd-cell"><span class="gd-cap">开关 <em>form-switch</em></span>${kit('kit-bootstrap-check', 'lp-kit-a-bcheck', { text: '接收演示通知' })}</div>` +
    `<div class="gd-cell"><span class="gd-cap">滑块 <em>form-range</em></span>${kit('kit-bootstrap-range', 'lp-kit-a-brange', { number: '45' })}</div>` +
    `</div></div>` +
    `<p class="gd-pf"><i></i><span>Bootstrap 5 官方离线样式表按 <code>@scope</code> 局部注入：按钮、焦点与禁用沿用官方；「次要」即 <code>btn-outline-primary</code>，改参数会重新渲染真实控件。</span></p>` +
    `</article>` +
    `</section>` +
    `</main>` +
    `<footer class="gd-next" data-ds-id="lp-kit-a-next">` +
    `<div class="gd-next-copy"><span class="gd-kicker"><i></i>NEXT · 02 业务实战</span>` +
    `<p>看懂了就上手：把按钮和表单放进一场<b>客户咨询</b>——选机型、时段与演示时长，预览摘要实时刷新，再带着资料去预约。</p></div>` +
    `<div class="gd-next-cta"><span class="gd-next-note">当前实例 · kit-shadcn-button</span>${kit('kit-shadcn-button', 'lp-kit-next', { text: '进入 02 业务实战 →' })}</div>` +
    `</footer>` +
    `</div>`;
}

/* ------------------------------------------------------------------ 页面级绑定：把 lead.* 挂到真实组件的原生控件上 */
/** kit() 只负责组件实例；这里把 data-ds-bind 写到实例内的原生 input / select 上，
 * 让 shadcn/ui 输入框、Bootstrap 滑块与开关在预览里直接双向写入 lead.* 演示数据。 */
function bound(html: string, binding: string, label?: string): string {
  let done = false;
  const out = html.replace(/<(input|select|textarea)(?=[\s>])([^>]*)>/, (_all, tag: string, attrs: string) => {
    let next = attrs;
    if (label) next = next.replace(/\saria-label="[^"]*"/, ` aria-label="${label}"`);
    next = next.replace(/\sdata-ds-bind="[^"]*"/, '') + ` data-ds-bind="${binding}"`;
    done = true;
    return `<${tag}${next}>`;
  });
  if (!done) throw Error('组件缺少可绑定的原生控件：' + binding);
  return out;
}

/* ------------------------------------------------------------------ 画布 02 · 业务实战（B） */
function frameB(): string {
  return `<style>${GUIDE_CSS}</style>\n` +
    `<div class="gd gd-b" data-ds-id="lp-kit-b-root">` +
    head('b', 2, '02 业务实战') +
    `<main class="gd-b-main" data-ds-id="lp-kit-b-main">` +
    `<section class="gd-b-intro" data-ds-id="lp-kit-b-intro">` +
    `<div>` +
    `<p class="gd-eyebrow"><i></i>COMPONENT FIELD GUIDE · 02 / 02</p>` +
    `<h1 class="gd-h1-b" data-ds-id="lp-kit-b-title">把组件，放进一场<em>客户咨询</em>。</h1>` +
    `<p class="gd-lede" data-ds-id="lp-kit-b-lede">左侧改一项，中间摘要就变一项——shadcn/ui 输入框、Bootstrap 滑块与开关，以及选项按钮都绑定了演示数据；点右侧按钮，已填内容会带入官网的真实预约表单。</p>` +
    `</div>` +
    `<div class="gd-route" data-ds-id="lp-kit-b-route" aria-label="本页路径"><span><i>01</i>配置咨询</span><b>→</b><span><i>02</i>实时预览</span><b>→</b><span class="is-goal"><i>03</i>真实预约</span></div>` +
    `</section>` +
    `<section class="gd-b-grid" data-ds-id="lp-kit-b-grid" aria-label="客户咨询配置与预览">` +
    `<div class="gd-card gd-config" data-ds-id="lp-kit-b-config">` +
    `<header class="gd-ch"><span class="gd-num">01</span><h2>配置客户咨询</h2><button type="button" class="gd-mini" data-ds-id="lp-kit-sample">填入示例</button></header>` +
    `<div class="gd-fields">` +
    `<label class="gd-field"><span><b>联系人</b><code>lead.name</code></span>${bound(kit('kit-shadcn-input', 'lp-kit-name', { text: '如：陈工' }), 'lead.name', '联系人')}</label>` +
    `<label class="gd-field"><span><b>联系电话</b><code>lead.phone</code></span>${bound(kit('kit-shadcn-input', 'lp-kit-phone', { text: '手机或座机' }), 'lead.phone', '联系电话')}</label>` +
    `<label class="gd-field"><span><b>公司</b><code>lead.company</code></span>${bound(kit('kit-shadcn-input', 'lp-kit-company', { text: '如：苏州明启精密' }), 'lead.company', '公司')}</label>` +
    `<label class="gd-field"><span><b>期望演示时长</b><code>lead.minutes</code></span><span class="gd-range">${bound(kit('kit-bootstrap-range', 'lp-kit-minutes', { number: '45' }), 'lead.minutes', '期望演示时长')}<output class="gd-out" data-ds-bind="lead.minutes">45</output><i>分钟</i></span></label>` +
    `</div>` +
    `<div class="gd-group"><span class="gd-cap">意向机型 <em>lead.interest</em></span><div class="gd-opts" role="group" aria-label="意向机型">` +
    opt('lp-kit-interest-std', 'lead.interest', 'M1 标准版', true) +
    opt('lp-kit-interest-long', 'lead.interest', 'M1-L 长臂版', false) +
    opt('lp-kit-interest-tbd', 'lead.interest', '尚未确定', false) +
    `</div></div>` +
    `<div class="gd-group"><span class="gd-cap">演示时段 <em>lead.slot</em></span><div class="gd-opts" role="group" aria-label="演示时段">` +
    opt('lp-kit-slot-wed', 'lead.slot', '周三 10:00', true) +
    opt('lp-kit-slot-thu', 'lead.slot', '周四 14:00', false) +
    opt('lp-kit-slot-fri', 'lead.slot', '周五 10:00', false) +
    `</div></div>` +
    `<label class="gd-field gd-note"><span><b>项目需求（选填）</b><code>lead.note</code></span>${bound(kit('kit-shadcn-input', 'lp-kit-note', { text: '如：3C 装配上下料，节拍要求 3 s' }), 'lead.note', '项目需求')}</label>` +
    `<div class="gd-consent">${bound(kit('kit-bootstrap-check', 'lp-kit-consent', { text: '同意顾问回访，仅用于本次演示安排（演示数据）' }), 'lead.consent')}<code>lead.consent</code></div>` +
    `<p class="gd-cf"><i></i><span>改动即时写入当前预览会话的 <code>lead.*</code> 演示数据；shadcn/ui 输入框与 Bootstrap 滑块、开关都是真实组件实例，不会上传或外发。</span></p>` +
    `</div>` +
    `<div class="gd-card gd-brief" data-ds-id="lp-kit-b-preview" aria-label="客户咨询实时预览">` +
    `<div class="gd-brief-top"><span class="gd-brief-kicker">LIVE BRIEF · 实时预览</span><span class="gd-live"><i></i>绑定演示数据</span></div>` +
    `<div class="gd-brief-main"><span class="gd-brief-lab">意向机型</span><b class="gd-brief-big" data-ds-bind="lead.interest">M1 标准版</b></div>` +
    `<div class="gd-facts">` +
    `<div class="gd-fact"><small>演示时段</small><b data-ds-bind="lead.slot">周三 10:00</b></div>` +
    `<div class="gd-fact"><small>期望时长</small><b><span data-ds-bind="lead.minutes">45</span> 分钟</b></div>` +
    `</div>` +
    `<div class="gd-perf" aria-hidden="true"></div>` +
    `<div class="gd-rows">` +
    `<div class="gd-r"><small>联系人</small><b><span hidden data-ds-if="lead.name" data-ds-bind="lead.name">陈工（示例）</span><span class="gd-tbd" data-ds-if="!lead.name">待填写</span></b></div>` +
    `<div class="gd-r"><small>公司</small><b><span hidden data-ds-if="lead.company" data-ds-bind="lead.company">苏州明启精密（示例）</span><span class="gd-tbd" data-ds-if="!lead.company">待填写</span></b></div>` +
    `<div class="gd-r"><small>电话</small><b><span hidden data-ds-if="lead.phone" data-ds-bind="lead.phone">138 0000 1234（示例）</span><span class="gd-tbd" data-ds-if="!lead.phone">待填写</span></b></div>` +
    `<div class="gd-r"><small>需求</small><b><span hidden data-ds-if="lead.note" data-ds-bind="lead.note">3C 装配上下料，节拍要求 3 s</span><span class="gd-tbd" data-ds-if="!lead.note">未填写，预约时可直接补</span></b></div>` +
    `<div class="gd-r"><small>回访</small><b><span hidden data-ds-if="lead.consent">已同意回访</span><span class="gd-tbd" data-ds-if="!lead.consent">未同意，仅安排本次演示</span></b></div>` +
    `</div>` +
    `<p class="gd-advice">` +
    `<span data-ds-if="lead.interest == M1 标准版">${CHECK}建议演示重点：12 kg 负载 / 1,300 mm 臂展，适合 3C 装配与上下料节拍验证。</span>` +
    `<span hidden data-ds-if="lead.interest == M1-L 长臂版">${CHECK}建议演示重点：8 kg 负载 / 1,800 mm 臂展，适合大件搬运、码垛与长距离取放。</span>` +
    `<span hidden data-ds-if="lead.interest == 尚未确定">${CHECK}先看工序：工程师会按工件、节拍与场地，现场对比 M1 与 M1-L 后再选型。</span>` +
    `</p>` +
    `<p class="gd-handoff"><i>带入预约</i><span>姓名 · 公司 · 电话 · 机型 · 时段 · 需求 · 回访许可</span></p>` +
    `</div>` +
    `<aside class="gd-card gd-rail" data-ds-id="lp-kit-b-rail" aria-label="下一步">` +
    `<span class="gd-kicker"><i></i>NEXT STEP · 下一步</span>` +
    `<h2>带着资料，去预约。</h2>` +
    `<p>下方按钮打开官网真实预约表单；写进演示数据的姓名、公司、电话、机型、时段、需求与回访许可，会原样出现在表单里。</p>` +
    `<ul class="gd-binds" data-ds-id="lp-kit-b-binds">` +
    `<li><i>01</i><div><b>输入框 · 双向绑定</b><span>data-ds-bind → lead.name / company / phone / note</span></div></li>` +
    `<li><i>02</i><div><b>选项按钮 · 写入数据</b><span>点击改写 lead.interest / lead.slot</span></div></li>` +
    `<li><i>03</i><div><b>滑块与开关 · 实时反映</b><span>lead.minutes / lead.consent</span></div></li>` +
    `</ul>` +
    `<div class="gd-acts">` +
    `<div class="gd-act"><span class="gd-act-tag">REAL BOOKING · 真实预约</span>${kit('kit-bootstrap-button', 'lp-kit-try', { text: '带资料去预约 →' })}<small>kit-bootstrap-button · Bootstrap 官方 CSS 真实运行</small></div>` +
    `<div class="gd-rule"></div>` +
    `<div class="gd-act">${kit('kit-shadcn-button', 'lp-kit-prev', { text: '← 返回 01 认识组件' }, '次要')}<small>kit-shadcn-button ·「次要」变体 · 返回实例对照</small></div>` +
    `</div>` +
    `</aside>` +
    `</section>` +
    `<footer class="gd-b-foot" data-ds-id="lp-kit-b-foot"><span><b>演示数据</b> · 所有填写只保存在当前预览会话，不连接后端、不上传。</span><span>墨线 INKLINE · 组件实战 02 / 02</span></footer>` +
    `</main>` +
    `</div>`;
}

/* ------------------------------------------------------------------ 交互（全部使用页面内真实 data-ds-id） */
const setOnB = (id: string, elementId: string, value: string): Link =>
  ({ id, from: FRAME_B, elementId, trigger: 'click', action: 'set', to: '', transition: 'none', duration: 0, value });

const LINKS: Link[] = [
  /* 固定交互：A → B（真实 kit-shadcn-button 实例）、B → A、B → 真实预约、业务首页 → A */
  { id: 'lp-kit-next', from: FRAME_A, elementId: 'lp-kit-next', trigger: 'click', action: 'navigate', to: FRAME_B, transition: 'fade', duration: 260 },
  { id: 'lp-kit-prev', from: FRAME_B, elementId: 'lp-kit-prev', trigger: 'click', action: 'navigate', to: FRAME_A, transition: 'fade', duration: 240 },
  { id: 'lp-kit-try', from: FRAME_B, elementId: 'lp-kit-try', trigger: 'click', action: 'navigate', to: 'lp-book', transition: 'fade', duration: 260 },
  { id: 'lp-learn', from: 'lp-home', elementId: 'lp-learn', trigger: 'click', action: 'navigate', to: FRAME_A, transition: 'fade', duration: 260 },

  /* 意向机型：三个选项写入 lead.interest，与 lp-book 的「意向机型」下拉共用字段 */
  setOnB('lp-l-kit-interest-std', 'lp-kit-interest-std', 'lead.interest = M1 标准版'),
  setOnB('lp-l-kit-interest-long', 'lp-kit-interest-long', 'lead.interest = M1-L 长臂版'),
  setOnB('lp-l-kit-interest-tbd', 'lp-kit-interest-tbd', 'lead.interest = 尚未确定'),

  /* 演示时段：写入 lead.slot，与 lp-book 的时段选择共用字段 */
  setOnB('lp-l-kit-slot-wed', 'lp-kit-slot-wed', 'lead.slot = 周三 10:00'),
  setOnB('lp-l-kit-slot-thu', 'lp-kit-slot-thu', 'lead.slot = 周四 14:00'),
  setOnB('lp-l-kit-slot-fri', 'lp-kit-slot-fri', 'lead.slot = 周五 10:00'),

  /* 「填入示例」：一次写入整份演示资料，预览、建议与真实预约表单同步读取 */
  setOnB('lp-l-kit-sample-name', 'lp-kit-sample', 'lead.name = 陈工'),
  setOnB('lp-l-kit-sample-company', 'lp-kit-sample', 'lead.company = 苏州明启精密'),
  setOnB('lp-l-kit-sample-phone', 'lp-kit-sample', 'lead.phone = 138 0000 1234'),
  setOnB('lp-l-kit-sample-interest', 'lp-kit-sample', 'lead.interest = M1-L 长臂版'),
  setOnB('lp-l-kit-sample-slot', 'lp-kit-sample', 'lead.slot = 周四 14:00'),
  setOnB('lp-l-kit-sample-minutes', 'lp-kit-sample', 'lead.minutes = 60'),
  setOnB('lp-l-kit-sample-note', 'lp-kit-sample', 'lead.note = 3C 装配上下料，节拍要求 3 s'),
  setOnB('lp-l-kit-sample-consent', 'lp-kit-sample', 'lead.consent = true'),
];

/* ------------------------------------------------------------------ 命名流程 */
const KIT_FLOW: Flow = {
  id: FLOW_ID,
  name: '组件实战 · 认识组件到业务预约',
  start: FRAME_A,
  device: 'desktop',
  description: '先在 01 认识组件页对照 shadcn/ui 与 Bootstrap 的真实实例，点「进入 02 业务实战」后配置客户咨询：填联系人、选机型与时段、拖动演示时长并观察实时摘要刷新；再点「带资料去预约」带着已填资料进入官网真实预约表单，或随时返回 01 继续对照。',
};

/* ------------------------------------------------------------------ 画板标注（分区、批注、箭头、色板） */
const ITEMS: Item[] = [
  { id: 'lp-kgi-title', kind: 'text', x: 0, y: -336, width: 640, height: 96, text: '组件实战 · 官网', color: '#14181C' },
  { id: 'lp-kgi-pal', kind: 'palette', x: 760, y: -304, width: 640, height: 32, text: '#F4F0E7 #FBF9F4 #EAE4D7 #E8451C #14181C #2E353B #6E6B62 #0D6EFD' },
  { id: 'lp-kgi-sec-a', kind: 'section', x: -64, y: 0, width: 1568, height: 1724, text: '01 认识组件 · 实例对照' },
  { id: 'lp-kgi-sec-b', kind: 'section', x: 1616, y: 0, width: 1704, height: 1724, text: '02 业务实战 · 客户咨询' },
  { id: 'lp-kgi-arrow', kind: 'arrow', x: 1660, y: 614, width: 112, height: 56, text: '→', color: '#E8451C', targetId: FRAME_B },
  { id: 'lp-kgi-note-a', kind: 'note', x: 0, y: 1156, width: 1440, height: 224, text: '同屏对照两套真实控件：按钮、输入框、开关与滑块都能直接操作。', targetId: 'lp-kgi-sec-a' },
  { id: 'lp-kgi-note-flow', kind: 'note', x: 0, y: 1428, width: 1440, height: 224, text: '学习路径：官网入口 → 认识组件 → 配置咨询 → 带资料预约，可随时返回。', targetId: 'lp-kgi-sec-a' },
  { id: 'lp-kgi-cm-b', kind: 'comment', x: 1816, y: 1156, width: 1440, height: 224, text: '填写咨询即写入演示数据，中间摘要实时刷新；可带资料去预约。', targetId: 'lp-kgi-sec-b' },
];

/* ------------------------------------------------------------------ 导出：追加教学画板、流程与交互 */
function ensureLead(p: Project): void {
  const data = p.data ?? (p.data = {});
  const current = data.lead;
  const lead = current && typeof current === 'object' && !Array.isArray(current) ? current as Record<string, unknown> : (data.lead = {} as Record<string, unknown>);
  for (const [key, value] of Object.entries(LEAD_DEFAULTS)) if (lead[key] === undefined) lead[key] = value;
}

/**
 * 向工程追加独立画板「组件实战 · 官网」：两张 1440×900 可编辑画布 lp-kit-a / lp-kit-b、
 * 命名流程 lp-flow-kits 与跳转（lp-kit-next / lp-kit-prev / lp-kit-try / lp-learn）。
 * 组件定义与 Bootstrap 官方样式由主控在之后统一调用 registerKits(p) 注入。
 */
export function addLandingGuide(p: Project): void {
  ensureLead(p);
  if (!p.boards.some(board => board.id === BOARD_ID)) {
    const board: Board = {
      id: BOARD_ID,
      name: '组件实战 · 官网',
      background: '#EDE7DB',
      libraries: ['shadcn/ui', 'Bootstrap'],
      frames: [
        { id: FRAME_A, name: '07 认识组件 · 实例对照', x: 0, y: 192, width: 1440, height: 900, html: frameA(), sectionId: 'lp-kgi-sec-a' },
        { id: FRAME_B, name: '08 业务实战 · 客户咨询', x: 1816, y: 192, width: 1440, height: 900, html: frameB(), sectionId: 'lp-kgi-sec-b' },
      ],
      items: ITEMS.map(item => ({ ...item })),
    };
    p.boards = [...p.boards, board];
  }
  // 只做不可变追加：landingDemo() 直接复用了模块级 links / flows 数组，原地 push 会污染后续调用。
  if (!p.flows.some(flow => flow.id === FLOW_ID)) p.flows = [...p.flows, { ...KIT_FLOW }];
  const hasHome = framesOf(p).some(frame => frame.id === 'lp-home');
  // 业务首页可能在之前已被其他模块接好 lp-learn → A 的跳转（如内置组件接入的 lp-l-learn），
  // 这里按「来源 + 触发元素 + 目标」判重，避免同一次点击挂两条相同导航。
  const hasLearn = framesOf(p).some(frame => frame.id === FRAME_A) && p.links.some(link =>
    link.from === 'lp-home' && link.elementId === 'lp-learn' && link.action === 'navigate' && link.to === FRAME_A);
  const added = LINKS
    .filter(link => !(link.id === 'lp-learn' && (!hasHome || hasLearn)))
    .filter(link => !p.links.some(existing => existing.id === link.id))
    .map(link => ({ ...link }));
  if (added.length) p.links = [...p.links, ...added];
}

export default addLandingGuide;
