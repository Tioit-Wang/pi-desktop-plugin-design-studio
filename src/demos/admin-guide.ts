import type { Frame, Item, Link, Project } from '../model';
import { kit } from './kit';

/* ------------------------------------------------------------------ *
 * 澜图 · 组件实战（中台）
 * 独立学习画板：A 对比与选择（Ant Design / Element Plus 内置 HTML
 * 设计适配 vs Bootstrap 官方 CSS 子集）→ B 可操作业务练习。
 * 离线静态 HTML + CSS + 原创内联 SVG；不加载外链、脚本或官方运行时。
 * ------------------------------------------------------------------ */

const BOARD_ID = 'ad-board-kit';
const FRAME_A = 'ad-kit-a';
const FRAME_B = 'ad-kit-b';
const FLOW_ID = 'ad-flow-kits';
const B_PAGE = 'ad-kit-b';

type Step = 'a' | 'b';

const ICONS: Record<string, string> = {
  wave: '<path d="M3.5 14.5c3-6 6.5-6 9.5-.5s5.5 4.5 7.5 1"/><circle cx="17.5" cy="7" r="1.9" fill="currentColor" stroke="none"/>',
  check: '<path d="m5 12.6 4.2 4L19 7.2"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  spark: '<path d="M12 3.2l2.2 6.1 6.1 2.2-6.1 2.2L12 19.8l-2.2-6.1-6.1-2.2 6.1-2.2z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/>',
  shield: '<path d="M12 3 5 6v5c0 4.4 3 8.2 7 10 4-1.8 7-5.6 7-10V6Z"/><path d="m9 12 2.2 2.2L15 10"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 7.8h.01"/>',
  alert: '<path d="M12 4 21 20H3L12 4Z"/><path d="M12 10v4.5"/><path d="M12 17.4h.01"/>',
  bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15Z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>',
  bellOff: '<path d="M6 16.5V11a6 6 0 0 1 1.1-3.4"/><path d="M9 5.4A6 6 0 0 1 18 11v5.5l1.5 2h-11"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/><path d="m4 4 16 16"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M4.8 19.5c.8-3.3 3.4-5 7.2-5s6.4 1.7 7.2 5"/>',
  phone: '<path d="M7 3.8h3l1.4 3.6-2 1.5a11 11 0 0 0 5.2 5.2l1.5-2 3.6 1.4v3a1.8 1.8 0 0 1-2 1.8A15.6 15.6 0 0 1 5.2 5.8 1.8 1.8 0 0 1 7 3.8Z"/>',
  truck: '<path d="M3 6.5h11v10H3z"/><path d="M14 9.5h3.6l3 3v4H14z"/><circle cx="7.2" cy="18" r="1.7"/><circle cx="17" cy="18" r="1.7"/>',
  store: '<path d="M4 9.5 5.2 4.5h13.6L20 9.5"/><path d="M4 9.5h16v9.5H4z"/><path d="M9 19v-5h6v5"/>',
  bolt: '<path d="M13 3 5 13.5h5.5L10 21l8-10.5h-5.5Z"/>',
  reset: '<path d="M4 4v5h5"/><path d="M5.6 15.5A7.5 7.5 0 1 0 7 6.6L4 9"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
  sliders: '<path d="M4 7h8M17 7h3M4 17h3M12 17h8"/><circle cx="14.5" cy="7" r="2.2"/><circle cx="9.5" cy="17" r="2.2"/>',
};

const ic = (name: string, size = 16): string =>
  `<svg class="gk-i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ICONS.layers}</svg>`;

const doc = (title: string, css: string, body: string): string =>
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style></head><body>${body.replace(/>\s*\n\s*</g, '><').replace(/\n\s*/g, ' ')}</body></html>`;

/* ------------------------------------------------------------------ *
 * 公共外壳：冷白画布、靛蓝主色、蓝紫辅助
 * ------------------------------------------------------------------ */
const BASE_CSS = `
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%}
body{margin:0;font:13px/1.5 var(--font-sans,"Inter","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif);color:var(--ink,#111a33);background:var(--bg,#f2f5fb);-webkit-font-smoothing:antialiased}
[hidden]{display:none!important}
.gk{height:100vh;min-height:0;display:flex;flex-direction:column;color:var(--ink,#111a33);background:radial-gradient(1100px 460px at 78% -190px,#e6e9ff 0,transparent 62%),linear-gradient(180deg,#f5f7fd 0,var(--bg,#f2f5fb) 46%)}
.gk *,.gk *:before,.gk *:after{box-sizing:border-box}
.gk h1,.gk h2,.gk h3,.gk p,.gk ol,.gk ul,.gk dl,.gk dt,.gk dd{margin:0;padding:0}
.gk ol,.gk ul{list-style:none}
.gk :focus-visible{outline:2px solid var(--violet,#7c5cff);outline-offset:2px;border-radius:6px}
.gk-i{display:inline-block;vertical-align:middle;flex:none}
.gk-top{flex:none;height:62px;display:flex;align-items:center;gap:13px;padding:0 32px;border-bottom:1px solid var(--line,#e3e8f3);background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.8))}
.gk-brand{display:flex;align-items:center;gap:9px;min-width:0}
.gk-logo{display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:linear-gradient(135deg,#4f46e5,#7c5cff);color:#fff;box-shadow:0 8px 18px -8px rgba(79,70,229,.65);flex:none}
.gk-brand b{display:block;font-size:13.5px;font-weight:680;line-height:1.2;color:var(--ink,#111a33);white-space:nowrap}
.gk-brand small{display:block;margin-top:2px;font:600 8.5px/1.2 var(--font-mono,"JetBrains Mono","Cascadia Mono",monospace);letter-spacing:.13em;color:var(--muted,#6f7b96);white-space:nowrap}
.gk-tsep{width:1px;height:26px;background:var(--line,#e3e8f3);flex:none}
.gk-steps{display:flex;align-items:center;gap:8px;min-width:0}
.gk-steps li{display:flex;align-items:center;gap:6px;height:30px;padding:0 10px;border-radius:999px;font-size:11.5px;font-weight:600;color:var(--muted,#6f7b96);white-space:nowrap}
.gk-steps li i{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--surface-2,#f7f9fe);border:1px solid var(--line,#e3e8f3);font:600 10px/1 var(--font-mono,"JetBrains Mono",monospace);font-style:normal;color:var(--muted,#6f7b96)}
.gk-steps li.on{padding:0 11px 0 6px;background:linear-gradient(180deg,#f2f3ff,#e9ebff);color:var(--primary-600,#4338ca);box-shadow:inset 0 0 0 1px #d9dcff}
.gk-steps li.on i{background:linear-gradient(180deg,#5a52ea,var(--primary,#4f46e5));border-color:transparent;color:#fff;box-shadow:0 3px 8px -3px rgba(79,70,229,.65)}
.gk-steps li.done{color:var(--ink-2,#3a4664)}
.gk-steps li.done i{background:var(--primary-50,#f1f2ff);border-color:#d9dcff;color:var(--primary-600,#4338ca)}
.gk-stepline{width:16px;height:1px;background:var(--line-strong,#cfd7e8);flex:none}
.gk-top-push{margin-left:auto}
.gk-chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:9px;border:1px solid var(--line,#e3e8f3);background:var(--surface,#fff);color:var(--ink-2,#3a4664);font-size:11.5px;font-weight:600;white-space:nowrap}
.gk-chip .gk-i{color:var(--primary,#4f46e5)}
.gk-chip.soft{background:var(--primary-50,#f1f2ff);border-color:#d9dcff;color:var(--primary-600,#4338ca)}
.gk-eyebrow{display:inline-flex;align-items:center;gap:7px;font:650 10.5px/1.4 var(--font-mono,"JetBrains Mono","Cascadia Mono",monospace);letter-spacing:.12em;color:var(--primary-600,#4338ca);text-transform:uppercase}
.gk-eyebrow:before{content:"";width:14px;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--primary,#4f46e5),var(--violet,#7c5cff))}
.gk-sub{margin-top:6px;font-size:12.5px;line-height:1.62;color:var(--ink-2,#3a4664)}
.gk-sub b{font-weight:650;color:var(--ink,#111a33)}
.gk-note-ico{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:var(--primary-50,#f1f2ff);color:var(--primary,#4f46e5);flex:none}
.gk-live-chip{margin-left:auto;display:inline-flex;align-items:center;gap:6px;height:25px;padding:0 9px;border-radius:999px;border:1px solid #c9f0e2;background:var(--ok-bg,#e4f6ef);color:var(--ok,#0f8a6c);font-size:10.5px;font-weight:650;white-space:nowrap;flex:none}
.gk-live-chip i{width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 0 3px rgba(15,138,108,.13)}
@media (prefers-reduced-motion:reduce){*,*:before,*:after{transition-duration:.001ms!important;animation-duration:.001ms!important}}
`;

/* ------------------------------------------------------------------ *
 * A · 对比与选择
 * ------------------------------------------------------------------ */
const A_CSS = `
.gk-a-main{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px;padding:18px 34px 20px;width:100%}
.gk-hero{flex:none;display:flex;align-items:center;justify-content:space-between;gap:24px;min-width:0}
.gk-hero-copy{min-width:0;max-width:900px}
.gk-hero h1{margin-top:5px;font-size:27px;line-height:1.22;font-weight:690;letter-spacing:-.02em;color:var(--ink,#111a33)}
.gk-hero h1 span{color:var(--primary-600,#4338ca)}
.gk-hero-note{flex:none;display:flex;gap:9px;align-items:flex-start;width:350px;padding:10px 12px;border-radius:14px;border:1px solid #d9dcff;background:linear-gradient(135deg,#f4f5ff,#fff 72%);box-shadow:var(--shadow-1,0 1px 2px rgba(17,26,51,.06))}
.gk-hero-note b{display:block;font-size:12px;font-weight:650;line-height:1.3;color:var(--ink,#111a33)}
.gk-hero-note p{margin-top:2px;font-size:11px;line-height:1.5;color:var(--muted,#6f7b96)}
.gk-libs{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.gk-lib{display:flex;flex-direction:column;min-height:0;min-width:0;border:1px solid var(--line,#e3e8f3);border-top:3px solid var(--c,#4f46e5);border-radius:16px;background:var(--surface,#fff);box-shadow:var(--shadow-1,0 1px 2px rgba(17,26,51,.06),0 1px 1px rgba(17,26,51,.04))}
.gk-lib-head{flex:none;display:flex;align-items:center;gap:10px;padding:12px 16px 11px;border-bottom:1px solid var(--line,#e3e8f3);border-radius:13px 13px 0 0;background:linear-gradient(180deg,var(--soft,#f1f2ff),rgba(255,255,255,0))}
.gk-lib-mark{display:grid;place-items:center;width:36px;height:36px;border-radius:11px;background:#fff;border:1px solid rgba(17,26,51,.07);color:var(--c,#4f46e5);font:700 14px/1 var(--font-mono,"JetBrains Mono",monospace);flex:none;box-shadow:0 3px 8px -5px rgba(17,26,51,.28)}
.gk-lib-info{min-width:0;flex:1}
.gk-lib-title{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap;row-gap:3px}
.gk-lib-title h2{font-size:15px;line-height:1.2;font-weight:680;letter-spacing:-.01em;color:var(--ink,#111a33);white-space:nowrap}
.gk-badge{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:6px;border:1px solid #d9dcff;background:#f3f4ff;color:var(--primary-600,#4338ca);font-size:10px;font-weight:650;white-space:nowrap}
.gk-badge.warm{border-color:#f1dfc0;background:#fff8ec;color:#94610f}
.gk-lib-info p{margin-top:3px;font-size:10.5px;line-height:1.4;color:var(--muted,#6f7b96);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gk-spec{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-between;padding:4px 16px 6px}
.gk-spec-row{min-width:0;padding:5px 0;border-bottom:1px dashed var(--line,#e3e8f3)}
.gk-spec-row:last-child{border-bottom:0}
.gk-spec-label{display:flex;align-items:baseline;gap:7px;margin-bottom:5px;line-height:1.2;min-width:0}
.gk-spec-label b{font-size:11.5px;font-weight:650;color:var(--ink-2,#3a4664);white-space:nowrap}
.gk-spec-label small{font-size:10px;color:var(--muted,#6f7b96);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gk-kit{display:flex;align-items:center;gap:7px;flex-wrap:wrap;min-width:0}
.gk-kit-btn{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.gk-kit.stack{display:block}
.gk-kit>*{max-width:100%}
.gk-lib-foot{flex:none;display:flex;align-items:center;flex-wrap:wrap;gap:5px;padding:9px 16px 11px;border-top:1px solid var(--line,#e3e8f3);border-radius:0 0 13px 13px;background:var(--surface-2,#f7f9fe);font-size:10px;line-height:1.3;color:var(--muted,#6f7b96)}
.gk-footlabel{display:inline-flex;align-items:center;gap:4px;font-weight:650;color:var(--ink-2,#3a4664);margin-right:1px}
.gk-code{display:inline-flex;align-items:center;height:18px;padding:0 5px;border-radius:5px;border:1px solid var(--line,#e3e8f3);background:#fff;color:var(--primary-600,#4338ca);font:600 9.5px/1 var(--font-mono,"JetBrains Mono","Cascadia Mono",monospace);white-space:nowrap}
.gk-bottom{flex:none;display:grid;grid-template-columns:minmax(0,1.62fr) minmax(0,1fr);gap:14px;min-height:0}
.gk-howto{display:flex;flex-direction:column;gap:10px;min-width:0;padding:14px 17px 13px;border:1px solid var(--line,#e3e8f3);border-radius:16px;background:var(--surface,#fff);box-shadow:var(--shadow-1,0 1px 2px rgba(17,26,51,.06))}
.gk-howto-head{display:flex;align-items:center;gap:9px;min-width:0}
.gk-howto-head h2{font-size:14px;font-weight:680;letter-spacing:-.01em;color:var(--ink,#111a33);white-space:nowrap}
.gk-howto-head small{margin-left:auto;display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:var(--muted,#6f7b96);white-space:nowrap}
.gk-hsteps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;flex:1}
.gk-hsteps li{display:flex;align-items:flex-start;gap:8px;min-width:0;padding:9px 10px;border-radius:12px;border:1px solid var(--line,#e3e8f3);background:linear-gradient(180deg,var(--surface-2,#f7f9fe),#fff)}
.gk-hsteps li i{display:grid;place-items:center;width:25px;height:25px;border-radius:8px;background:var(--primary-50,#f1f2ff);color:var(--primary-600,#4338ca);font:650 9.5px/1 var(--font-mono,"JetBrains Mono",monospace);font-style:normal;flex:none}
.gk-hsteps b{display:block;font-size:12px;font-weight:650;line-height:1.3;color:var(--ink,#111a33)}
.gk-hsteps p{margin-top:3px;font-size:11px;line-height:1.52;color:var(--muted,#6f7b96)}
.gk-reuse{display:flex;align-items:center;gap:6px;min-width:0;font-size:10.5px;line-height:1.45;color:var(--ink-2,#3a4664)}
.gk-reuse .gk-i{color:var(--primary,#4f46e5)}
.gk-reuse code{display:inline-flex;align-items:center;height:18px;padding:0 5px;border-radius:5px;border:1px solid var(--line,#e3e8f3);background:var(--surface-2,#f7f9fe);color:var(--primary-600,#4338ca);font:600 9.5px/1 var(--font-mono,"JetBrains Mono",monospace);white-space:nowrap}
.gk-cta{position:relative;display:flex;flex-direction:column;justify-content:center;gap:5px;min-width:0;padding:15px 17px 14px;border-radius:16px;color:#fff;background:linear-gradient(125deg,#1b1848 0,#332a8f 48%,#5a45d4 100%);box-shadow:0 18px 34px -24px rgba(49,46,129,.85);overflow:hidden}
.gk-cta:before{content:"";position:absolute;right:-46px;top:-72px;width:196px;height:196px;border-radius:50%;background:radial-gradient(circle,rgba(150,135,255,.5),transparent 68%);pointer-events:none}
.gk-cta:after{content:"";position:absolute;right:44px;bottom:-60px;width:130px;height:130px;border-radius:50%;background:radial-gradient(circle,rgba(124,92,255,.3),transparent 70%);pointer-events:none}
.gk-cta>*{position:relative;z-index:1}
.gk-cta-eyebrow{font:650 9.5px/1.4 var(--font-mono,"JetBrains Mono",monospace);letter-spacing:.14em;color:#c5c2ff}
.gk-cta h2{margin-top:2px;font-size:16.5px;line-height:1.3;font-weight:680;letter-spacing:-.01em;color:#fff}
.gk-cta p{margin-top:3px;font-size:11px;line-height:1.55;color:#ddd9ff;max-width:350px}
.gk-cta-actions{display:flex;align-items:center;gap:10px;margin-top:9px;flex-wrap:wrap}
.gk-cta-dock{display:inline-flex;padding:4px;border-radius:12px;background:#fff;box-shadow:0 10px 24px -14px rgba(0,0,0,.55)}
.gk-cta-meta{font-size:10.5px;color:#c5c2ff;white-space:nowrap}
.gk-cta-note{display:flex;align-items:center;gap:5px;margin-top:7px;font-size:10px;line-height:1.4;color:#b8b3ea}
`;

const eq = (path: string, value: string): string => `${path} == ${JSON.stringify(value)}`;
const ne = (path: string, value: string): string => `${path} != ${JSON.stringify(value)}`;

const attrEscape = (value: string): string => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** 给 kit() 渲染出的真实控件补上原型绑定、初始值与范围属性，保留原有 id 与组件标记。 */
function addInputAttrs(html: string, attrs: Record<string, string | boolean>): string {
  return html.replace(/<input\b[^>]*>/, tag => {
    let next = tag;
    for (const [name, value] of Object.entries(attrs)) {
      const found = new RegExp(`\\s${name}(?:="[^"]*")?(?=[\\s/>])`);
      const add = value === true ? ` ${name}` : ` ${name}="${attrEscape(String(value))}"`;
      next = found.test(next) ? next.replace(found, add) : next.replace(/\s*(\/?>)$/, `${add}$1`);
    }
    return next;
  });
}

const topbar = (step: Step): string => {
  const done = (label: string): string => `<li class="done"><i>${ic('check', 12)}</i><span>${label}</span></li>`;
  const a = step === 'a'
    ? `<li class="on" aria-current="step"><i>1</i><span>对比与选择</span></li>`
    : done('对比与选择');
  const b = step === 'b'
    ? `<li class="on" aria-current="step"><i>2</i><span>动手练习</span></li>`
    : `<li><i>2</i><span>动手练习</span></li>`;
  return `<header class="gk-top">
    <div class="gk-brand"><span class="gk-logo">${ic('wave', 20)}</span><div><b>澜图 · 设计学习</b><small>LANTU DESIGN GUIDE</small></div></div>
    <span class="gk-tsep" aria-hidden="true"></span>
    <ol class="gk-steps" aria-label="学习步骤">${a}<li class="gk-stepline" aria-hidden="true"></li>${b}</ol>
    <span class="gk-top-push"></span>
    <span class="gk-chip">${ic('book', 14)}组件实战 · 中台</span>
    <span class="gk-chip soft">${ic('shield', 14)}离线演示 · 非官方运行时</span>
  </header>`;
};

const FOOT = (items: string[]): string =>
  `<footer class="gk-lib-foot"><span class="gk-footlabel">${ic('sliders', 12)}可调</span>${items.map(t => `<span class="gk-code">${t}</span>`).join('')}</footer>`;

const specRow = (label: string, hint: string, controls: string, stack = false): string =>
  `<div class="gk-spec-row"><div class="gk-spec-label"><b>${label}</b><small>${hint}</small></div><div class="gk-kit${stack ? ' stack' : ''}">${controls}</div></div>`;

type LibCard = {
  key: 'antd' | 'element' | 'bootstrap';
  mark: string;
  name: string;
  badge: string;
  warm?: boolean;
  color: string;
  soft: string;
  tagline: string;
};

const CARD_DEFS: LibCard[] = [
  { key: 'antd', mark: 'A', name: 'Ant Design', badge: '内置 HTML 设计适配', color: '#1677ff', soft: '#eaf3ff', tagline: '紧凑表单 · 圆角 6 · 强调色跟随项目令牌' },
  { key: 'element', mark: 'E', name: 'Element Plus', badge: '内置 HTML 设计适配', color: '#409eff', soft: '#eaf5ff', tagline: '细边框轻反馈 · 圆角 4 · 强调色跟随项目令牌' },
  { key: 'bootstrap', mark: 'B', name: 'Bootstrap', badge: '官方 CSS 子集 · 无 JS', warm: true, color: '#0d6efd', soft: '#edf3ff', tagline: '官方类名与配色 · 圆角 6 · 不加载官方 JS' },
];

function librarySpec(key: LibCard['key']): string {
  const p = `ad-kit-a-${key}`;
  const btn = `<span class="gk-kit-btn">${kit(`kit-${key}-button`, `${p}-btn-1`, { text: '提交订单' }, '', '默认')}${kit(`kit-${key}-button`, `${p}-btn-2`, { text: '稍后处理' }, '次要', '默认')}${kit(`kit-${key}-button`, `${p}-btn-3`, { text: '已禁用' }, '', '禁用')}</span>`;
  const rows = [
    specRow('按钮', '默认 / 次要 / 禁用', btn),
    specRow('输入框', '可聚焦可输入', kit(`kit-${key}-input`, `${p}-input`, { text: key === 'bootstrap' ? '请输入收件人' : '收件人 · 周岚' })),
    specRow('选择器', '真实下拉选项', kit(`kit-${key}-select`, `${p}-select`, { text: '标准配送', slot: '加急配送' })),
  ];
  if (key === 'bootstrap') {
    rows.push(specRow('开关', '官方类名 · 选中', kit('kit-bootstrap-check', `${p}-check`, { text: '收货提醒' }, '', '选中')));
    rows.push(specRow('滑块', '当前数值 45', kit('kit-bootstrap-range', `${p}-range`, { number: '45' })));
  } else {
    rows.push(specRow('复选框', '可勾选', kit(`kit-${key}-check`, `${p}-check`, { text: '同步物流通知' })));
    rows.push(specRow('内容卡片', '标题 + 说明', kit(`kit-${key}-card`, `${p}-card`, { text: key === 'antd' ? '配送策略' : '收货提醒', slot: key === 'antd' ? '满 99 元免运费，次日达' : '签收前 1 小时短信通知' }), true));
  }
  return rows.join('');
}

function libraryCard(def: LibCard): string {
  const footer = def.key === 'bootstrap' ? ['text', 'slot', 'number', '变体 · 次要', '状态 · 禁用'] : ['text', 'slot', '变体 · 次要', '状态 · 禁用'];
  return `<article class="gk-lib" data-ds-id="ad-kit-lib-${def.key}" style="--c:${def.color};--soft:${def.soft}">
    <header class="gk-lib-head">
      <span class="gk-lib-mark" aria-hidden="true">${def.mark}</span>
      <div class="gk-lib-info">
        <div class="gk-lib-title"><h2>${def.name}</h2><span class="gk-badge${def.warm ? ' warm' : ''}">${def.badge}</span></div>
        <p>${def.tagline}</p>
      </div>
    </header>
    <div class="gk-spec">${librarySpec(def.key)}</div>
    ${FOOT(footer)}
  </article>`;
}

function aPage(): string {
  const html = `<div class="gk">
  ${topbar('a')}
  <main class="gk-a-main">
    <section class="gk-hero">
      <div class="gk-hero-copy">
        <p class="gk-eyebrow">Step 1 · 对比与选择</p>
        <h1>三套组件语言，<span>一眼看清再选</span></h1>
        <p class="gk-sub">同一组控件放在一起看差异：<b>Ant Design</b> 与 <b>Element Plus</b> 是内置 HTML 设计适配，<b>Bootstrap</b> 使用官方 CSS 子集；都离线渲染，不加载外链、脚本或官方框架运行时。</p>
      </div>
      <div class="gk-hero-note">
        <span class="gk-note-ico">${ic('spark', 15)}</span>
        <div><b>怎么选？</b><p>重表单密度选 Ant / Element；要与官方 CSS 保持一致，选 Bootstrap。</p></div>
      </div>
    </section>
    <section class="gk-libs" aria-label="三套组件库对照">${CARD_DEFS.map(libraryCard).join('')}</section>
    <section class="gk-bottom">
      <div class="gk-howto">
        <header class="gk-howto-head"><h2>3 步用起来</h2><small>${ic('layers', 13)}全部为可编辑的 HTML 实例，不是截图</small></header>
        <ol class="gk-hsteps">
          <li><i>01</i><div><b>认控件</b><p>看圆角、描边与主色，选一套更贴近业务的中台语言。</p></div></li>
          <li><i>02</i><div><b>记参数</b><p>用 text / slot 改文案；「次要」降层级，「禁用」表不可用。</p></div></li>
          <li><i>03</i><div><b>去复用</b><p>实例保留独立 data-ds-id，改主组件即可同步全部实例。</p></div></li>
        </ol>
        <div class="gk-reuse">${ic('shield', 13)}<span>组件标记 <code>data-ds-component</code> 指向主组件；覆盖文案或变体不会破坏其它实例。</span></div>
      </div>
      <aside class="gk-cta" aria-label="进入动手练习">
        <p class="gk-cta-eyebrow">NEXT · STEP 2</p>
        <h2>轮到你动手：配置一条配送策略</h2>
        <p>用刚看到的按钮、开关、选择器与卡片，完成一次会实时反馈的业务练习。</p>
        <div class="gk-cta-actions">
          <span class="gk-cta-dock">${kit('kit-antd-button', 'ad-kit-next', { text: '进入练习 · 配送策略' }, '', '默认')}</span>
          <span class="gk-cta-meta">约 2 分钟 · 4 步</span>
        </div>
        <p class="gk-cta-note">${ic('info', 12)}<span>跳转到 B 动手练习；全部为虚构演示数据。</span></p>
      </aside>
    </section>
  </main>
</div>`;
  return doc('组件实战 · 对比与选择', BASE_CSS + A_CSS, html);
}

/* ------------------------------------------------------------------ *
 * B · 动手练习（配送策略 / 收货提醒）
 * ------------------------------------------------------------------ */
const SEED: Record<string, string | boolean> = {
  delivery: '标准配送',
  receiver: '周岚',
  phone: '138 0013 2046',
  notify: true,
  channel: '短信',
  lead: '1 小时',
  cover: '100',
};

const B_CSS = `
.gk-b-main{flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;padding:16px 32px 18px;width:100%}
.gk-bhead{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:20px;min-width:0}
.gk-bhead-copy{min-width:0}
.gk-bhead h1{margin-top:4px;font-size:25px;line-height:1.2;font-weight:690;letter-spacing:-.02em;color:var(--ink,#111a33)}
.gk-bhead .gk-sub{margin-top:4px;max-width:850px;font-size:12.5px}
.gk-bhead-actions{flex:none;display:flex;align-items:center;gap:8px;padding-bottom:2px}
.gk-bgrid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.06fr) minmax(0,.94fr);gap:14px;align-items:stretch}
.gk-form-panel{display:flex;flex-direction:column;min-height:0;min-width:0;padding:15px 18px 13px;border:1px solid var(--line,#e3e8f3);border-radius:18px;background:var(--surface,#fff);box-shadow:var(--shadow-1,0 1px 2px rgba(17,26,51,.06))}
.gk-panel-head{flex:none;display:flex;align-items:center;gap:10px;padding-bottom:11px;border-bottom:1px solid var(--line,#e3e8f3);min-width:0}
.gk-panel-head h2{font-size:14.5px;font-weight:680;letter-spacing:-.01em;line-height:1.3;color:var(--ink,#111a33)}
.gk-panel-head p{margin-top:2px;font-size:11px;line-height:1.4;color:var(--muted,#6f7b96)}
.gk-form-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;padding-top:12px}
.gk-fieldset{min-width:0;display:flex;flex-direction:column;gap:7px}
.gk-flabel{display:flex;align-items:center;gap:7px;min-width:0;line-height:1.3}
.gk-num{display:grid;place-items:center;min-width:25px;height:20px;padding:0 5px;border-radius:6px;background:var(--primary-50,#f1f2ff);color:var(--primary-600,#4338ca);font:650 9.5px/1 var(--font-mono,"JetBrains Mono",monospace);letter-spacing:.04em;flex:none}
.gk-flabel b{font-size:12.5px;font-weight:650;color:var(--ink,#111a33);white-space:nowrap}
.gk-flabel small{font-size:11px;color:var(--muted,#6f7b96);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gk-opts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.gk-opt{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;padding:9px 10px 10px;border-radius:13px;border:1px solid var(--line-strong,#cfd7e8);background:#fff;color:var(--ink,#111a33);text-align:left;cursor:pointer;font:inherit;transition:border-color 150ms ease,box-shadow 160ms ease,transform 120ms ease,background-color 150ms ease}
.gk-opt:hover{border-color:#b8b9f5;background:var(--surface-2,#f7f9fe)}
.gk-opt:active{transform:translateY(1px)}
.gk-opt:has(.gk-opt-flag:not([hidden])){border-color:var(--primary,#4f46e5);background:linear-gradient(180deg,#f7f7ff,#fff);box-shadow:0 0 0 3px rgba(79,70,229,.1)}
.gk-opt-top{display:flex;align-items:center;width:100%;gap:6px;min-height:18px}
.gk-opt-ico{display:inline-flex;color:var(--primary-600,#4338ca)}
.gk-opt-flag{margin-left:auto;display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:650;color:var(--primary-600,#4338ca);white-space:nowrap}
.gk-opt-ring{margin-left:auto;display:block;width:14px;height:14px;border-radius:50%;border:1.5px solid var(--line-strong,#cfd7e8);flex:none}
.gk-opt b{font-size:12.5px;font-weight:650;line-height:1.25;white-space:nowrap}
.gk-opt small{font-size:10.5px;line-height:1.35;color:var(--muted,#6f7b96);white-space:nowrap}
.gk-2col{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.gk-input-wrap{display:flex;flex-direction:column;gap:5px;min-width:0}
.gk-input-wrap>span:first-child{font-size:11px;font-weight:600;color:var(--ink-2,#3a4664);line-height:1.2}
.gk-input-wrap [data-ds-component]{display:block}
.gk-inline-msg{display:flex;align-items:center;gap:5px;padding-left:1px;font-size:10.5px;line-height:1.45;color:var(--danger,#cf3f4c)}
.gk-notify-card{padding:10px 12px 11px;border-radius:13px;border:1px solid var(--line,#e3e8f3);background:linear-gradient(180deg,var(--surface-2,#f7f9fe),#fff)}
.gk-notify-row{display:flex;align-items:center;gap:10px;min-width:0}
.gk-kit-switch{display:flex;align-items:center;min-width:0;flex:1}
.gk-kit-switch [data-ds-bs]{font:inherit}
.gk-notify-card .gk-kit-switch .form-check{margin:0;padding-left:0;min-height:26px;display:flex;align-items:center;gap:10px}
.gk-notify-card .gk-kit-switch .form-check-input{float:none;margin:0;flex:none;font-size:16px}
.gk-notify-card .gk-kit-switch .form-check-label{font:650 12.5px/1.3 var(--font-sans,"PingFang SC","Microsoft YaHei UI",system-ui,sans-serif);color:var(--ink,#111a33)}
.gk-switch-state{margin-left:auto;display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;background:var(--neutral-bg,#edf0f7);color:var(--neutral,#4b5670);font-size:10.5px;font-weight:650;white-space:nowrap;flex:none}
.gk-switch-state.gk-on{background:var(--ok-bg,#e4f6ef);color:var(--ok,#0f8a6c)}
.gk-switch-desc{margin-top:4px;font-size:10.5px;line-height:1.4;color:var(--muted,#6f7b96)}
.gk-remind-extra{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:9px;padding-top:9px;border-top:1px dashed var(--line,#e3e8f3)}
.gk-mini-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.gk-mini-field>span:first-child{font-size:10.5px;font-weight:600;line-height:1.2;color:var(--ink-2,#3a4664)}
.gk-select-box{position:relative;display:block;min-width:0}
.gk-select-box select{-webkit-appearance:none;appearance:none;width:100%;height:32px;padding:0 28px 0 10px;border-radius:9px;border:1px solid var(--line-strong,#cfd7e8);background:#fff;outline:none;cursor:pointer;font:500 12px/1 var(--font-sans,"PingFang SC","Microsoft YaHei UI",system-ui,sans-serif);color:var(--ink,#111a33);transition:border-color 150ms ease,box-shadow 150ms ease}
.gk-select-box select:focus-visible{border-color:var(--primary,#4f46e5);box-shadow:0 0 0 3px rgba(79,70,229,.12)}
.gk-select-box:after{content:"";position:absolute;right:11px;top:50%;width:6px;height:6px;border-right:1.6px solid var(--muted,#6f7b96);border-bottom:1.6px solid var(--muted,#6f7b96);transform:translateY(-70%) rotate(45deg);pointer-events:none}
.gk-note-line{display:flex;align-items:center;gap:6px;margin-top:9px;padding-top:9px;border-top:1px dashed var(--line,#e3e8f3);font-size:10.5px;line-height:1.45;color:var(--muted,#6f7b96)}
.gk-range-card{padding:9px 12px 10px;border-radius:13px;border:1px solid var(--line,#e3e8f3);background:linear-gradient(180deg,var(--surface-2,#f7f9fe),#fff)}
.gk-range-top{display:flex;align-items:baseline;gap:8px;font-size:11px;color:var(--muted,#6f7b96)}
.gk-range-top output{margin-left:auto;display:inline-flex;align-items:baseline;gap:3px;color:var(--ink,#111a33)}
.gk-range-top b{font:680 17px/1 var(--font-mono,"JetBrains Mono","Cascadia Mono",monospace);letter-spacing:-.01em;color:var(--primary-600,#4338ca)}
.gk-range-top small{font-size:10px;color:var(--muted,#6f7b96)}
.gk-kit-range{margin:4px 0 2px}
.gk-kit-range [data-ds-bs]{display:block}
.gk-kit-range .form-range{display:block;width:100%;margin:0}
.gk-range-scale{display:flex;justify-content:space-between;font:500 9.5px/1.2 var(--font-mono,"JetBrains Mono",monospace);color:#93a0b9}
.gk-range-tip{display:flex;align-items:center;gap:5px;margin-top:5px;font-size:10.5px;line-height:1.4;color:var(--warn,#b26a05)}
.gk-form-foot{flex:none;display:flex;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--line,#e3e8f3);min-width:0}
.gk-btn-soft{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border-radius:10px;border:1px solid var(--line-strong,#cfd7e8);background:#fff;color:var(--ink-2,#3a4664);font:600 11.5px/1 var(--font-sans,"PingFang SC","Microsoft YaHei UI",system-ui,sans-serif);cursor:pointer;white-space:nowrap;transition:background-color 140ms ease,border-color 140ms ease,transform 120ms ease}
.gk-btn-soft:hover{background:var(--surface-2,#f7f9fe);border-color:#b8b9f5}
.gk-btn-soft:active{transform:translateY(1px)}
.gk-foot-note{margin-left:auto;display:inline-flex;align-items:center;gap:5px;font-size:10px;line-height:1.4;color:var(--muted,#6f7b96);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gk-preview-col{display:flex;flex-direction:column;gap:12px;min-height:0;min-width:0}
.gk-preview{flex:1;display:flex;flex-direction:column;min-height:0;min-width:0;padding:15px 17px 14px;border-radius:18px;border:1px solid #d9dcff;background:linear-gradient(160deg,#f4f5ff 0,#fff 42%,#fff 100%);box-shadow:0 18px 40px -30px rgba(49,46,129,.35),var(--shadow-1,0 1px 2px rgba(17,26,51,.06))}
.gk-preview-head{flex:none;display:flex;align-items:flex-start;gap:10px;margin-bottom:10px;min-width:0}
.gk-preview-head h2{margin-top:3px;font-size:15px;font-weight:680;letter-spacing:-.01em;line-height:1.25;color:var(--ink,#111a33)}
.gk-ticket{display:flex;flex-direction:column;border:1px solid var(--line,#e3e8f3);border-radius:15px;background:#fff;box-shadow:var(--shadow-1,0 1px 2px rgba(17,26,51,.06));overflow:hidden}
.gk-ticket-top{display:flex;align-items:center;gap:8px;padding:10px 14px;background:linear-gradient(110deg,#241f5c 0,#4338ca 56%,#6d55ee 100%);color:#fff}
.gk-ticket-tag{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:7px;background:rgba(255,255,255,.16);font-size:10px;font-weight:650;letter-spacing:.02em}
.gk-ticket-code{margin-left:auto;font:600 9.5px/1 var(--font-mono,"JetBrains Mono","Cascadia Mono",monospace);letter-spacing:.12em;color:#d7d4ff}
.gk-ticket-main{padding:14px 15px 12px;border-bottom:1px dashed var(--line-strong,#cfd7e8)}
.gk-ticket-title{display:flex;align-items:flex-start;gap:11px;min-width:0}
.gk-ticket-ico{display:grid;place-items:center;width:44px;height:44px;border-radius:13px;background:var(--primary-50,#f1f2ff);color:var(--primary,#4f46e5);flex:none}
.gk-ticket-title>div{min-width:0}
.gk-ticket-title b{display:block;font-size:22px;line-height:1.22;font-weight:690;letter-spacing:-.02em;color:var(--ink,#111a33)}
.gk-ticket-title p{margin-top:3px;font-size:11.5px;line-height:1.5;color:var(--muted,#6f7b96)}
.gk-summary{display:flex;flex-direction:column;padding:3px 15px 6px}
.gk-summary>div{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px dashed var(--line,#e3e8f3);min-height:44px}
.gk-summary>div:last-child{border-bottom:0}
.gk-summary dt{display:inline-flex;align-items:center;gap:6px;width:99px;flex:none;font-size:11px;line-height:1.3;color:var(--muted,#6f7b96)}
.gk-summary dt .gk-i{color:#8f9bb5}
.gk-summary dd{margin-left:auto;min-width:0;text-align:right;font-size:12px;line-height:1.5;color:var(--ink,#111a33);overflow-wrap:anywhere}
.gk-summary dd b{font-weight:650}
.gk-summary dd .gk-muted{color:var(--muted,#6f7b96)}
.gk-warn-inline{margin-left:3px;font-size:10.5px;font-weight:600;color:var(--warn,#b26a05);white-space:nowrap}
.gk-checks{display:flex;flex-direction:column;gap:6px;margin-top:10px;padding:9px 11px;border-radius:12px;border:1px dashed var(--line-strong,#cfd7e8);background:rgba(255,255,255,.74)}
.gk-check{display:flex;align-items:center;gap:6px;font-size:11px;line-height:1.45;color:var(--ink-2,#3a4664)}
.gk-check .gk-i{flex:none}
.gk-check.ok .gk-i{color:var(--ok,#0f8a6c)}
.gk-check.bad{color:var(--danger,#cf3f4c)}
.gk-check.bad .gk-i{color:var(--danger,#cf3f4c)}
.gk-check b{font-weight:650;color:var(--ink,#111a33)}
.gk-tippanel{display:flex;align-items:flex-start;gap:8px;margin-top:9px;padding:9px 11px;border-radius:12px;border:1px solid var(--line,#e3e8f3);background:var(--surface-2,#f7f9fe)}
.gk-tippanel .gk-note-ico{width:26px;height:26px;border-radius:8px}
.gk-tippanel b{display:block;font-size:11.5px;font-weight:650;line-height:1.3;color:var(--ink,#111a33)}
.gk-tippanel p{margin-top:2px;font-size:10.5px;line-height:1.5;color:var(--muted,#6f7b96)}
.gk-preview-foot{margin-top:auto;display:flex;flex-direction:column;gap:7px;padding-top:11px;flex:none}
.gk-preview-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap;min-width:0}
.gk-preview-actions>*{max-width:100%}
.gk-tiny{display:flex;align-items:center;gap:5px;font-size:10px;line-height:1.45;color:var(--muted,#6f7b96)}
`;

const pick = (id: string, name: string, icon: string, meta: string, selected: boolean): string => `<button type="button" class="gk-opt" data-ds-id="ad-kit-pick-${id}">
  <span class="gk-opt-top">
    <span class="gk-opt-ico">${ic(icon, 16)}</span>
    <span class="gk-opt-flag" data-ds-if='${eq('page.delivery', name)}'${selected ? '' : ' hidden'}>${ic('check', 12)}已选</span>
    <span class="gk-opt-ring" data-ds-if='${ne('page.delivery', name)}' aria-hidden="true"${selected ? ' hidden' : ''}></span>
  </span>
  <b>${name}</b><small>${meta}</small>
</button>`;

function bPage(): string {
  const receiverInput = addInputAttrs(kit('kit-antd-input', 'ad-kit-receiver', { text: '请输入收货人' }), { 'data-ds-bind': 'page.receiver', value: '周岚', autocomplete: 'off', 'aria-label': '收货人' });
  const phoneInput = addInputAttrs(kit('kit-antd-input', 'ad-kit-phone', { text: '请输入手机号' }), { 'data-ds-bind': 'page.phone', value: '138 0013 2046', autocomplete: 'off', inputmode: 'tel', 'aria-label': '手机号' });
  const notifySwitch = addInputAttrs(kit('kit-bootstrap-check', 'ad-kit-notify', { text: '签收前提醒' }, '', '默认'), { 'data-ds-bind': 'page.notify', checked: true });
  const coverRange = addInputAttrs(kit('kit-bootstrap-range', 'ad-kit-cover', { number: '100' }), { 'data-ds-bind': 'page.cover', max: '500', step: '50', 'aria-label': '保价额度' });
  const html = `<div class="gk">
  ${topbar('b')}
  <main class="gk-b-main">
    <header class="gk-bhead">
      <div class="gk-bhead-copy">
        <p class="gk-eyebrow">Step 2 · 动手练习</p>
        <h1>配置一条配送策略，立刻看到联动反馈</h1>
        <p class="gk-sub">点选策略、开关提醒、填写表单或拖动滑块，右侧方案与检查提示立刻响应。全部为虚构演示数据，不写入真实订单。</p>
      </div>
      <div class="gk-bhead-actions">${kit('kit-antd-button', 'ad-kit-prev', { text: '返回 A · 继续对比' }, '次要', '默认')}</div>
    </header>
    <div class="gk-bgrid">
      <section class="gk-form-panel" aria-label="配送策略练习表单">
        <header class="gk-panel-head">
          <div><h2>练习表单</h2><p>4 个小步骤，改动后右侧立即联动</p></div>
          <span class="gk-live-chip"><i></i>实时联动</span>
        </header>
        <div class="gk-form-body">
          <div class="gk-fieldset">
            <div class="gk-flabel"><span class="gk-num">01</span><b>配送策略</b><small>点击卡片选择，影响时效与费用</small></div>
            <div class="gk-opts" role="group" aria-label="配送策略">
              ${pick('standard', '标准配送', 'truck', '次日达 · 免运费', true)}
              ${pick('express', '加急配送', 'bolt', '2 小时达 · 加急费 ¥12', false)}
              ${pick('pickup', '门店自提', 'store', '今日 18:00 前 · 免运费', false)}
            </div>
          </div>
          <div class="gk-fieldset">
            <div class="gk-flabel"><span class="gk-num">02</span><b>收货信息</b><small>用于配送预约与签收提醒</small></div>
            <div class="gk-2col">
              <label class="gk-input-wrap"><span>收货人</span>${receiverInput}</label>
              <label class="gk-input-wrap"><span>手机号</span>${phoneInput}</label>
            </div>
            <p class="gk-inline-msg" data-ds-if="!page.receiver" hidden>${ic('alert', 13)}<span>请填写收货人，便于配送员联系。</span></p>
            <p class="gk-inline-msg" data-ds-if="!page.phone" hidden>${ic('alert', 13)}<span>手机号为空，签收提醒将无法送达。</span></p>
          </div>
          <div class="gk-fieldset">
            <div class="gk-flabel"><span class="gk-num">03</span><b>收货提醒</b><small>开关与提醒方式会同步到右侧</small></div>
            <div class="gk-notify-card">
              <div class="gk-notify-row">
                <div class="gk-kit-switch">${notifySwitch}</div>
                <span class="gk-switch-state gk-on" data-ds-if="page.notify">已开启</span>
                <span class="gk-switch-state" data-ds-if="!page.notify" hidden>已关闭</span>
              </div>
              <p class="gk-switch-desc">开启后按所选方式提前通知收货人</p>
              <div class="gk-remind-extra" data-ds-if="page.notify">
                <label class="gk-mini-field"><span>提醒方式</span>
                  <span class="gk-select-box"><select data-ds-id="ad-kit-channel" data-ds-bind="page.channel" aria-label="提醒方式"><option value="短信" selected>短信</option><option value="企业微信">企业微信</option><option value="电话">电话</option></select></span>
                </label>
                <label class="gk-mini-field"><span>提前提醒</span>
                  <span class="gk-select-box"><select data-ds-id="ad-kit-lead" data-ds-bind="page.lead" aria-label="提前提醒"><option value="30 分钟">30 分钟</option><option value="1 小时" selected>1 小时</option><option value="2 小时">2 小时</option></select></span>
                </label>
              </div>
              <p class="gk-note-line" data-ds-if="!page.notify" hidden>${ic('bellOff', 13)}<span>已关闭：不发送签收前提醒，仅在站内信留下记录。</span></p>
            </div>
          </div>
          <div class="gk-fieldset">
            <div class="gk-flabel"><span class="gk-num">04</span><b>保价额度</b><small>拖动滑块，右侧实时显示金额</small></div>
            <div class="gk-range-card">
              <div class="gk-range-top"><span>保价金额</span><output><b data-ds-bind="page.cover">100</b><small>元</small></output></div>
              <div class="gk-kit-range">${coverRange}</div>
              <div class="gk-range-scale"><span>0</span><span>250</span><span>500 元</span></div>
              <p class="gk-range-tip" data-ds-if="page.cover >= 300" hidden>${ic('shield', 13)}<span>高额保价：签收时需核验身份。</span></p>
            </div>
          </div>
        </div>
        <footer class="gk-form-foot">
          <button type="button" class="gk-btn-soft" data-ds-id="ad-kit-reset">${ic('reset', 14)}恢复初始示例</button>
          <span class="gk-foot-note">${ic('info', 12)}改动只保存在当前演示会话中</span>
        </footer>
      </section>
      <aside class="gk-preview-col" aria-label="实时预览与操作">
        <section class="gk-preview">
          <header class="gk-preview-head">
            <div><p class="gk-eyebrow">Live Preview</p><h2>配送方案预览</h2></div>
            <span class="gk-live-chip"><i></i>随表单即时变化</span>
          </header>
          <div class="gk-ticket">
            <div class="gk-ticket-top"><span class="gk-ticket-tag">配送策略</span><span class="gk-ticket-code">DEMO · 演示</span></div>
            <div class="gk-ticket-main">
              <div class="gk-ticket-title">
                <span class="gk-ticket-ico">${ic('truck', 22)}</span>
                <div>
                  <b data-ds-bind="page.delivery">标准配送</b>
                  <p data-ds-if='${eq('page.delivery', '标准配送')}'>预计次日达 · 免运费</p>
                  <p data-ds-if='${eq('page.delivery', '加急配送')}' hidden>预计 2 小时达 · 加急费 ¥12</p>
                  <p data-ds-if='${eq('page.delivery', '门店自提')}' hidden>今日 18:00 前可自提 · 免运费</p>
                </div>
              </div>
            </div>
            <dl class="gk-summary">
              <div>
                <dt>${ic('bell', 14)}收货提醒</dt>
                <dd><span data-ds-if="page.notify">提前 <b data-ds-bind="page.lead">1 小时</b> · <b data-ds-bind="page.channel">短信</b></span><span data-ds-if="!page.notify" hidden>未开启 · 仅站内信</span></dd>
              </div>
              <div>
                <dt>${ic('user', 14)}收货人</dt>
                <dd><span class="gk-muted" data-ds-if="!page.receiver" hidden>未填写</span><b data-ds-bind="page.receiver">周岚</b> · <span class="gk-muted" data-ds-if="!page.phone" hidden>未填写</span><span data-ds-bind="page.phone">138 0013 2046</span></dd>
              </div>
              <div>
                <dt>${ic('shield', 14)}保价额度</dt>
                <dd><b data-ds-bind="page.cover">100</b> 元<span class="gk-warn-inline" data-ds-if="page.cover >= 300" hidden>需核验身份</span></dd>
              </div>
            </dl>
          </div>
          <div class="gk-checks" aria-label="实时配置检查">
            <p class="gk-check ok" data-ds-if="page.receiver">${ic('check', 14)}<span>收货人已填写，可正常联系</span></p>
            <p class="gk-check bad" data-ds-if="!page.receiver" hidden>${ic('alert', 14)}<span>还差收货人，请补全后再继续</span></p>
            <p class="gk-check ok" data-ds-if="page.phone">${ic('check', 14)}<span>手机号已填写，提醒可送达</span></p>
            <p class="gk-check bad" data-ds-if="!page.phone" hidden>${ic('alert', 14)}<span>手机号为空，提醒将无法发送</span></p>
            <p class="gk-check ok" data-ds-if="page.notify">${ic('bell', 14)}<span>签收前提醒已开启：提前 <b data-ds-bind="page.lead">1 小时</b> · <b data-ds-bind="page.channel">短信</b></span></p>
            <p class="gk-check" data-ds-if="!page.notify" hidden>${ic('bellOff', 14)}<span>签收前提醒已关闭：仅记录站内信</span></p>
          </div>
          <div class="gk-tippanel">
            <span class="gk-note-ico">${ic('layers', 14)}</span>
            <div><b>复用小贴士</b><p>本页混用 Ant Design 输入框与 Bootstrap 开关 / 滑块；每个实例都保留独立 data-ds-id，改参数只影响当前这一处。</p></div>
          </div>
          <footer class="gk-preview-foot">
            <div class="gk-preview-actions">
              ${kit('kit-antd-button', 'ad-kit-try', { text: '应用配置并去订单列表' }, '', '默认')}
            </div>
            <p class="gk-tiny">${ic('info', 12)}<span>跳转到「企业中台」的真实演示订单列表 ad-f-orders；不写入任何真实数据。</span></p>
          </footer>
        </section>
      </aside>
    </div>
  </main>
</div>`;
  return doc('组件实战 · 动手练习', BASE_CSS + B_CSS, html);
}

/* ------------------------------------------------------------------ *
 * 数据结构：画板、流程、真实可执行的链接
 * ------------------------------------------------------------------ */
const FRAMES = (): Frame[] => [
  { id: FRAME_A, name: 'A · 对比与选择', x: 0, y: 200, width: 1440, height: 900, html: aPage(), sectionId: 'ad-kg-sec' },
  { id: FRAME_B, name: 'B · 动手练习', x: 1540, y: 200, width: 1440, height: 900, html: bPage(), sectionId: 'ad-kg-sec' },
];

const ITEMS = (): Item[] => [
  // 两张 1440×900 画布并排一行；分区顶部预留 200 给画布标题，说明对象在画布下方分三层对齐。
  { kind: 'section', id: 'ad-kg-sec', x: -80, y: 0, width: 3140, height: 2040, text: '组件实战 · 对比 → 练习 → 订单列表', color: '#eef0ff' },
  { kind: 'text', id: 'ad-kg-txt-a', x: 0, y: 1160, width: 900, height: 120, text: 'A · 三套组件并排对照', color: '#4338ca', targetId: 'ad-kg-sec' },
  { kind: 'text', id: 'ad-kg-txt-b', x: 1540, y: 1160, width: 1440, height: 120, text: 'B · 动手练习，改一处即联动。', color: '#4338ca', targetId: 'ad-kg-sec' },
  { kind: 'palette', id: 'ad-kg-pal', x: 940, y: 1216, width: 500, height: 64, text: '#f2f5fb #ffffff #4f46e5 #7c5cff #0f8a6c #cf3f4c', targetId: 'ad-kg-sec' },
  { kind: 'comment', id: 'ad-kg-cmt-a', x: 0, y: 1320, width: 1440, height: 260, text: '三列控件一次看全：按钮、输入、选择与卡片。', targetId: FRAME_A },
  { kind: 'comment', id: 'ad-kg-cmt-b', x: 1540, y: 1320, width: 1440, height: 260, text: '改任一控件，右侧方案与检查提示即时更新。', targetId: FRAME_B },
  { kind: 'note', id: 'ad-kg-note-a', x: 0, y: 1620, width: 1440, height: 340, text: '对比要点\n圆角、描边与主色并排对比，一眼可辨。\n全部离线渲染，不加载外链与脚本。', targetId: 'ad-kg-sec' },
  { kind: 'note', id: 'ad-kg-note-b', x: 1540, y: 1620, width: 1440, height: 340, text: '练习要点\n选策略即换方案，开关与滑块实时联动。\n「恢复初始示例」可一键还原。', targetId: 'ad-kg-sec' },
];

function kitLinks(): Link[] {
  const data = (elementId: string, value: string, id: string): Link => ({
    id, from: FRAME_B, elementId, trigger: 'click', action: 'set', to: '', value, transition: 'none', duration: 0,
  });
  let n = 0;
  const reset = (field: keyof typeof SEED): Link => {
    const value = SEED[field];
    return data('ad-kit-reset', `page.${field} = ${typeof value === 'string' ? JSON.stringify(value) : String(value)}`, `ad-kl-reset-${++n}`);
  };
  const links: Link[] = [
    { id: 'ad-kl-next', from: FRAME_A, elementId: 'ad-kit-next', trigger: 'click', action: 'navigate', to: FRAME_B, transition: 'fade', duration: 220 },
    { id: 'ad-kl-prev', from: FRAME_B, elementId: 'ad-kit-prev', trigger: 'click', action: 'navigate', to: FRAME_A, transition: 'fade', duration: 200 },
    { id: 'ad-kl-try', from: FRAME_B, elementId: 'ad-kit-try', trigger: 'click', action: 'navigate', to: 'ad-f-orders', transition: 'fade', duration: 220 },
    data('ad-kit-pick-standard', `page.delivery = ${JSON.stringify('标准配送')}`, 'ad-kl-pick-standard'),
    data('ad-kit-pick-express', `page.delivery = ${JSON.stringify('加急配送')}`, 'ad-kl-pick-express'),
    data('ad-kit-pick-pickup', `page.delivery = ${JSON.stringify('门店自提')}`, 'ad-kl-pick-pickup'),
    reset('delivery'), reset('receiver'), reset('phone'), reset('notify'), reset('channel'), reset('lead'), reset('cover'),
  ];
  return links;
}

/**
 * 追加独立画板「组件实战 · 中台」：两张 1440×900 可编辑页面
 *（A 对比与选择 `ad-kit-a`、B 动手练习 `ad-kit-b`）与命名流程 `ad-flow-kits`。
 * 只追加，不改写既有画板 / 帧 / 链接；主控随后调用 registerKits(p) 注入样式与定义。
 */
export function addAdminGuide(p: Project): void {
  if (p.boards.some(board => board.id === BOARD_ID)) return;

  p.boards.push({
    id: BOARD_ID,
    name: '组件实战 · 中台',
    frames: FRAMES(),
    items: ITEMS(),
  });

  const existingLinks = new Set(p.links.map(link => link.id));
  for (const link of kitLinks()) if (!existingLinks.has(link.id)) p.links.push(link);

  if (!p.flows.some(flow => flow.id === FLOW_ID)) {
    p.flows.push({
      id: FLOW_ID,
      name: '组件实战 · 对比与练习',
      start: FRAME_A,
      description: '从 A 对比三套组件，到 B 配置配送策略，再进入订单列表。',
    });
  }

  // B 的初始演示数据，供原型引擎页面作用域读取；不覆盖其它页面种子。
  const data = p.data as Record<string, unknown>;
  if (!data.pages || typeof data.pages !== 'object' || Array.isArray(data.pages)) data.pages = {};
  const pages = data.pages as Record<string, unknown>;
  if (!Object.hasOwn(pages, B_PAGE)) pages[B_PAGE] = { ...SEED };
}
