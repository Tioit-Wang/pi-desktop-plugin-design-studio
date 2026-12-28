import type { Asset, ComponentDef, Frame, Item, Link, Project } from '../model';

/* ------------------------------------------------------------------ *
 * 澜图履约中台 · 企业中台示例
 * 冷白画布 + 靛蓝 / 蓝紫主色。离线静态 HTML + CSS + 原创内联 SVG。
 * ------------------------------------------------------------------ */

const TOKENS: Record<string, string> = {
  bg: '#f2f5fb', surface: '#ffffff', 'surface-2': '#f7f9fe',
  ink: '#111a33', 'ink-2': '#3a4664', muted: '#6f7b96',
  line: '#e3e8f3', 'line-strong': '#cfd7e8',
  primary: '#4f46e5', 'primary-600': '#4338ca', 'primary-100': '#e7e8ff', 'primary-50': '#f1f2ff',
  violet: '#7c5cff', cyan: '#1b9aaa',
  ok: '#0f8a6c', 'ok-bg': '#e4f6ef', warn: '#b26a05', 'warn-bg': '#fdf1dd',
  danger: '#cf3f4c', 'danger-bg': '#fdecee', info: '#2563b8', 'info-bg': '#e8f1fd',
  neutral: '#4b5670', 'neutral-bg': '#edf0f7',
  'r-s': '6px', 'r-m': '10px', 'r-l': '14px', 'r-xl': '20px',
  'shadow-1': '0 1px 2px rgba(17,26,51,.06), 0 1px 1px rgba(17,26,51,.04)',
  'shadow-2': '0 18px 40px -18px rgba(31,41,92,.32), 0 3px 10px rgba(17,26,51,.06)',
  'font-sans': '"Inter","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif',
  'font-mono': '"JetBrains Mono","Cascadia Mono","SFMono-Regular",Consolas,monospace',
};

const VARS = [
  ['brand-600', '基础', '#4f46e5'], ['brand-700', '基础', '#4338ca'], ['brand-100', '基础', '#e7e8ff'],
  ['violet-500', '基础', '#7c5cff'], ['cyan-500', '基础', '#1b9aaa'], ['ink-900', '基础', '#111a33'],
  ['ink-700', '基础', '#3a4664'], ['ink-500', '基础', '#6f7b96'], ['line-200', '基础', '#e3e8f3'],
  ['canvas', '基础', '#f2f5fb'],
  ['primary', '语义', '{brand-600}'], ['primary-600', '语义', '{brand-700}'], ['primary-100', '语义', '{brand-100}'],
  ['primary-50', '语义', '#f1f2ff'], ['violet', '语义', '{violet-500}'], ['cyan', '语义', '{cyan-500}'],
  ['ink', '语义', '{ink-900}'], ['ink-2', '语义', '{ink-700}'], ['muted', '语义', '{ink-500}'],
  ['bg', '语义', '{canvas}'], ['surface', '语义', '#ffffff'], ['surface-2', '语义', '#f7f9fe'],
  ['line', '语义', '{line-200}'], ['line-strong', '语义', '#cfd7e8'],
  ['ok', '语义', '#0f8a6c'], ['ok-bg', '语义', '#e4f6ef'], ['warn', '语义', '#b26a05'], ['warn-bg', '语义', '#fdf1dd'],
  ['danger', '语义', '#cf3f4c'], ['danger-bg', '语义', '#fdecee'], ['info', '语义', '#2563b8'], ['info-bg', '语义', '#e8f1fd'],
  ['neutral', '语义', '#4b5670'], ['neutral-bg', '语义', '#edf0f7'],
  ['r-s', '组件', '6px'], ['r-m', '组件', '10px'], ['r-l', '组件', '14px'], ['r-xl', '组件', '20px'],
  ['shadow-1', '组件', '0 1px 2px rgba(17,26,51,.06), 0 1px 1px rgba(17,26,51,.04)'],
  ['shadow-2', '组件', '0 18px 40px -18px rgba(31,41,92,.32), 0 3px 10px rgba(17,26,51,.06)'],
  ['font-sans', '组件', '"Inter","PingFang SC","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif'],
  ['font-mono', '组件', '"JetBrains Mono","Cascadia Mono","SFMono-Regular",Consolas,monospace'],
] as const;

const S_RESET = `*{box-sizing:border-box}html,body{margin:0;height:100%}body{font:13px/1.5 var(--font-sans);color:var(--ink);background:var(--bg);-webkit-font-smoothing:antialiased;overflow:hidden}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;border:0;background:none;padding:0;text-align:inherit}h1,h2,h3,h4,p,ul,ol,dl,dd{margin:0;padding:0}ul,ol{list-style:none}img{display:block}[hidden]{display:none!important}.ic{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.mono{font-family:var(--font-mono);letter-spacing:-.01em}.num{font-variant-numeric:tabular-nums}.muted{color:var(--muted)}.push{margin-left:auto}.fs{font-size:12px}:focus-visible{outline:2px solid var(--violet);outline-offset:2px;border-radius:6px}@media(prefers-reduced-motion:reduce){*,:before,:after{}}`;
const S_SHELL = `.app{display:grid;grid-template-columns:208px minmax(0,1fr);grid-template-rows:54px minmax(0,1fr);grid-template-areas:"brand top" "side main";height:100vh;background:radial-gradient(1000px 420px at 72% -180px,#e5e8ff,transparent 62%),var(--bg)}
.brand{grid-area:brand;display:flex;align-items:center;gap:9px;padding:0 14px;background:#0d152f;border-bottom:1px solid #ffffff1a}.lg{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,#5a52ea,#7c5cff);display:grid;place-items:center;color:#fff;flex:none}.brand b{display:block;font-size:13.5px;font-weight:650;color:#fff;line-height:1.2;white-space:nowrap}.brand small{display:block;font:600 8px/1.4 var(--font-mono);letter-spacing:.12em;color:#8492bd;white-space:nowrap}
.side{grid-area:side;display:flex;flex-direction:column;gap:12px;padding:12px;overflow:auto;background:linear-gradient(180deg,#101935,#0b1229);color:#b7c2e0;min-height:0}.nav{display:flex;flex-direction:column;gap:2px}.nav small{padding:9px 10px 3px;font-size:10.5px;letter-spacing:.1em;color:#68769f}.nav button{display:flex;align-items:center;gap:9px;height:36px;padding:0 10px;border-radius:9px;color:#b7c2e0;position:relative}.nav button:hover{background:#ffffff12;color:#fff}.nav button.on{background:linear-gradient(90deg,#5a52ea45,#7c5cff12);color:#fff}.nav button.on:before{content:"";position:absolute;left:-12px;top:9px;bottom:9px;width:3px;border-radius:0 3px 3px 0;background:#7c5cff}.nav em{margin-left:auto;font:600 10.5px/1 var(--font-mono);padding:3px 6px;border-radius:99px;background:#ffffff1c;color:#e3e8fb;font-style:normal}.nav em.hot{background:#e0515d;color:#fff}
.who{margin-top:auto;display:flex;align-items:center;gap:9px;padding:8px;border-radius:11px;background:#ffffff0d;border:1px solid #ffffff12}.av{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:650 12px/1 var(--font-sans);color:#fff;background:linear-gradient(135deg,#7c5cff,#1b9aaa);flex:none}.who b{display:block;font-size:12.5px;color:#fff}.who small{font-size:11px;color:#8e9bc0}
.top{grid-area:top;display:flex;align-items:center;gap:10px;padding:0 24px;background:#ffffffd9;border-bottom:1px solid var(--line);min-width:0}.crumb{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--muted);white-space:nowrap}.crumb b{color:var(--ink)}.crumb .ic{width:13px;height:13px;color:#a3aec7}.chip{display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 9px;border-radius:8px;background:var(--surface);border:1px solid var(--line);font-size:12px;color:var(--ink-2);white-space:nowrap}.chip .ic{width:14px;height:14px;color:var(--muted)}
.srch{display:flex;align-items:center;gap:4px;height:34px;width:290px;max-width:32vw;padding:0 4px 0 10px;border-radius:10px;border:1px solid var(--line-strong);background:var(--surface);color:var(--muted)}.srch:focus-within{border-color:var(--primary)}.srch input{flex:1;min-width:0;border:0;background:none;outline:0;font-size:12.5px;color:var(--ink)}.srch input::placeholder{color:#8e9ab5}.xbtn{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;color:var(--muted);flex:none}.xbtn:hover{background:var(--line);color:var(--ink)}.go{height:26px;padding:0 10px;border-radius:7px;background:var(--primary);color:#fff;font-size:12px;font-weight:600;flex:none}
.main{grid-area:main;min-width:0;min-height:0;overflow:auto;padding:16px 24px 22px;display:flex;flex-direction:column;gap:13px;scrollbar-width:thin}.phead{display:flex;align-items:center;gap:12px;min-width:0;flex-wrap:wrap}.phead h1{font-size:20px;line-height:1.25;font-weight:680;letter-spacing:-.01em}.phead h1.mono{font-size:18.5px;letter-spacing:-.02em}.phead p{margin-top:2px;font-size:12.5px;color:var(--muted)}.phead p .mono{color:var(--ink-2)}`;
const S_UI = `.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:33px;padding:0 13px;border-radius:10px;border:1px solid transparent;font-size:12.5px;font-weight:600;white-space:nowrap;user-select:none}.btn:active{transform:translateY(1px)}.btn .ic{width:15px;height:15px}.pri{background:linear-gradient(180deg,#5a52ea,var(--primary));color:#fff}.sec{background:var(--surface);border-color:var(--line-strong);color:var(--ink)}.ghost{color:var(--primary-600)}.soft{background:var(--primary-50);color:var(--primary-600);border-color:#d9dbff}.dng{background:var(--danger-bg);color:var(--danger);border-color:#f6cfd4}.sm{height:28px;padding:0 10px;border-radius:8px;font-size:12px;gap:4px}.btn[disabled]{opacity:.45;cursor:not-allowed}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-l);min-width:0}.card,.hero,.kpi,.panel,.cbox{}.card-h{display:flex;align-items:center;gap:8px;padding:12px 15px 0;min-width:0}.card-h h3{font-size:13.5px;font-weight:650;white-space:nowrap}.card-h small{font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.card-b{padding:11px 15px 15px}.legend{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--muted);white-space:nowrap}.sw{width:8px;height:8px;border-radius:3px;display:inline-block;flex:none}
.stack{display:flex;flex-direction:column;gap:9px}.arow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.rem{display:flex;gap:9px;align-items:flex-start;padding:9px 10px;border-radius:11px;background:var(--surface-2);border:1px solid var(--line)}.ri{width:27px;height:27px;border-radius:8px;display:grid;place-items:center;background:var(--warn-bg);color:var(--warn);flex:none}.ri .ic{width:14px;height:14px}.ri.v{background:#f0edff;color:#6b4ff0}.ri.d{background:var(--danger-bg);color:var(--danger)}.rem b{display:block;font-size:12.5px;font-weight:600}.rem small{display:block;margin-top:1px;font-size:11.5px;color:var(--muted);line-height:1.45}
.pill{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:99px;font-size:11.5px;font-weight:600;white-space:nowrap;background:var(--neutral-bg);color:var(--neutral)}.pill:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}.pw{background:var(--warn-bg);color:var(--warn)}.pi{background:var(--primary-50);color:var(--primary-600)}.po{background:var(--ok-bg);color:var(--ok)}.pd{background:var(--danger-bg);color:var(--danger)}.pv{background:#efeaff;color:#6b4ff0}.tag{display:inline-block;padding:1px 6px;border-radius:6px;font:650 10.5px/1.5 var(--font-sans);background:var(--danger-bg);color:var(--danger);vertical-align:1px}`;
const S_FB = `.alert{display:flex;gap:9px;align-items:flex-start;padding:10px 12px;border-radius:11px;font-size:12.5px;line-height:1.5;background:var(--info-bg);color:#1e4f96;border:1px solid #c9dcf7}.alert .ic{margin-top:2px}.alert p{margin:2px 0 0}.alert.w{background:var(--warn-bg);color:#84500a;border-color:#f1d6a6}.alert.d{background:var(--danger-bg);color:#9c2a35;border-color:#f3c3c9}.alert.o{background:var(--ok-bg);color:#0c6b54;border-color:#bfe5d7}.alert b{font-weight:650}.note{display:flex;gap:8px;align-items:center;padding:9px 11px;border-radius:10px;background:var(--surface-2);border:1px dashed var(--line-strong);font-size:12px;color:var(--ink-2)}.note .ic{color:var(--muted)}`;
const S_OVER = `.light{background:#fff;color:#3a32c8}.glass{background:#ffffff1c;color:#fff;border-color:#ffffff3d}
.hero{position:relative;display:flex;align-items:center;gap:16px;padding:14px 20px;border-radius:16px;overflow:hidden;color:#fff;background:linear-gradient(104deg,#3b32c4,#4f46e5 48%,#6f5bff)}.hero h2{font-size:17px;font-weight:650}.hero p{margin-top:4px;font-size:12.5px;color:#dcd9ff;max-width:620px}.hero>div{min-width:0;position:relative;z-index:1}.hero .push{display:flex;flex-direction:row-reverse;gap:8px;align-items:center}.hero-art{position:absolute;right:96px;top:-58px;pointer-events:none}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.kpis.k3{grid-template-columns:repeat(3,minmax(0,1fr))}.kpi{position:relative;padding:12px 14px 11px;display:flex;flex-direction:column;gap:5px;overflow:hidden}.k-top{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted);white-space:nowrap}.k-ico{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;background:var(--primary-50);color:var(--primary);flex:none}.k-ico .ic{width:15px;height:15px}.k-ico.w{background:var(--warn-bg);color:var(--warn)}.k-ico.v{background:#f0edff;color:#6b4ff0}.k-ico.d{background:var(--danger-bg);color:var(--danger)}.k-ico.o{background:var(--ok-bg);color:var(--ok)}.k-val{font-size:26px;line-height:1.15;font-weight:680;letter-spacing:-.02em;font-variant-numeric:tabular-nums;white-space:nowrap}.k-val small{font-size:12px;font-weight:500;color:var(--muted);margin-left:3px;letter-spacing:0}.k-foot{font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.k-foot b{font-weight:600}.up{color:var(--ok)}.spark{position:absolute;right:12px;top:44px;width:68px;height:24px;fill:none;stroke:var(--primary);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:.85}.spark.v{stroke:var(--violet)}.spark.w{stroke:#d08a1c}.spark.d{stroke:var(--danger)}.spark.o{stroke:var(--ok)}
.grid2{display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);gap:12px}.chart{display:block;width:100%;height:auto}.gl{stroke:var(--line)}.gld{stroke:var(--line);stroke-dasharray:3 5}.ax{font:10.5px var(--font-sans);fill:#8b96b0}.tipt{font:600 10.5px var(--font-sans);fill:#fff}.tip{fill:#111a33}.area{fill:url(#adg)}.lnp{fill:none;stroke:var(--primary);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.lnv{fill:none;stroke:#d98a1d;stroke-width:2;stroke-dasharray:5 5}.dotp{fill:#fff;stroke:var(--primary);stroke-width:2.6}.dotv{fill:#fff;stroke:#d98a1d;stroke-width:2}
.dwrap{display:flex;align-items:center;gap:14px}.donut{width:136px;height:136px;flex:none}.donut circle{fill:none;stroke-width:15}.dnum{font:680 25px var(--font-sans);fill:var(--ink)}.dlab{font:10.5px var(--font-sans);fill:var(--muted)}.dnl{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}.dnl li{display:grid;grid-template-columns:10px minmax(0,1fr) auto 44px;align-items:center;gap:7px;font-size:12px}.dnl i{width:8px;height:8px;border-radius:3px}.dnl b{font-weight:600}.dnl small{color:var(--muted);font-size:11.5px;text-align:right}
.qlist{display:flex;flex-direction:column;max-height:156px;overflow:auto;padding:4px 8px 8px;margin-top:4px;scrollbar-width:thin}.qlist.big{max-height:none;padding:8px 10px 12px}.qrow{display:grid;grid-template-columns:110px minmax(108px,1.1fr) minmax(0,1.5fr) auto auto 16px;align-items:center;gap:10px;min-height:42px;padding:6px 8px;border-radius:9px;font-size:12.5px}.qrow:hover{background:var(--primary-50)}.qrow .ic{color:#9aa5c0;width:14px;height:14px}.qrow b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.qrow .qs{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}.qrow .qa{font-weight:600}.qrow .qid{font-size:12px;color:var(--primary-600);font-weight:600}.qmiss{display:flex;flex-direction:column;align-items:center;gap:4px;padding:18px 12px;text-align:center}.qmiss b{font-size:13px}.qmiss p{font-size:12px;color:var(--muted)}`;
const S_TABLE = `.tabs{display:flex;gap:2px;border-bottom:1px solid var(--line);padding:0 4px}.tab{position:relative;display:flex;align-items:center;gap:6px;height:40px;padding:0 14px;font-size:13px;color:var(--ink-2);border-radius:8px 8px 0 0}.tab:hover{color:var(--primary-600);background:var(--primary-50)}.tab em{font:600 11px/1 var(--font-mono);padding:3px 6px;border-radius:99px;background:var(--neutral-bg);color:var(--ink-2);font-style:normal}.tab.on{color:var(--primary-600);font-weight:650}.tab.on em{background:var(--primary-100);color:var(--primary-600)}.tab.on:after{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:2px;border-radius:2px;background:var(--primary)}
.tscroll{overflow:auto;scrollbar-width:thin}.tbl{width:100%;border-collapse:collapse;table-layout:fixed}.tbl th{padding:10px;text-align:left;font-size:11.5px;font-weight:600;color:var(--muted);background:var(--surface-2);border-bottom:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tbl td{padding:9px 10px;border-bottom:1px solid var(--line);font-size:12.5px;vertical-align:middle;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tbl tbody tr:last-child td{border-bottom:0}.tbl tbody tr:hover{background:#f7f8ff}.tbl .r{text-align:right}.tbl th:first-child,.tbl td:first-child{padding-left:16px}.tbl th:last-child,.tbl td:last-child{padding-right:16px}.cust{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.city{display:block;font-size:11.5px;color:var(--muted);font-weight:400}.tbar{display:flex;align-items:center;gap:8px;padding:11px 16px;flex-wrap:wrap}.tbar span{font-size:12px;color:var(--muted)}.tfoot{padding:10px 16px 13px;font-size:11.5px;color:var(--muted);border-top:1px solid var(--line)}`;
const S_DETAIL = `.dgrid{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:12px;align-items:start}.dcol{display:flex;flex-direction:column;gap:12px;min-width:0}.steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:2px}.steps li{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:5px;padding:2px 2px 0}.steps li:before{content:"";position:absolute;top:15px;left:calc(-50% + 19px);right:calc(50% + 19px);height:2px;border-radius:2px;background:var(--line-strong)}.steps li:first-child:before{display:none}.steps li.done:before,.steps li.now:before{background:linear-gradient(90deg,var(--primary),var(--violet))}.sd{position:relative;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--surface-2);border:1.5px solid var(--line-strong);color:#98a3bd;z-index:1;font:600 11.5px/1 var(--font-mono)}.sd .ic{width:14px;height:14px}.steps .done .sd{background:linear-gradient(180deg,#5a52ea,var(--primary));border-color:transparent;color:#fff}.steps .now .sd{background:#fff;color:var(--primary);border:2px solid var(--primary)}.steps .err .sd{background:var(--danger-bg);color:var(--danger);border-color:#f0b9c0}.steps b{font-size:12px;font-weight:600;white-space:nowrap}.steps li.todo b{color:var(--muted);font-weight:500}.steps small{font-size:11px;color:var(--muted);white-space:nowrap}
.mini{width:100%;border-collapse:collapse}.mini th{padding:0 0 8px;text-align:left;font-size:11.5px;color:var(--muted);font-weight:600;border-bottom:1px solid var(--line)}.mini td{padding:10px 0;border-bottom:1px solid var(--line);font-size:12.5px;vertical-align:top}.mini .r{text-align:right}.mini b{font-weight:600}.mini small{display:block;color:var(--muted);font-size:11.5px;margin-top:2px}.sums{display:flex;flex-direction:column;gap:6px;padding-top:9px;font-size:12.5px;color:var(--ink-2)}.sums span{display:flex;justify-content:space-between}.sums b{font-weight:600;color:var(--ink)}.sums .tot{padding-top:8px;border-top:1px dashed var(--line-strong);font-weight:600;color:var(--ink)}.sums .tot b{font-size:17px;color:var(--primary-600)}
.info{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 16px}.info div{min-width:0}.info .wide{grid-column:1/-1}.info dt{font-size:11.5px;color:var(--muted);margin-bottom:2px}.info dd{font-size:12.5px;font-weight:500;overflow-wrap:anywhere}
.log{display:flex;flex-direction:column}.log li{position:relative;padding:0 0 13px 19px}.log li:last-child{padding-bottom:0}.log li:before{content:"";position:absolute;left:3px;top:5px;width:9px;height:9px;border-radius:50%;background:var(--line-strong)}.log li:not(:last-child):after{content:"";position:absolute;left:7px;top:17px;bottom:0;width:1px;background:var(--line)}.log li.ok:before{background:var(--primary)}.log li.warn:before{background:#d98a1d}.log li.bad:before{background:var(--danger)}.log b{display:block;font-size:12.5px;font-weight:600}.log small{display:block;margin-top:1px;font-size:11.5px;color:var(--muted);line-height:1.5}`;
const S_DRAWER = `.drw{display:flex;flex-direction:column;height:100vh;background:var(--surface);overflow:hidden}.drw-h{display:flex;align-items:center;gap:11px;padding:14px 18px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,#fafbff,#fff);flex:none}.drw-ic{width:35px;height:35px;border-radius:11px;display:grid;place-items:center;background:var(--primary-50);color:var(--primary);flex:none}.drw-h h2{font-size:15.5px;font-weight:680}.drw-h p{margin-top:2px;font-size:12px;color:var(--muted)}.drw-h p .mono{color:var(--ink-2)}.drw-b{flex:1;min-height:0;overflow:auto;padding:13px 18px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}.drw-f{display:flex;align-items:center;gap:8px;padding:11px 18px;border-top:1px solid var(--line);background:var(--surface-2);flex:none}
.fld{display:flex;flex-direction:column;gap:5px;min-width:0}.fld span{font-size:12px;font-weight:600;color:var(--ink-2)}.fld em{color:var(--danger);font-style:normal}.fld input,.fld select,.fld textarea{width:100%;height:36px;padding:0 10px;border-radius:9px;border:1px solid var(--line-strong);background:#fff;font-size:12.5px;color:var(--ink);outline:0}.fld textarea{height:60px;padding:8px 10px;resize:none;line-height:1.5}.fld input::placeholder,.fld textarea::placeholder{color:#96a1bb}.fld input:focus,.fld select:focus,.fld textarea:focus{border-color:var(--primary)}.fld-msg{font-size:11.5px;color:var(--muted);line-height:1.45;margin:-4px 0 0}.fld.bad input{border-color:var(--danger)}.frow{display:grid;grid-template-columns:1fr 1fr;gap:10px}.chk{display:flex;align-items:center;gap:9px;padding:8px 11px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line);cursor:pointer}.chk input{width:16px;height:16px;accent-color:var(--primary);margin:0;flex:none}.chk b{display:block;font-size:12.5px;font-weight:600}.chk small{display:block;font-size:11.5px;color:var(--muted);font-weight:400}.dsum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:9px 12px;border-radius:11px;background:var(--surface-2);border:1px solid var(--line)}.dsum small{display:block;font-size:11px;color:var(--muted);margin-bottom:2px}.dsum b{display:block;font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}[data-bad] input{border-color:var(--danger);box-shadow:0 0 0 3px #cf3f4c22}[data-bad] input:focus{border-color:var(--danger)}`;
const S_RESULT = `.rgrid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:12px;align-items:start}.rside{display:flex;flex-direction:column;gap:12px;min-width:0}.rmain{padding:20px 22px;display:flex;flex-direction:column;gap:15px;background:linear-gradient(180deg,#fff,#fbfbff)}.rhero{display:flex;align-items:center;gap:15px}.rcheck{width:72px;height:72px;flex:none}.rcheck path{stroke-dasharray:60}@keyframes adcheck{from{stroke-dashoffset:60}}.rhero h2{font-size:20px;font-weight:680;letter-spacing:-.01em}.rhero p{margin-top:4px;font-size:12.5px;color:var(--muted)}.seal{width:42px;height:42px;margin-left:auto;flex:none}
.rinfo{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}.rinfo div{background:var(--surface);padding:10px 12px;min-width:0}.rinfo .wide{grid-column:span 2}.rinfo dt{font-size:11.5px;color:var(--muted);margin-bottom:2px}.rinfo dd{font-size:13px;font-weight:600;overflow-wrap:anywhere}
.slip{border:1px dashed var(--line-strong);border-radius:12px;padding:12px 14px;background:repeating-linear-gradient(180deg,#fff 0 26px,#fafbff 26px 27px)}.slip .row{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:3px 0;color:var(--muted)}.slip .row b{font-weight:600;color:var(--ink);text-align:right}.code{height:32px;margin:8px 0 5px;border-radius:2px;background:repeating-linear-gradient(90deg,#111a33 0 2px,transparent 2px 4px,#111a33 4px 5px,transparent 5px 8px,#111a33 8px 11px,transparent 11px 13px);opacity:.82}.nex{display:flex;flex-direction:column;gap:8px}.nex div{display:flex;align-items:center;gap:9px;font-size:12.5px}.nex i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--primary-50);color:var(--primary-600);font:600 10.5px/1 var(--font-mono);font-style:normal;flex:none}`;
const S_EXC = `.egrid{display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);gap:12px;align-items:start}.bars{display:flex;flex-direction:column;gap:11px}.bar-row{display:grid;grid-template-columns:78px minmax(0,1fr) 34px;align-items:center;gap:9px;font-size:12px}.bar-trk{height:8px;border-radius:99px;background:var(--neutral-bg);overflow:hidden}.bar-fil{height:100%;border-radius:99px;background:linear-gradient(90deg,var(--primary),var(--violet))}.bar-row b{text-align:right;font-variant-numeric:tabular-nums;font-size:12px}`;
const S_SPEC = `.spec{height:100vh;overflow:auto;padding:18px 30px 24px;display:flex;flex-direction:column;gap:12px;background:radial-gradient(900px 400px at 85% -140px,#e3e6ff,transparent 60%),var(--bg);scrollbar-width:thin}.shead{display:flex;align-items:center;gap:12px}.shead .lg{width:34px;height:34px;border-radius:10px}.shead b{display:block;font-size:18px;font-weight:680}.shead small{display:block;margin-top:2px;font:500 10.5px var(--font-mono);letter-spacing:.05em;color:var(--muted)}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-l);padding:12px 15px;min-width:0}.pt{display:flex;align-items:baseline;gap:8px;margin-bottom:9px}.pt h3{font-size:13.5px;font-weight:680}.pt small{font-size:11.5px;color:var(--muted)}.rules{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.rule{display:flex;flex-direction:column;gap:2px;padding:9px 11px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line)}.rule i{font:650 10px var(--font-mono);color:var(--primary);font-style:normal;letter-spacing:.06em}.rule b{font-size:12.5px}.rule p{font-size:11.5px;color:var(--ink-2);line-height:1.5}
.sws{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:7px}.swc{border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#fff}.swchip{height:26px}.swmeta{padding:3px 6px 4px;line-height:1.35}.swmeta b{display:block;font:600 9px var(--font-mono);color:var(--ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.swmeta small{display:block;font:500 9px var(--font-mono);color:var(--muted)}
.duo{display:grid;grid-template-columns:1.1fr 1fr;gap:12px}.trow{display:flex;align-items:baseline;gap:12px;padding:4px 0;border-bottom:1px dashed var(--line)}.trow:last-child{border:0}.tspec{width:118px;flex:none;font:500 10.5px var(--font-mono);color:var(--muted)}.sd1{font-size:24px;font-weight:680;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.sd2{font-size:19px;font-weight:680}.sd3{font-size:13.5px;font-weight:650}.sd4{font-size:13px}.sd5{font-size:12px;color:var(--muted)}.sd6{font:500 12px var(--font-mono);color:var(--primary-600)}
.sp-row{display:flex;align-items:flex-end;gap:13px;padding:2px 0 9px;border-bottom:1px dashed var(--line)}.sp{display:flex;flex-direction:column;align-items:center;gap:4px;font:500 10px var(--font-mono);color:var(--muted)}.sp i{display:block;width:18px;border-radius:4px;background:linear-gradient(180deg,var(--violet),var(--primary))}.chips{display:flex;gap:9px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px dashed var(--line)}.rsw{width:28px;height:28px;border:1.5px solid var(--primary);background:var(--primary-50)}.rsw.s1{border-radius:6px}.rsw.s2{border-radius:10px}.rsw.s3{border-radius:14px}.rsw.s4{border-radius:50%}.shw{width:52px;height:30px;border-radius:10px;background:#fff;border:1px solid var(--line)}.shw.a{}.shw.b{}.mchip{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:99px;background:var(--primary-50);color:var(--primary-600);font:600 11px var(--font-mono)}
.sem{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:14px}.sem h4{font-size:12.5px;font-weight:650;margin:0 0 6px}.sem li{display:flex;gap:7px;align-items:flex-start;font-size:12px;color:var(--ink-2);line-height:1.5;margin-bottom:4px}.sem li i{width:6px;height:6px;border-radius:50%;background:var(--line-strong);margin-top:6px;flex:none}.sem li.y i{background:var(--ok)}.sem li.n i{background:var(--danger)}.semrow{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-2);margin-bottom:4px}
.cgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;align-items:start}.cbox{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-l);padding:11px 13px;min-width:0;display:flex;flex-direction:column;gap:8px}.cbox h4{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:680;margin:0}.cbox h4 em{font:600 9.5px var(--font-mono);font-style:normal;letter-spacing:.04em;color:var(--primary-600);background:var(--primary-50);padding:2px 6px;border-radius:6px}.cbox h4 small{margin-left:auto;font:500 10px var(--font-mono);color:var(--muted)}.crow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cnote{font-size:11.5px;color:var(--muted);line-height:1.5}.csep{height:1px;background:var(--line);margin:0}.mini2{width:100%;border-collapse:collapse}.mini2 th{text-align:left;font-size:11px;color:var(--muted);font-weight:600;padding:0 0 5px;border-bottom:1px solid var(--line)}.mini2 td{padding:5px 0;border-bottom:1px solid var(--line);font-size:12px}.mini2 tr:last-child td{border-bottom:0}.mini2 .r{text-align:right}.cfoot{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted);padding:0 4px}.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:5px;padding:10px}.empty img{width:140px;height:auto;border-radius:10px}.empty b{font-size:13px}.empty p{font-size:12px;color:var(--muted);max-width:230px}`;
const S_MINI = `.kpi-icoX{}`;
const S_RESP = `@media(max-width:1340px){.app{grid-template-columns:192px minmax(0,1fr)}.c-chan,.c-sku,.c-own{display:none}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.grid2,.dgrid,.rgrid,.egrid{grid-template-columns:minmax(0,1fr)}.hero p{max-width:420px}.srch{width:230px}.sws{grid-template-columns:repeat(4,minmax(0,1fr))}.cgrid{grid-template-columns:repeat(2,minmax(0,1fr))}.duo,.sem{grid-template-columns:minmax(0,1fr)}}`;
const css = (...seg: string[]): string => seg.join('');
const APP_BASE = (): string => css(S_RESET, S_SHELL, S_UI, S_RESP);
const CSS_OVER = css(APP_BASE(), S_OVER);
const CSS_TABLE = css(APP_BASE(), S_TABLE);
const CSS_DETAIL = css(APP_BASE(), S_DETAIL);
const CSS_DETAIL_EX = css(APP_BASE(), S_DETAIL, S_FB);
const CSS_RESULT = css(APP_BASE(), S_RESULT);
const CSS_EXC = css(APP_BASE(), S_OVER, S_TABLE, S_EXC, ".rside{display:flex;flex-direction:column;gap:12px;min-width:0}");
const CSS_DRAWER = css(S_RESET, S_UI, S_DRAWER, S_FB, ".xbtn{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;color:var(--muted);flex:none}");
const CSS_TOKEN = css(S_RESET, S_SPEC, S_UI, S_RESP);
const CSS_COMPONENTS = css(S_RESET, S_SPEC, S_UI, S_OVER, S_TABLE, S_DETAIL, S_DRAWER, S_FB, S_RESP);
const page = (title: string, html: string, sheet: string): string => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${sheet}</style></head><body>${html.replace(/>\s*\n\s*</g, '><').replace(/\n\s*/g, ' ')}</body></html>`;

/* ------------------------------------------------------------------ *
 * 原创内联 SVG 图标（24 栅格，1.8 描边）
 * ------------------------------------------------------------------ */
const ICONS: Record<string, string> = {
  wave: '<path d="M3.5 14.5c3-6 6.5-6 9.5-.5s5.5 4.5 7.5 1"/><circle cx="17.5" cy="7" r="1.9" fill="currentColor" stroke="none"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><circle cx="4" cy="6" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.1" fill="currentColor" stroke="none"/>',
  alert: '<path d="M12 4 21 20H3L12 4Z"/><path d="M12 10v4.5"/><path d="M12 17.4h.01"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/>',
  search: '<circle cx="11" cy="11" r="6.8"/><path d="m20 20-3.6-3.6"/>',
  truck: '<path d="M3 6.5h11v10H3z"/><path d="M14 9.5h3.6l3 3v4H14z"/><circle cx="7.2" cy="18" r="1.7"/><circle cx="17" cy="18" r="1.7"/>',
  check: '<path d="m5 12.6 4.2 4L19 7.2"/>',
  shield: '<path d="M12 3 5 6v5c0 4.4 3 8.2 7 10 4-1.8 7-5.6 7-10V6Z"/><path d="m9 12 2.2 2.2L15 10"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bolt: '<path d="M13 3 5 13.5h5.5L10 21l8-10.5h-5.5Z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 5h11l-2 3.5L16 12H5"/>',
  box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z"/><path d="m4 7.5 8 4.5 8-4.5"/><path d="M12 12v9"/>',
  pin: '<path d="M12 21s6.5-5.6 6.5-10.4A6.5 6.5 0 0 0 5.5 10.6C5.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.2"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
};
const ic = (name: string, cls = ''): string => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24">${ICONS[name] ?? ICONS.layers}</svg>`;

/* ------------------------------------------------------------------ *
 * 演示数据（全部为虚构演示数据）
 * ------------------------------------------------------------------ */
type Order = {
  id: string; cust: string; chan: string; city: string; sku: string; qty: number; amt: number;
  stage: string; date: string; wh: string; addr: string; owner: string; carrier: string; tracking: string;
  urgent?: boolean; issue?: string; age?: string;
};

const ORDERS: Order[] = [
  { id: 'SO-24817', cust: '杭州青禾连锁', chan: '直营网店', city: '杭州', sku: '冷萃茶礼盒 · 12 入', qty: 3, amt: 894, stage: '待审核', date: '11-15 09:24', wh: '华东一仓', addr: '浙江省杭州市滨江区江南大道 588 号 3 层', owner: '林可', carrier: '—', tracking: '—' },
  { id: 'SO-24816', cust: '上海拾光书店', chan: '小程序', city: '上海', sku: '挂耳咖啡 · 深烘 20 包', qty: 6, amt: 768, stage: '待发货', date: '11-15 09:02', wh: '华东一仓', addr: '上海市徐汇区衡山路 890 号 1 层', owner: '周岚', carrier: '—', tracking: '—' },
  { id: 'SO-24815', cust: '苏州木白家居', chan: '分销渠道', city: '苏州', sku: '原木香薰礼盒', qty: 2, amt: 516, stage: '已发货', date: '11-15 08:47', wh: '华东二仓', addr: '江苏省苏州市姑苏区人民路 1208 号', owner: '林可', carrier: '顺丰速运', tracking: 'SF1420381952' },
  { id: 'SO-24814', cust: '南京栖霞食品', chan: '直营网店', city: '南京', sku: '冷萃茶礼盒 · 12 入', qty: 5, amt: 1490, stage: '待审核', date: '11-15 08:31', wh: '华东二仓', addr: '江苏省南京市栖霞区仙林大道 168 号', owner: '周岚', carrier: '—', tracking: '—', urgent: true },
  { id: 'SO-24813', cust: '宁波甬味餐饮', chan: '分销渠道', city: '宁波', sku: '挂耳咖啡 · 深烘 20 包', qty: 12, amt: 1536, stage: '待审核', date: '11-15 08:05', wh: '华东一仓', addr: '浙江省宁波市鄞州区中山东路 1088 号', owner: '林可', carrier: '—', tracking: '—' },
  { id: 'SO-24812', cust: '无锡运河文创', chan: '小程序', city: '无锡', sku: '原木香薰礼盒', qty: 4, amt: 1032, stage: '待发货', date: '11-14 21:36', wh: '华东二仓', addr: '江苏省无锡市梁溪区清名桥 27 号', owner: '周岚', carrier: '—', tracking: '—' },
  { id: 'SO-24811', cust: '合肥庐阳百货', chan: '直营网店', city: '合肥', sku: '便携茶具套装', qty: 1, amt: 328, stage: '异常', date: '11-14 20:18', wh: '华东一仓', addr: '安徽省合肥市庐阳区长江中路 98 号', owner: '待认领', carrier: '—', tracking: '—', urgent: true },
  { id: 'SO-24810', cust: '常州新北生活', chan: '直营网店', city: '常州', sku: '便携茶具套装', qty: 2, amt: 656, stage: '已发货', date: '11-14 19:42', wh: '华东一仓', addr: '江苏省常州市新北区通江中路 268 号', owner: '林可', carrier: '京东物流', tracking: 'JD0093716284' },
];

const EXCS: Order[] = [
  { id: 'SO-24811', cust: '合肥庐阳百货', chan: '直营网店', city: '合肥', sku: '便携茶具套装', qty: 1, amt: 328, stage: '异常', date: '11-14 20:18', wh: '华东一仓', addr: '安徽省合肥市庐阳区长江中路 98 号', owner: '待认领', carrier: '—', tracking: '—', issue: '库存不足', age: '2 小时', urgent: true },
  { id: 'SO-24809', cust: '温州瓯江商贸', chan: '分销渠道', city: '温州', sku: '冷萃茶礼盒 · 12 入', qty: 2, amt: 596, stage: '异常', date: '11-15 07:40', wh: '华东二仓', addr: '浙江省温州市鹿城区府东路 9 号（门牌缺失）', owner: '周岚', carrier: '—', tracking: '—', issue: '地址异常', age: '1.5 小时' },
  { id: 'SO-24808', cust: '嘉兴南湖旅舍', chan: '小程序', city: '嘉兴', sku: '挂耳咖啡 · 深烘 20 包', qty: 4, amt: 512, stage: '异常', date: '11-15 08:26', wh: '华东一仓', addr: '浙江省嘉兴市南湖区南溪路 66 号', owner: '林可', carrier: '顺丰速运', tracking: '—', issue: '超时未揽收', age: '48 分钟' },
  { id: 'SO-24807', cust: '绍兴兰亭茶室', chan: '直营网店', city: '绍兴', sku: '原木香薰礼盒', qty: 1, amt: 258, stage: '异常', date: '11-15 08:58', wh: '华东二仓', addr: '浙江省绍兴市柯桥区山阴路 12 号', owner: '待认领', carrier: '—', tracking: '—', issue: '改址待确认', age: '32 分钟' },
];

const SEED = ORDERS[0];
const DATA: Record<string, unknown> = {
  q: 'SO-24817',
  orders: ORDERS,
  exceptions: EXCS,
  selected: { ...SEED },
  pages: {
    'ad-f-ship': { form: { receiver: '周岚', phone: '138 0013 2046', carrier: '顺丰速运', tracking: '', wh: '华东一仓', note: '', express: false, msg: '填写承运商与运单号后提交，可参考 SF1420381952。' } },
  },
};

/* ------------------------------------------------------------------ *
 * 素材（纯 ASCII SVG → base64，符合 validImage）
 * ------------------------------------------------------------------ */
const svgAsset = (xml: string): string => `data:image/svg+xml;base64,${btoa(xml)}`;
const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#4f46e5"/><path d="M11 39c8-15 17-15 25-2s13 8 17 1" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="45" cy="19" r="5" fill="#a5b4fc"/></svg>';
const EMPTY_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 96"><rect x="26" y="28" width="108" height="54" rx="13" fill="#eef0ff" stroke="#c7caf8" stroke-width="2"/><path d="M26 45h108" stroke="#c7caf8" stroke-width="2" fill="none"/><rect x="60" y="52" width="40" height="8" rx="4" fill="#c7caf8"/><circle cx="130" cy="22" r="10" fill="#7c5cff"/><circle cx="35" cy="20" r="6" fill="#a5b4fc"/><path d="m122 60 6 6 10-12" fill="none" stroke="#0f8a6c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SEAL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#fdecee" stroke="#cf3f4c" stroke-width="3" stroke-dasharray="5 3"/><path d="m21 33 8 8 15-17" fill="none" stroke="#cf3f4c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const LOGO = svgAsset(LOGO_SVG);
const EMPTY = svgAsset(EMPTY_SVG);
const SEAL = svgAsset(SEAL_SVG);

const ASSETS: Asset[] = [
  { id: 'ad-asset-logo', name: '品牌标 · 澜图 LANTU', kind: 'svg', data: LOGO, tags: ['品牌', '标识'], favorite: true },
  { id: 'ad-asset-empty', name: '空状态插画 · 空托盘', kind: 'svg', data: EMPTY, tags: ['插画', '空状态'] },
  { id: 'ad-asset-seal', name: '印章 · 已验视', kind: 'svg', data: SEAL, tags: ['印章', '结果页'] },
];

/* ------------------------------------------------------------------ *
 * 可复用组件（库：项目组件；页面实例带 data-ds-component）
 * ------------------------------------------------------------------ */
const LIB = '项目组件';
const COMPONENTS: ComponentDef[] = [
  {
    id: 'ad-comp-btn', name: '按钮 Button', library: LIB, version: 2,
    description: '主操作 / 次操作 / 幽灵 / 浅底 / 危险；高 34px，紧凑 28px。',
    props: { text: '主要操作' },
    html: '<button type="button" class="btn pri">{{text}}</button>',
    variants: {
      次要: '<button type="button" class="btn sec">{{text}}</button>',
      幽灵: '<button type="button" class="btn ghost">{{text}}</button>',
      浅底: '<button type="button" class="btn soft">{{text}}</button>',
      危险: '<button type="button" class="btn dng">{{text}}</button>',
      紧凑: '<button type="button" class="btn pri sm">{{text}}</button>',
    },
  },
  {
    id: 'ad-comp-status', name: '状态标签 Status', library: LIB, version: 2,
    description: '文案 + 色点 + 浅底色，状态三重编码。',
    props: { text: '待审核' },
    html: '<span class="pill pw">{{text}}</span>',
    variants: {
      待发货: '<span class="pill pi">{{text}}</span>',
      已发货: '<span class="pill po">{{text}}</span>',
      异常: '<span class="pill pd">{{text}}</span>',
      加急: '<span class="pill pv">{{text}}</span>',
    },
  },
  {
    id: 'ad-comp-kpi', name: '指标卡 KPI', library: LIB, version: 1,
    description: '12px 标签 + 26px 等宽数字 + 11.5px 环比说明，可带迷你趋势线。',
    props: { label: '当前订单', value: '8', unit: '单', note: '较昨日 +2' },
    html: '<article class="card kpi"><div class="k-top"><span class="k-ico"><svg class="ic" viewBox="0 0 24 24"><path d="M5 19V10M12 19V5M19 19v-6"/></svg></span>{{label}}</div><div class="k-val">{{value}}<small>{{unit}}</small></div><div class="k-foot">{{note}}</div></article>',
  },
  {
    id: 'ad-comp-field', name: '表单字段 Field', library: LIB, version: 1,
    description: '标签 + 36px 输入控件；聚焦 2px 靛蓝描边，校验失败转红并显示原因。',
    props: { label: '收货人', hint: '请输入姓名' },
    html: '<label class="fld"><span>{{label}}</span><input type="text" placeholder="{{hint}}"></label>',
    variants: {
      必填: '<label class="fld"><span>{{label}} <em>*</em></span><input type="text" placeholder="{{hint}}"></label>',
      校验失败: '<label class="fld bad"><span>{{label}} <em>*</em></span><input type="text" placeholder="{{hint}}"></label>',
    },
  },
  {
    id: 'ad-comp-steps', name: '步骤条 Steps', library: LIB, version: 1,
    description: '四节点履约进度：done 渐变实心、now 描边高亮、todo 置灰、err 冻结。',
    props: { a: '下单成功', b: '审核通过', c: '仓库发货', d: '客户签收' },
    html: '<ol class="steps"><li class="done"><span class="sd"><svg class="ic" viewBox="0 0 24 24"><path d="m5 12.6 4.2 4L19 7.2"/></svg></span><b>{{a}}</b><small>已完成</small></li><li class="now"><span class="sd">2</span><b>{{b}}</b><small>进行中</small></li><li class="todo"><span class="sd">3</span><b>{{c}}</b><small>待处理</small></li><li class="todo"><span class="sd">4</span><b>{{d}}</b><small>待处理</small></li></ol>',
  },
  {
    id: 'ad-comp-alert', name: '提示条 Alert', library: LIB, version: 1,
    description: '内联说明与校验反馈；信息 / 警示 / 危险 / 成功四种语义。',
    props: { text: '请填写完整的必填项后再提交。' },
    html: '<div class="alert w"><span>{{text}}</span></div>',
    variants: {
      危险: '<div class="alert d"><span>{{text}}</span></div>',
      成功: '<div class="alert o"><span>{{text}}</span></div>',
      信息: '<div class="alert"><span>{{text}}</span></div>',
    },
  },
  {
    id: 'ad-comp-empty', name: '空状态 Empty', library: LIB, version: 1,
    description: '原创空托盘插画 + 一句原因 + 一个恢复动作。',
    props: { title: '暂无匹配订单', desc: '清空筛选条件或更换关键词后重试。' },
    html: '<div class="empty"><img src="' + EMPTY + '" alt="空托盘插画"><b>{{title}}</b><p>{{desc}}</p></div>',
  },
];

/* ------------------------------------------------------------------ *
 * 小工具
 * ------------------------------------------------------------------ */
const TONE: Record<string, string> = { 待审核: 'pw', 待发货: 'pi', 已发货: 'po', 异常: 'pd' };
const pill = (stage: string, inner = ''): string => `<span class="pill ${TONE[stage] ?? ''}">${inner || stage}</span>`;
/** 数据绑定文本：默认内置当前演示快照文字，预览时由 bridge 按所选订单回写。 */
const bd = (path: string, text: string | number, cls = ''): string => `<span${cls ? ` class="${cls}"` : ''} data-ds-bind="${path}">${text}</span>`;

/* ------------------------------------------------------------------ *
 * 共享外壳与图表
 * ------------------------------------------------------------------ */
type Nav = 'overview' | 'orders' | 'exception' | 'system';
const NAV: [Nav, string, string, string, string, string][] = [
  ['overview', 'ad-nav-overview', '履约总览', 'grid', 'ad-f-overview', ''],
  ['orders', 'ad-nav-orders', '订单列表', 'list', 'ad-f-orders', '8'],
  ['exception', 'ad-nav-exception', '异常工作台', 'alert', 'ad-f-exception', '1'],
  ['system', 'ad-nav-system', '组件与规范', 'book', 'ad-f-components', ''],
];

const brand = (): string => `<div class="brand"><span class="lg">${ic('wave')}</span><div><b>澜图履约中台</b><small>LANTU FULFILLMENT OS</small></div></div>`;

function side(active: Nav): string {
  const item = ([key, id, label, icon, , badge]: (typeof NAV)[number]): string =>
    `<button type="button" data-ds-id="${id}"${key === active ? ' class="on" aria-current="page"' : ''}>${ic(icon)}${label}${badge ? `<em${key === 'exception' ? ' class="hot"' : ''}>${badge}</em>` : ''}</button>`;
  return `<aside class="side" aria-label="侧栏导航"><div class="nav"><small>履约运营</small>${item(NAV[0])}${item(NAV[1])}${item(NAV[2])}<small>设计协作</small>${item(NAV[3])}</div><div class="who"><span class="av">林</span><div><b>林可</b><small>履约运营 · 华东仓</small></div></div></aside>`;
}

function top(crumbs: string[], extra = ''): string {
  return `<header class="top"><div class="crumb">${crumbs.map((c, i) => i === crumbs.length - 1 ? `<b>${c}</b>` : `<span>${c}</span>${ic('chevron')}`).join('')}</div>${extra}</header>`;
}

function shell(active: Nav, crumbs: string[], main: string, extra = ''): string {
  return `<div class="app">${main}${top(crumbs, extra)}${side(active)}${brand()}</div>`;
}

function smooth(vals: number[], x0: number, x1: number, topY: number, botY: number, max: number) {
  const pts = vals.map((v, i) => [x0 + (x1 - x0) * i / (vals.length - 1), botY - (botY - topY) * v / max] as [number, number]);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return { d, pts };
}

function trendSvg(): string {
  const vals = [96, 118, 104, 132, 127, 148, 141], ab = [12, 9, 15, 11, 8, 13, 6];
  const days = ['11-09', '11-10', '11-11', '11-12', '11-13', '11-14', '11-15'];
  const x0 = 42, x1 = 696, topY = 18, botY = 152, max = 200;
  const main = smooth(vals, x0, x1, topY, botY, max), bad = smooth(ab, x0, x1, topY, botY, max);
  const yOf = (v: number) => (botY - (botY - topY) * v / max).toFixed(1);
  const ticks = [200, 150, 100, 50, 0].map(t =>
    `<line class="gl" x1="${x0}" x2="700" y1="${yOf(t)}" y2="${yOf(t)}"/><text class="ax" x="34" y="${(+yOf(t) + 3.5).toFixed(1)}" text-anchor="end">${t}</text>`).join('');
  const xs = days.map((d, i) => `<text class="ax" x="${(x0 + (x1 - x0) * i / 6).toFixed(0)}" y="176" text-anchor="middle">${d}</text>`).join('');
  const lastY = main.pts[6][1];
  const tipY = (lastY - 34).toFixed(1);
  return `<svg class="chart" viewBox="0 0 720 190" role="img" aria-label="近 7 日履约单量与异常单量折线图">
<defs><linearGradient id="adg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f46e5" stop-opacity=".24"/><stop offset="1" stop-color="#4f46e5" stop-opacity="0"/></linearGradient></defs>
${ticks}
<line class="gld" x1="${x0}" x2="700" y1="${yOf(100)}" y2="${yOf(100)}"/>
<path class="area" d="${main.d} L${x1} ${botY} L${x0} ${botY} Z"/>
<path class="lnp" d="${main.d}"/>
<path class="lnv" d="${bad.d}"/>
<circle class="dotv" cx="696" cy="${bad.pts[6][1].toFixed(1)}" r="3.2"/>
<circle class="dotp" cx="696" cy="${lastY.toFixed(1)}" r="4.4"/>
<circle class="dotp" cx="${main.pts[0][0]}" cy="${main.pts[0][1].toFixed(1)}" r="3.6"/>
<rect class="tip" x="640" y="${tipY}" width="58" height="22" rx="7"/>
<text class="tipt" x="669" y="${(+tipY + 15).toFixed(1)}" text-anchor="middle">141 单</text>
${xs}
</svg>`;
}

function donut(): { svg: string; legend: string } {
  const rows: [string, number, string][] = [['待审核', 3, '#d98a1d'], ['待发货', 2, '#4f46e5'], ['已发货', 2, '#7c5cff'], ['异常', 1, '#cf3f4c']];
  const C = 2 * Math.PI * 50;
  let off = 0;
  const segs = rows.map(([, v, c]) => {
    const len = v / 8 * C - 2.4;
    const s = `<circle cx="66" cy="66" r="50" transform="rotate(-90 66 66)" stroke="${c}" stroke-dasharray="${len.toFixed(1)} ${(C - len).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}"/>`;
    off += v / 8 * C;
    return s;
  }).join('');
  return {
    svg: `<svg class="donut" viewBox="0 0 132 132" role="img" aria-label="订单状态分布环图"><circle cx="66" cy="66" r="50" stroke="#edf0f7"/>${segs}<text class="dnum" x="66" y="68" text-anchor="middle">8</text><text class="dlab" x="66" y="84" text-anchor="middle">当前订单</text></svg>`,
    legend: rows.map(([n, v, c]) => `<li><i style="background:${c}"></i><span>${n}</span><b>${v} 单</b><small>${(v / 8 * 100).toFixed(1)}%</small></li>`).join(''),
  };
}

const sparkPts = (vals: number[]): string => {
  const mn = Math.min(...vals), mx = Math.max(...vals);
  return vals.map((v, i) => `${(2 + i * 68 / (vals.length - 1)).toFixed(1)},${(22 - (v - mn) / (mx - mn) * 18).toFixed(1)}`).join(' ');
};

const kpiCard = (id: string, tone: string, icon: string, label: string, val: string, unit: string, note: string, sp: number[], overrides = ''): string =>
  `<article class="card kpi" data-ds-id="${id}" data-ds-component="ad-comp-kpi"${overrides ? ` data-ds-overrides='${overrides}'` : ''}><div class="k-top"><span class="k-ico${tone ? ' ' + tone : ''}">${ic(icon)}</span>${label}</div><svg class="spark${tone ? ' ' + tone : ''}" viewBox="0 0 72 26" aria-hidden="true"><polyline points="${sparkPts(sp)}" fill="none"/></svg><div class="k-val">${val}<small>${unit}</small></div><div class="k-foot">${note}</div></article>`;

/* ------------------------------------------------------------------ *
 * 页面：01 履约总览（frame.html + 「搜索」状态页）
 * ------------------------------------------------------------------ */
function searchBar(main: boolean): string {
  const btn = main
    ? `<button class="xbtn" type="button" data-ds-id="ad-q-clear" aria-label="清空搜索">${ic('x')}</button><button class="go" type="button" data-ds-id="ad-search">搜索</button>`
    : `<button class="xbtn" type="button" data-ds-id="ad-q-reset" aria-label="清空并返回总览">${ic('x')}</button>`;
  return `<span class="push"></span><div class="srch">${ic('search')}<input type="search" data-ds-id="${main ? 'ad-q' : 'ad-q2'}" data-ds-bind="q" value="SO-24817" placeholder="完整订单号，如 SO-24817" aria-label="订单号快查" autocomplete="off">${btn}</div><span class="chip">${ic('clock')}11-15 周三 · 演示数据</span><span class="av">林</span>`;
}

function overviewPage(): string {
  const dn = donut();
  const quick = [0, 3, 4, 1, 5].map(i => {
    const o = ORDERS[i];
    return `<button class="qrow" type="button" data-ds-id="ad-qk-${i}"><span class="mono qid">${o.id}</span><b>${o.cust}</b><span class="qs">${o.sku}</span>${pill(o.stage)}<span class="qa num">¥${o.amt}</span>${ic('chevron')}</button>`;
  }).join('');
  const main = `<main class="main">
  <section class="hero">
    <svg class="hero-art" width="300" height="200" viewBox="0 0 300 200" aria-hidden="true"><circle cx="210" cy="62" r="24" fill="#ffffff" fill-opacity=".15"/><circle cx="210" cy="62" r="50" fill="none" stroke="#ffffff" stroke-opacity=".2" stroke-width="2"/><circle cx="210" cy="62" r="78" fill="none" stroke="#ffffff" stroke-opacity=".12" stroke-width="2"/><path d="M118 168c30-34 62-34 92 0" fill="none" stroke="#ffffff" stroke-opacity=".22" stroke-width="2" stroke-linecap="round"/></svg>
    <div><h2>3 笔订单待审核，1 笔异常待解除</h2><p>先核对库存与地址，再填写承运商与运单号完成发货。全部为演示数据，不会提交真实物流。</p></div>
    <div class="push"><button class="btn light" type="button" data-ds-id="ad-start" data-ds-component="ad-comp-btn">处理待审核订单${ic('arrowRight')}</button><button class="btn glass" type="button" data-ds-id="ad-hero-ex">${ic('alert')}查看异常件</button></div>
  </section>
  <section class="kpis">
    ${kpiCard('ad-kpi-1', '', 'box', '当前订单', '8', '单', '较昨日 <b class="up">+2</b>', [5, 6, 4, 7, 6, 8, 8])}
    ${kpiCard('ad-kpi-2', 'w', 'clock', '待审核', '3', '单', '含 1 笔加急 · 2 小时内处理', [2, 1, 3, 2, 3, 2, 3])}
    ${kpiCard('ad-kpi-3', 'v', 'truck', '待发货', '2', '单', '库存已锁定，等待填写运单', [1, 2, 1, 3, 2, 2, 2])}
    ${kpiCard('ad-kpi-4', 'd', 'alert', '异常冻结', '1', '单', '需在 14:00 前解除', [0, 1, 0, 0, 2, 0, 1])}
  </section>
  <div class="grid2">
    <section class="card">
      <div class="card-h"><h3>近 7 日履约单量</h3><small>单位：单 · 11-09 至 11-15</small><span class="push"></span><span class="legend"><i class="sw" style="background:var(--primary)"></i>履约单量</span><span class="legend"><i class="sw" style="background:#d98a1d"></i>异常单量</span></div>
      <div class="card-b">${trendSvg()}</div>
    </section>
    <section class="card">
      <div class="card-h"><h3>订单状态分布</h3><small>当前 8 笔演示订单</small></div>
      <div class="card-b dwrap">${dn.svg}<ul class="dnl">${dn.legend}</ul></div>
    </section>
  </div>
  <div class="grid2">
    <section class="card">
      <div class="card-h"><h3>订单快查 · 待审核优先</h3><small>点击任意订单进入详情或发货抽屉</small><span class="push"></span><span class="chip">${ic('filter')}待审核 3 · 待发货 2</span></div>
      <div class="qlist">${quick}</div>
    </section>
    <section class="card">
      <div class="card-h"><h3>异常与提醒</h3><small>2 条待跟进</small></div>
      <div class="card-b stack">
        <div class="rem"><span class="ri">${ic('box')}</span><div><b>便携茶具套装 · 库存不足</b><small>合肥庐阳百货 SO-24811 已冻结 2 小时</small></div></div>
        <div class="rem"><span class="ri v">${ic('pin')}</span><div><b>温州瓯江商贸 · 地址异常</b><small>门牌信息缺失，等待运营与客户确认</small></div></div>
        <button class="btn soft" type="button" data-ds-id="ad-go-exception" data-ds-component="ad-comp-btn">进入异常工作台${ic('arrowRight')}</button>
      </div>
    </section>
  </div>
</main>`;
  return page('履约总览 · 澜图履约中台', shell('overview', ['履约运营', '履约总览'], main, searchBar(true)), CSS_OVER);
}

function overviewSearchPage(): string {
  const hits = ORDERS.map((o, i) =>
    `<button class="qrow" type="button" data-ds-id="ad-hit-${i}" data-ds-if="orders.${i}.id == $q"><span class="mono qid">${o.id}</span><b>${o.cust}</b><span class="qs">${o.sku}</span>${pill(o.stage)}<span class="qa num">¥${o.amt}</span>${ic('chevron')}</button>`).join('');
  let miss = `<div class="empty qmiss" data-ds-id="ad-hit-empty"><b>暂无匹配订单</b><p>请输入完整订单号，或更换关键词后重试。</p></div>`;
  for (let i = ORDERS.length - 1; i >= 0; i--) miss = `<div data-ds-if="orders.${i}.id != $q">${miss}</div>`;
  const main = `<main class="main">
  <div class="phead"><div><h1>订单快查</h1><p>输入完整订单号即时匹配 · 演示数据 8 笔</p></div><span class="push"></span><button class="btn sec sm" type="button" data-ds-id="ad-q-reset-2">清空搜索</button><button class="btn pri sm" type="button" data-ds-id="ad-all-orders" data-ds-component="ad-comp-btn">查看全部订单${ic('arrowRight')}</button></div>
  <section class="card">
    <div class="card-h"><h3>匹配结果</h3><small>关键词：<b class="mono" data-ds-bind="q">SO-24817</b></small><span class="push"></span><span class="chip">${ic('filter')}精确匹配</span></div>
    <div class="qlist big">${hits}</div>
    ${miss}
  </section>
  <section class="card"><div class="card-b"><p class="fs muted">${ic('search')} 修改上方搜索框会实时筛选；示例订单号：SO-24817、SO-24814、SO-24816、SO-24815、SO-24811。点「清空搜索」返回总览。</p></div></section>
</main>`;
  return page('订单快查 · 澜图履约中台', shell('overview', ['履约运营', '订单快查'], main, searchBar(false)), CSS_OVER);
}

/* ------------------------------------------------------------------ *
 * 页面：02 订单列表（frame.html 为「全部」，另 3 个状态页）
 * ------------------------------------------------------------------ */
type TabName = '全部' | '待审核' | '待发货' | '已发货';
function ordersPage(tab: TabName): string {
  const rows = ORDERS.map((o, i) => ({ o, i })).filter(({ o }) => tab === '全部' || o.stage === tab);
  const tabs: [TabName, string, number][] = [['全部', 'ad-tab-all', 8], ['待审核', 'ad-tab-review', 3], ['待发货', 'ad-tab-ship', 2], ['已发货', 'ad-tab-done', 2]];
  const tabsHtml = tabs.map(([label, id, count]) =>
    `<button class="tab${tab === label ? ' on' : ''}" type="button" data-ds-id="${id}" role="tab" aria-selected="${tab === label}">${label}<em>${count}</em></button>`).join('');
  const body = rows.map(({ o, i }) => {
    const label = o.stage === '待审核' ? '审核' : o.stage === '待发货' ? '发货' : o.stage === '已发货' ? '查看' : '处理';
    return `<tr><td><span class="mono">${o.id}</span></td><td><b class="cust">${o.cust}${o.urgent ? ' <span class="tag">加急</span>' : ''}</b><span class="city">${o.city}</span></td><td class="c-chan">${o.chan}</td><td class="c-sku">${o.sku}</td><td class="r num">×${o.qty}</td><td class="r num">¥${o.amt}</td><td>${pill(o.stage)}</td><td class="c-date num muted">${o.date}</td><td class="r"><button class="btn soft sm" type="button" data-ds-id="ad-o-${i}" data-ds-component="ad-comp-btn">${label}${ic('chevron')}</button></td></tr>`;
  }).join('');
  const main = `<main class="main">
  <div class="phead"><div><h1>订单列表</h1><p>演示快照 · 8 笔订单 · 状态变更会在详情与结果页实时回写</p></div><span class="push"></span><button class="btn sec sm" type="button" data-ds-id="ad-back-overview" data-ds-component="ad-comp-btn">${ic('arrowLeft')}返回总览</button></div>
  <div class="tabs" role="tablist" aria-label="按状态筛选订单">${tabsHtml}</div>
  <section class="card">
    <div class="tbar"><span>${ic('filter')} 按状态筛选 · 行尾按钮：待审核→详情，待发货→发货抽屉，已发货→结果页，异常→异常台</span><span class="push"></span><span class="chip">共 ${rows.length} 条 · 第 1 / 1 页</span></div>
    <div class="tscroll">
      <table class="tbl">
        <thead><tr><th style="width:116px">订单号</th><th>客户</th><th class="c-chan" style="width:92px">渠道</th><th class="c-sku" style="width:214px">商品</th><th class="r" style="width:56px">数量</th><th class="r" style="width:84px">金额</th><th style="width:92px">状态</th><th class="c-date" style="width:104px">下单时间</th><th class="r" style="width:88px">操作</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
    <p class="tfoot">页签切换整页状态副本，仅列出对应状态行；演示数据不会写入外部系统。</p>
  </section>
</main>`;
  return page(`订单列表 · ${tab}`, shell('orders', ['订单', '订单列表'], main), CSS_TABLE);
}

/* ------------------------------------------------------------------ *
 * 页面：03 订单详情（待审核 base + 「待发货」「已发货」状态）
 * ------------------------------------------------------------------ */
type DetailStage = '待审核' | '待发货' | '已发货';
const STEPS = ['下单成功', '审核通过', '仓库发货', '客户签收'];
function stepsOl(kinds: ('done' | 'now' | 'todo' | 'err')[], notes: string[]): string {
  return `<ol class="steps">${kinds.map((k, i) => `<li class="${k}"><span class="sd">${k === 'done' ? ic('check') : i + 1}</span><b>${STEPS[i]}</b><small>${notes[i]}</small></li>`).join('')}</ol>`;
}

function detailPage(stage: DetailStage): string {
  const review = stage === '待审核', done = stage === '已发货';
  const steps = review
    ? stepsOl(['done', 'now', 'todo', 'todo'], ['11-15 09:24', '待审核', '待发货', '待签收'])
    : stage === '待发货'
      ? stepsOl(['done', 'done', 'now', 'todo'], ['11-15 09:24', '已通过', '待发货', '待签收'])
      : stepsOl(['done', 'done', 'done', 'now'], ['11-15 09:24', '已通过', '已交接', '待签收']);
  const cta = review
    ? `<div class="card-h"><h3>下一步 · 运营审核</h3><span class="push"></span><span class="pill pw">待审核</span></div>
       <div class="card-b stack"><p class="fs muted">核对库存与收货地址；确认后打开发货抽屉，填写承运商与运单号即完成发货。</p>
         <div class="arow"><button class="btn pri" type="button" data-ds-id="ad-approve" data-ds-component="ad-comp-btn">${ic('shield')}审核通过并发货</button><button class="btn dng" type="button" data-ds-id="ad-hold" data-ds-component="ad-comp-btn">${ic('alert')}标记异常</button></div></div>`
    : stage === '待发货'
      ? `<div class="card-h"><h3>下一步 · 填写发货信息</h3><span class="push"></span><span class="pill pi">待发货</span></div>
         <div class="card-b stack"><p class="fs muted">库存已锁定。打开发货抽屉填写承运商与运单号，提交后订单更新为「已发货」。</p>
           <div class="arow"><button class="btn pri" type="button" data-ds-id="ad-ship-open" data-ds-component="ad-comp-btn">${ic('truck')}填写发货信息</button><button class="btn ghost sm" type="button" data-ds-id="ad-detail-back-2">${ic('arrowLeft')}稍后处理，返回列表</button></div></div>`
      : `<div class="card-h"><h3>已交接承运商</h3><span class="push"></span><span class="pill po">已发货</span></div>
         <div class="card-b stack"><p class="fs muted">客户将收到揽收通知，运单轨迹会在 2 小时内同步。</p>
           <div class="arow"><button class="btn pri" type="button" data-ds-id="ad-view-result" data-ds-component="ad-comp-btn">${ic('check')}查看发货结果</button><button class="btn ghost sm" type="button" data-ds-id="ad-ex-orders">${ic('list')}订单列表</button></div></div>`;
  const log = review
    ? `<li class="ok"><b>创建订单</b><small>${bd('selected.date', '11-15 09:24')} · ${bd('selected.chan', '直营网店')} 下单并完成支付</small></li><li><b>等待审核</b><small>已进入待审核队列 · SLA 2 小时</small></li>`
    : stage === '待发货'
      ? `<li class="ok"><b>创建订单</b><small>11-15 09:24 · 直营网店 下单并完成支付</small></li><li class="ok"><b>审核通过</b><small>库存已锁定，订单进入待发货</small></li><li class="warn"><b>等待填写运单</b><small>请在发货抽屉填写承运商与运单号</small></li>`
      : `<li class="ok"><b>创建订单</b><small>11-15 09:24 · 直营网店 下单并完成支付</small></li><li class="ok"><b>审核通过</b><small>库存已锁定，订单进入待发货</small></li><li class="ok"><b>已发货</b><small>交接 ${bd('selected.carrier', '顺丰速运')} · 运单 ${bd('selected.tracking', 'SF1420381952', 'mono')}</small></li>`;
  const main = `<main class="main">
  <div class="phead">
    <button class="btn sec sm" type="button" data-ds-id="ad-detail-back" data-ds-component="ad-comp-btn">${ic('arrowLeft')}订单列表</button>
    <div><h1 class="mono">订单 ${bd('selected.id', 'SO-24817')}</h1><p>下单 ${bd('selected.date', '11-15 09:24')} · ${bd('selected.chan', '直营网店')} · 负责人 ${bd('selected.owner', '林可')}</p></div>
    <span class="push"></span>
    ${done ? `<span class="chip">${ic('truck')}${bd('selected.carrier', '顺丰速运')} · <span class="mono">${bd('selected.tracking', 'SF1420381952')}</span></span>` : ''}
    <span class="pill ${TONE[stage]}">${stage}</span>
  </div>
  <div class="dgrid">
    <div class="dcol">
      <section class="card">
        <div class="card-h"><h3>履约进度</h3><small>4 个节点 · 审核通过后进入待发货</small></div>
        <div class="card-b" data-ds-id="ad-steps" data-ds-component="ad-comp-steps">${steps}</div>
      </section>
      <section class="card">
        <div class="card-h"><h3>商品与金额</h3><small>演示商品 1 行</small></div>
        <div class="card-b">
          <table class="mini"><thead><tr><th>商品</th><th class="r">数量</th><th class="r">小计</th></tr></thead><tbody><tr><td><b>${bd('selected.sku', '冷萃茶礼盒 · 12 入')}</b><small>SKU-LT-012 · 由 ${bd('selected.wh', '华东一仓')} 发出</small></td><td class="r num">×${bd('selected.qty', '3')}</td><td class="r num">¥${bd('selected.amt', '894')}</td></tr></tbody></table>
          <div class="sums"><span>商品小计<b>¥${bd('selected.amt', '894')}</b></span><span>运费（包邮）<b>¥0.00</b></span><span>优惠<b>−¥0.00</b></span><span class="tot">应收合计<b>¥${bd('selected.amt', '894')}</b></span></div>
        </div>
      </section>
      <section class="card">
        <div class="card-h"><h3>收货与物流</h3></div>
        <div class="card-b"><dl class="info">
          <div><dt>客户</dt><dd>${bd('selected.cust', '杭州青禾连锁')}</dd></div>
          <div><dt>负责人</dt><dd>${bd('selected.owner', '林可')}</dd></div>
          <div class="wide"><dt>收货地址</dt><dd>${bd('selected.addr', '浙江省杭州市滨江区江南大道 588 号 3 层')}</dd></div>
          <div><dt>发货仓</dt><dd>${bd('selected.wh', '华东一仓')}</dd></div>
          <div><dt>承运商</dt><dd>${bd('selected.carrier', '—')}</dd></div>
          <div><dt>运单号</dt><dd class="mono">${bd('selected.tracking', '—')}</dd></div>
          <div><dt>预计送达</dt><dd>${done ? '11-17（周一）前' : '审核后 48 小时内'}</dd></div>
        </dl></div>
      </section>
    </div>
    <div class="dcol">
      <section class="card">${cta}</section>
      <section class="card">
        <div class="card-h"><h3>操作日志</h3><small>当前订单</small></div>
        <div class="card-b"><ul class="log">${log}</ul></div>
      </section>
    </div>
  </div>
</main>`;
  return page(`订单详情 · ${stage}`, shell('orders', ['订单', '订单详情'], main), CSS_DETAIL);
}

/* ------------------------------------------------------------------ *
 * 页面：04 异常订单详情（异常 base，解除异常后直接开发货浮层）
 * ------------------------------------------------------------------ */
function detailExPage(resolved = false): string {
  const topPill = resolved ? '<span class="pill po">已发货</span>' : '<span class="pill pd">异常</span>';
  const sub = resolved
    ? `已解除异常 · ${bd('selected.carrier', '顺丰速运')} · 运单 ${bd('selected.tracking', 'SF1420381952', 'mono')}`
    : `冻结于 ${bd('selected.date', '11-14 20:18')} · ${bd('selected.chan', '直营网店')} · 负责人 ${bd('selected.owner', '待认领')}`;
  const alert = resolved
    ? `<div class="alert o" data-ds-id="ad-ex-alert" data-ds-component="ad-comp-alert">${ic('check')}<div><b>异常已解除 · 已发货</b><p>订单已交接 ${bd('selected.carrier', '顺丰速运')}，运单 ${bd('selected.tracking', 'SF1420381952', 'mono')}。</p></div></div>`
    : `<div class="alert d" data-ds-id="ad-ex-alert" data-ds-component="ad-comp-alert">${ic('alert')}<div><b>${bd('selected.issue', '库存不足')} · 已冻结</b><p>核对库存与收货地址后解除异常；解除后按正常订单发货，无需补建订单。</p></div></div>`;
  const steps = resolved
    ? stepsOl(['done', 'done', 'done', 'now'], ['11-14 20:18', '已解除异常', '已交接', '待签收'])
    : stepsOl(['done', 'err', 'todo', 'todo'], ['11-14 20:18', '已冻结', '解除后待发货', '待签收']);
  const cta = resolved
    ? `<div class="card-h"><h3>已解除异常并发货</h3><span class="push"></span><span class="pill po">已发货</span></div>
        <div class="card-b stack">
          <p class="fs muted">订单已更新为「已发货」，可查看发货结果或返回异常工作台处理其他冻结件。</p>
          <div class="arow"><button class="btn pri" type="button" data-ds-id="ad-ex-result" data-ds-component="ad-comp-btn">${ic('check')}查看发货结果</button><button class="btn sec" type="button" data-ds-id="ad-ex-orders" data-ds-component="ad-comp-btn">${ic('list')}订单列表</button></div>
        </div>`
    : `<div class="card-h"><h3>下一步 · 解除异常并发货</h3><span class="push"></span><span class="pill pd">异常</span></div>
        <div class="card-b stack">
          <p class="fs muted">点击主按钮打开「填写发货信息」抽屉；提交后订单直接更新为「已发货」并进入完成页。</p>
          <div class="arow"><button class="btn pri" type="button" data-ds-id="ad-resolve" data-ds-component="ad-comp-btn">${ic('bolt')}解除异常并发货</button><button class="btn sec" type="button" data-ds-id="ad-ex-orders" data-ds-component="ad-comp-btn">${ic('list')}订单列表</button></div>
        </div>`;
  const log = resolved
    ? `<li class="ok"><b>创建订单</b><small>下单并完成支付，进入待审核队列</small></li>
          <li class="bad"><b>异常冻结</b><small>订单暂停履约，等待运营核对库存与地址</small></li>
          <li class="ok"><b>解除异常并发货</b><small>交接 ${bd('selected.carrier', '顺丰速运')} · 运单 ${bd('selected.tracking', 'SF1420381952', 'mono')}</small></li>`
    : `<li class="ok"><b>创建订单</b><small>下单并完成支付，进入待审核队列</small></li>
          <li class="bad"><b>异常冻结</b><small>订单暂停履约，等待运营核对库存与地址</small></li>
          <li class="warn"><b>等待解除并发货</b><small>在发货抽屉提交承运商与运单号后变为「已发货」</small></li>`;
  const main = `<main class="main">
  <div class="phead">
    <button class="btn sec sm" type="button" data-ds-id="ad-ex-back" data-ds-component="ad-comp-btn">${ic('arrowLeft')}异常工作台</button>
    <div><h1 class="mono">异常单 ${bd('selected.id', 'SO-24811')}</h1><p>${sub}</p></div>
    <span class="push"></span>${topPill}
  </div>
  <div class="dgrid">
    <div class="dcol">
      <section class="card">
        <div class="card-h"><h3>${resolved ? '异常处理结果' : '异常冻结'}</h3><small>${resolved ? '异常已解除，订单已交接承运商' : '订单已暂停履约，等待人工核对'}</small></div>
        <div class="card-b stack">
          ${alert}
          ${steps}
        </div>
      </section>
      <section class="card">${cta}</section>
      <section class="card">
        <div class="card-h"><h3>收货与物流</h3></div>
        <div class="card-b"><dl class="info">
          <div><dt>客户</dt><dd>${bd('selected.cust', '合肥庐阳百货')}</dd></div>
          <div><dt>负责人</dt><dd>${bd('selected.owner', '待认领')}</dd></div>
          <div class="wide"><dt>收货地址</dt><dd>${bd('selected.addr', '安徽省合肥市庐阳区长江中路 98 号')}</dd></div>
          <div><dt>发货仓</dt><dd>${bd('selected.wh', '华东一仓')}</dd></div>
          <div><dt>${resolved ? '承运商' : '原承运商'}</dt><dd>${bd('selected.carrier', resolved ? '顺丰速运' : '—')}</dd></div>
          <div><dt>${resolved ? '运单号' : '原运单号'}</dt><dd class="mono">${bd('selected.tracking', resolved ? 'SF1420381952' : '—')}</dd></div>
          <div><dt>应收金额</dt><dd class="num">¥${bd('selected.amt', '328')} · ${bd('selected.sku', '便携茶具套装')} ×${bd('selected.qty', '1')}</dd></div>
        </dl></div>
      </section>
    </div>
    <div class="dcol">
      <section class="card">
        <div class="card-h"><h3>处理建议</h3><small>按冻结原因选择</small></div>
        <div class="card-b stack">
          <div class="rem"><span class="ri">${ic('box')}</span><div><b>库存不足</b><small>调拨华东二仓库存或与客户协商拆单，补货后解除冻结。</small></div></div>
          <div class="rem"><span class="ri v">${ic('pin')}</span><div><b>地址异常</b><small>联系客户补全门牌号，改址后重新打印面单。</small></div></div>
          <div class="rem"><span class="ri d">${ic('clock')}</span><div><b>超时未揽收</b><small>改派承运商并重新取号，原运单号作废。</small></div></div>
        </div>
      </section>
      <section class="card">
        <div class="card-h"><h3>处理日志</h3></div>
        <div class="card-b"><ul class="log">
          ${log}
        </ul></div>
      </section>
    </div>
  </div>
</main>`;
  return page(resolved ? '异常已解除 · 已发货 · 澜图履约中台' : '异常订单详情 · 澜图履约中台', shell('orders', resolved ? ['异常工作台', '异常订单详情 · 已发货'] : ['异常工作台', '异常订单详情'], main), CSS_DETAIL);
}

/* ------------------------------------------------------------------ *
 * 页面：05 发货抽屉（480×840，overlay 浮层）+ 「校验」状态页
 * ------------------------------------------------------------------ */
function shipPage(err = false): string {
  const html = `<div class="drw">
  <header class="drw-h">
    <span class="drw-ic">${ic('truck')}</span>
    <div><h2>填写发货信息</h2><p>订单 ${bd('selected.id', 'SO-24817')} · ${bd('selected.cust', '杭州青禾连锁')}</p></div>
    <button class="xbtn push" type="button" data-ds-id="ad-close" aria-label="关闭抽屉">${ic('x')}</button>
  </header>
  <div class="drw-b">
    <div class="note">${ic('box')}<span>库存已锁定 · 提交后订单状态更新为「已发货」</span></div>
    ${err ? `<div class="alert d" data-ds-id="ad-alert" data-ds-component="ad-comp-alert">${ic('alert')}<span><b>请填写运单号后再提交。</b> 可参考格式 SF1420381952。</span></div>` : ''}
    <label class="fld" data-ds-id="ad-f-1" data-ds-component="ad-comp-field"><span>收货人 <em>*</em></span><input type="text" data-ds-bind="page.form.receiver" value="周岚" placeholder="请输入收货人姓名" autocomplete="off"></label>
    <div class="frow">
      <label class="fld" data-ds-component="ad-comp-field"><span>联系电话</span><input type="text" data-ds-bind="page.form.phone" value="138 0013 2046" placeholder="手机号" inputmode="tel" autocomplete="off"></label>
      <label class="fld" data-ds-component="ad-comp-field"><span>发货仓</span><select data-ds-bind="page.form.wh"><option value="华东一仓" selected>华东一仓</option><option value="华东二仓">华东二仓</option><option value="华南一仓">华南一仓</option></select></label>
    </div>
    <div class="frow">
      <label class="fld" data-ds-component="ad-comp-field"><span>承运商 <em>*</em></span><select data-ds-bind="page.form.carrier"><option selected>顺丰速运</option><option>京东物流</option><option>德邦快递</option><option>跨越速运</option></select></label>
      <label class="fld${err ? ' bad' : ''}"${err ? ' data-bad="true"' : ''} data-ds-id="ad-f-2" data-ds-component="ad-comp-field"><span>运单号 <em>*</em></span><input class="mono" type="text" data-ds-bind="page.form.tracking" value="" placeholder="如 SF1420381952" autocomplete="off"></label>
    </div>
    <p class="fld-msg" data-ds-bind="page.form.msg" aria-live="polite">填写承运商与运单号后提交，可参考 SF1420381952。</p>
    <label class="fld" data-ds-component="ad-comp-field"><span>发货备注</span><textarea data-ds-bind="page.form.note" placeholder="选填：打包要求、保价说明"></textarea></label>
    <label class="chk"><input type="checkbox" data-ds-id="ad-express" data-ds-bind="page.form.express"><span><b>加急件</b><small>优先交接承运商，预计次日达</small></span></label>
    <div class="dsum">
      <div><small>商品</small><b>${bd('selected.sku', '冷萃茶礼盒 · 12 入')} ×${bd('selected.qty', '3')}</b></div>
      <div><small>应收</small><b class="num">¥${bd('selected.amt', '894')}</b></div>
      <div><small>提交后状态</small><b>已发货</b></div>
    </div>
  </div>
  <footer class="drw-f">
    <span class="muted fs">提交后通知客户与仓库</span><span class="push"></span>
    <button class="btn sec" type="button" data-ds-id="ad-ship-cancel" data-ds-component="ad-comp-btn">取消</button>
    <button class="btn pri" type="button" data-ds-id="ad-ship-submit" data-ds-component="ad-comp-btn">${ic('check')}确认发货</button>
  </footer>
</div>`;
  return page('填写发货信息 · 澜图履约中台', html, CSS_DRAWER);
}

/* ------------------------------------------------------------------ *
 * 页面：06 发货完成
 * ------------------------------------------------------------------ */
function resultPage(): string {
  const main = `<main class="main">
  <div class="phead"><div><h1>发货完成</h1><p>订单 ${bd('selected.id', 'SO-24817')} 已更新为「已发货」 · 演示数据</p></div><span class="push"></span><span class="chip">${ic('clock')}11-15 09:48</span></div>
  <div class="rgrid">
    <section class="card rmain">
      <div class="rhero">
        <svg class="rcheck" viewBox="0 0 96 96" role="img" aria-label="发货完成"><defs><linearGradient id="adc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a52ea"/><stop offset="1" stop-color="#7c5cff"/></linearGradient></defs><circle cx="48" cy="48" r="42" fill="url(#adc)"/><circle cx="48" cy="48" r="42" fill="none" stroke="#4f46e5" stroke-opacity=".16" stroke-width="8"/><path d="m30 49 12 12 24-26" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <div><h2>包裹已交接承运商</h2><p>客户将收到揽收通知，运单轨迹会在 2 小时内同步。</p></div>
        <img class="seal" src="${SEAL}" alt="已验视印章" width="44" height="44">
      </div>
      <dl class="rinfo">
        <div><dt>订单编号</dt><dd class="mono">${bd('selected.id', 'SO-24817')}</dd></div>
        <div><dt>客户</dt><dd>${bd('selected.cust', '杭州青禾连锁')}</dd></div>
        <div><dt>发货仓</dt><dd>${bd('selected.wh', '华东一仓')}</dd></div>
        <div><dt>承运商</dt><dd>${bd('selected.carrier', '顺丰速运')}</dd></div>
        <div><dt>运单号</dt><dd class="mono">${bd('selected.tracking', 'SF1420381952')}</dd></div>
        <div><dt>预计送达</dt><dd>11-17（周一）前</dd></div>
        <div class="wide"><dt>收货地址</dt><dd>${bd('selected.addr', '浙江省杭州市滨江区江南大道 588 号 3 层')}</dd></div>
        <div><dt>当前状态</dt><dd><span class="pill po">已发货</span></dd></div>
      </dl>
      <div class="arow">
        <button class="btn pri" type="button" data-ds-id="ad-result-orders" data-ds-component="ad-comp-btn">${ic('list')}返回订单列表</button>
        <button class="btn sec" type="button" data-ds-id="ad-result-ex" data-ds-component="ad-comp-btn">${ic('alert')}去异常工作台</button>
        <span class="muted fs">可继续处理其他演示订单</span>
      </div>
    </section>
    <aside class="rside">
      <section class="card">
        <div class="card-h"><h3>发货小票</h3><small>联 1 / 2 · 演示</small></div>
        <div class="card-b">
          <div class="slip">
            <div class="row"><span>订单</span><b class="mono">${bd('selected.id', 'SO-24817')}</b></div>
            <div class="row"><span>承运</span><b>${bd('selected.carrier', '顺丰速运')}</b></div>
            <div class="row"><span>运单</span><b class="mono">${bd('selected.tracking', 'SF1420381952')}</b></div>
            <div class="row"><span>收货</span><b>${bd('selected.cust', '杭州青禾连锁')}</b></div>
            <div class="code"></div>
            <div class="row"><span class="mono">SF 1420 3819 52</span><span class="mono">11-15 09:48</span></div>
          </div>
        </div>
      </section>
      <section class="card">
        <div class="card-h"><h3>后续节点</h3><small>自动流转</small></div>
        <div class="card-b nex"><div><i>1</i>已通知客户与仓库</div><div><i>2</i>承运商揽收扫描</div><div><i>3</i>签收后自动回款</div></div>
      </section>
    </aside>
  </div>
</main>`;
  return page('发货完成 · 澜图履约中台', shell('orders', ['订单', '发货完成'], main), CSS_RESULT);
}

/* ------------------------------------------------------------------ *
 * 页面：07 异常件工作台（命名流程「异常订单处理」起点）
 * ------------------------------------------------------------------ */
function exceptionPage(): string {
  const rows = EXCS.map((o, i) => `<tr>
    <td><span class="mono">${o.id}</span></td>
    <td><b class="cust">${o.cust}${o.urgent ? ' <span class="tag">加急</span>' : ''}</b><span class="city">${o.city}</span></td>
    <td><span class="pill pd">${o.issue}</span></td>
    <td class="num">${o.age}</td>
    <td class="r num">¥${o.amt}</td>
    <td class="c-own">${o.owner}</td>
    <td class="r"><button class="btn soft sm" type="button" data-ds-id="ad-ex-o-${i}" data-ds-component="ad-comp-btn">处理${ic('chevron')}</button></td>
  </tr>`).join('');
  const extra = `<span class="push"></span><button class="btn sec sm" type="button" data-ds-id="ad-ex-orders" data-ds-component="ad-comp-btn">${ic('list')}订单列表</button><span class="chip">${ic('clock')}SLA 2 小时响应</span><span class="av">林</span>`;
  const main = `<main class="main">
  <div class="phead"><div><h1>异常件工作台</h1><p>冻结快照 11-15 09:40 · 4 笔订单待处理 · 平均等待 1.6 小时</p></div></div>
  <section class="kpis k3">
    ${kpiCard('ad-kpi-e1', 'd', 'alert', '冻结订单', '4', '单', '地址 2 · 库存 1 · 超时 1', [1, 2, 1, 3, 2, 2, 4])}
    ${kpiCard('ad-kpi-e2', 'w', 'clock', '平均等待', '1.6', 'h', '最长 2.0 小时 · SLA 2 小时', [2, 2, 3, 2, 2, 2, 2])}
    ${kpiCard('ad-kpi-e3', 'o', 'check', '今日已解除', '9', '单', '全部转入待发货', [1, 2, 2, 3, 4, 5, 6])}
  </section>
  <div class="egrid">
    <section class="card">
      <div class="card-h"><h3>待处理异常</h3><small>点击行尾「处理」进入异常详情并解除冻结</small><span class="push"></span><span class="chip">${ic('filter')}4 笔</span></div>
      <div class="tscroll">
        <table class="tbl">
          <thead><tr><th style="width:116px">异常单号</th><th>客户</th><th style="width:112px">冻结原因</th><th style="width:88px">冻结时长</th><th class="r" style="width:80px">金额</th><th class="c-own" style="width:78px">负责人</th><th class="r" style="width:84px">操作</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="tfoot">演示数据 · 本页为冻结快照；解除异常并在抽屉提交发货后，订单更新为「已发货」并进入完成页。</p>
    </section>
    <aside class="rside">
      <section class="card">
        <div class="card-h"><h3>异常类型分布</h3><small>4 笔</small></div>
        <div class="card-b bars">
          <div class="bar-row"><span>地址待核对</span><div class="bar-trk"><div class="bar-fil" style="width:100%"></div></div><b>2</b></div>
          <div class="bar-row"><span>库存不足</span><div class="bar-trk"><div class="bar-fil" style="width:50%;background:linear-gradient(90deg,#d98a1d,#f0b455)"></div></div><b>1</b></div>
          <div class="bar-row"><span>超时未揽收</span><div class="bar-trk"><div class="bar-fil" style="width:50%;background:linear-gradient(90deg,#1b9aaa,#63cfd8)"></div></div><b>1</b></div>
        </div>
      </section>
      <section class="card">
        <div class="card-h"><h3>处理指引</h3></div>
        <div class="card-b stack">
          <div class="rem"><span class="ri">${ic('box')}</span><div><b>库存不足</b><small>调拨华东二仓或改仓发货，库存同步后再放行。</small></div></div>
          <div class="rem"><span class="ri v">${ic('pin')}</span><div><b>地址异常</b><small>联系客户补全门牌，改址后重新打印面单。</small></div></div>
          <div class="rem"><span class="ri d">${ic('clock')}</span><div><b>超时未揽收</b><small>改派承运商并重新取号，原单号作废。</small></div></div>
        </div>
      </section>
    </aside>
  </div>
</main>`;
  return page('异常件工作台 · 澜图履约中台', shell('exception', ['履约运营', '异常工作台'], main, extra), CSS_EXC);
}

/* ------------------------------------------------------------------ *
 * 页面：08 设计令牌 · 色板与字阶（1440×900）
 * ------------------------------------------------------------------ */
function tokensPage(): string {
  const swatches: [string, string][] = [
    ['primary', '#4f46e5'], ['primary-600', '#4338ca'], ['violet', '#7c5cff'], ['cyan', '#1b9aaa'], ['primary-100', '#e7e8ff'],
    ['primary-50', '#f1f2ff'], ['ink', '#111a33'], ['ink-2', '#3a4664'], ['muted', '#6f7b96'], ['line-strong', '#cfd7e8'],
    ['line', '#e3e8f3'], ['bg', '#f2f5fb'], ['surface', '#ffffff'], ['surface-2', '#f7f9fe'], ['ok', '#0f8a6c'],
    ['ok-bg', '#e4f6ef'], ['warn', '#b26a05'], ['warn-bg', '#fdf1dd'], ['danger', '#cf3f4c'], ['info', '#2563b8'],
  ];
  const sws = swatches.map(([k, v]) => `<div class="swc"><div class="swchip" style="background:${v}"></div><div class="swmeta"><b>--${k}</b><small>${v}</small></div></div>`).join('');
  const types: [string, string][] = [
    ['display / 26 · 680', '<span class="sd1">1,284 单</span>'],
    ['title / 21 · 680', '<span class="sd2">订单列表</span>'],
    ['card / 13.5 · 650', '<span class="sd3">近 7 日履约单量</span>'],
    ['body / 13 · 400', '<span class="sd4">正文：用于表格、表单与说明文字。</span>'],
    ['small / 12 · 400', '<span class="sd5">辅助：时间、单位与补充说明</span>'],
    ['mono / 12 · 500', '<span class="sd6">SO-24817 · SF1420381952</span>'],
  ];
  const trows = types.map(([spec, sample]) => `<div class="trow"><span class="tspec">${spec}</span>${sample}</div>`).join('');
  const spaces: [string, number][] = [['4', 4], ['8', 8], ['12', 12], ['16', 16], ['24', 24], ['32', 32]];
  const spRow = spaces.map(([n, h]) => `<span class="sp"><i style="height:${h}px"></i>${n}</span>`).join('');
  const html = `<div class="spec">
  <header class="shead">
    <img class="lg" src="${LOGO}" alt="澜图履约中台标识" width="36" height="36">
    <div><b>澜图履约中台 · 设计规范</b><small>DESIGN TOKENS 1.0 · 冷白底 / 靛蓝主色 / 蓝紫渐变 · 4PX 栅格</small></div>
    <span class="push"></span><span class="chip">${ic('book')}可编辑令牌 ${VARS.length} 项</span>
    <button class="btn pri sm" type="button" data-ds-id="ad-spec-next" data-ds-component="ad-comp-btn">查看组件与实例${ic('arrowRight')}</button>
  </header>
  <section class="panel">
    <div class="pt"><h3>01 设计原则</h3><small>三条判断标准，先满足再加装饰</small></div>
    <div class="rules">
      <div class="rule"><i>01 / DENSITY</i><b>密度优先</b><p>13px 正文、36px 控件、8px 节奏；一屏回答「现在怎样、下一步做什么」。</p></div>
      <div class="rule"><i>02 / HIERARCHY</i><b>层级靠留白与细线</b><p>1px 冷灰描边 + 轻投影代替厚阴影；主色只给主操作与关键数字，面积不超过 10%。</p></div>
      <div class="rule"><i>03 / STATE</i><b>状态三重编码</b><p>状态 = 文案 + 色点 + 浅底色；异常用红色，并始终给出可执行的下一步。</p></div>
    </div>
  </section>
  <section class="panel">
    <div class="pt"><h3>02 色板 · Color</h3><small>冷白中性 + 靛蓝主色 + 蓝紫辅助；成功 / 警示 / 危险 / 信息语义</small></div>
    <div class="sws">${sws}</div>
  </section>
  <div class="duo">
    <section class="panel">
      <div class="pt"><h3>03 字阶 · Type</h3><small>系统无衬线 + 等宽数字</small></div>
      ${trows}
    </section>
    <section class="panel">
      <div class="pt"><h3>04 间距 · 圆角 · 阴影 · 动效</h3><small>4px 步进</small></div>
      <div class="sp-row">${spRow}</div>
      <div class="chips"><span class="rsw s1"></span><span class="rsw s2"></span><span class="rsw s3"></span><span class="rsw s4"></span><span class="tspec" style="width:auto">radius 6 / 10 / 14 / 20</span><span class="shw a"></span><span class="shw b"></span><span class="tspec" style="width:auto">shadow-1 / 2</span></div>
      <div class="chips" style="border-bottom:0"><span class="mchip">80ms 按下</span><span class="mchip">150ms 悬停</span><span class="mchip">220ms 转场</span><span class="tspec" style="width:auto">reduced-motion 时关闭位移与描边动画</span></div>
    </section>
  </div>
  <section class="panel">
    <div class="pt"><h3>05 状态语义与 Do / Don't</h3><small>颜色永远配合文案出现</small></div>
    <div class="sem">
      <div>
        <h4>状态语义</h4>
        <div class="semrow">${pill('待审核')}<span>等待运营审核，需在 SLA 内处理</span></div>
        <div class="semrow">${pill('待发货')}<span>库存已锁定，等待承运商与运单号</span></div>
        <div class="semrow">${pill('已发货')}<span>已交接承运商，可查看发货结果</span></div>
        <div class="semrow">${pill('异常')}<span>履约冻结，必须提供解除路径</span></div>
      </div>
      <div>
        <h4>Do</h4>
        <ul><li class="y"><i></i>每屏仅一个主按钮，使用靛蓝渐变底</li><li class="y"><i></i>表格数字右对齐并使用等宽数字</li><li class="y"><i></i>抽屉主操作固定在底栏，错误紧贴字段</li></ul>
      </div>
      <div>
        <h4>Don't</h4>
        <ul><li class="n"><i></i>不用纯色大底块区分状态或层级</li><li class="n"><i></i>不在卡片里再套阴影卡片</li><li class="n"><i></i>不为装饰添加常驻循环动画</li></ul>
      </div>
    </div>
  </section>
</div>`;
  return page('设计令牌 · 澜图履约中台', html, CSS_TOKEN);
}

/* ------------------------------------------------------------------ *
 * 页面：09 组件库 · 状态与实例（1440×1060）
 * ------------------------------------------------------------------ */
function componentsPage(): string {
  const sw: [string, string][] = [['primary', '#4f46e5'], ['primary-600', '#4338ca'], ['violet', '#7c5cff'], ['cyan', '#1b9aaa'], ['primary-100', '#e7e8ff'], ['primary-50', '#f1f2ff'], ['ink', '#111a33'], ['ink-2', '#3a4664'], ['muted', '#6f7b96'], ['line', '#e3e8f3'], ['bg', '#f2f5fb'], ['ok', '#0f8a6c'], ['warn', '#b26a05'], ['danger', '#cf3f4c'], ['info', '#2563b8'], ['surface-2', '#f7f9fe']];
  const sws = sw.map(([k, v]) => `<div class="swc"><div class="swchip" style="background:${v}"></div><div class="swmeta"><b>--${k}</b><small>${v}</small></div></div>`).join('');
  const box = (no: string, name: string, en: string, body: string, note = ''): string =>
    `<section class="cbox"><h4><em>${no}</em>${name}<small>${en}</small></h4>${body}${note ? `<div class="csep"></div><p class="cnote">${note}</p>` : ''}</section>`;
  const btn = `<div class="crow"><button class="btn pri sm" type="button" data-ds-id="ad-c-btn-1" data-ds-component="ad-comp-btn">主操作</button><button class="btn sec sm" type="button" data-ds-component="ad-comp-btn">次操作</button><button class="btn ghost sm" type="button" data-ds-component="ad-comp-btn">幽灵</button><button class="btn soft sm" type="button" data-ds-component="ad-comp-btn">浅底</button></div>
    <div class="crow"><button class="btn pri" type="button" data-ds-component="ad-comp-btn">标准 34px</button><button class="btn dng" type="button" data-ds-component="ad-comp-btn">标记异常</button><button class="btn sec" type="button" disabled>禁用</button></div>`;
  const status = `<div class="crow">${pill('待审核')}${pill('待发货')}${pill('已发货')}${pill('异常')}<span class="pill pv">加急</span><span class="pill">已签收</span></div>
    <div class="semrow">${pill('待审核')}<span>琥珀：等待运营动作</span></div>
    <div class="semrow">${pill('异常')}<span>红色：必须给出解除路径</span></div>`;
  const kpi = `<article class="card kpi" data-ds-id="ad-c-kpi-1" data-ds-component="ad-comp-kpi"><div class="k-top"><span class="k-ico w">${ic('clock')}</span>待审核</div><svg class="spark w" viewBox="0 0 72 26" aria-hidden="true"><polyline points="${sparkPts([2, 1, 3, 2, 3, 2, 3])}" fill="none"/></svg><div class="k-val">3<small>单</small></div><div class="k-foot">含 1 笔加急 · 2 小时内处理</div></article>`;
  const field = `<label class="fld" data-ds-id="ad-c-fld-1" data-ds-component="ad-comp-field"><span>收货人 <em>*</em></span><input type="text" placeholder="请输入收货人姓名"></label>
    <label class="fld" data-ds-component="ad-comp-field"><span>运单号（聚焦）</span><input class="mono" type="text" value="SF1420381952" style="border-color:var(--primary);box-shadow:0 0 0 3px #4f46e526"></label>
    <label class="fld bad" data-ds-component="ad-comp-field"><span>运单号 <em>*</em></span><input class="mono" type="text" placeholder="请填写运单号"><small class="fs" style="color:var(--danger)">请填写运单号后再提交</small></label>`;
  const steps = `<ol class="steps" data-ds-id="ad-c-steps-1" data-ds-component="ad-comp-steps"><li class="done"><span class="sd">${ic('check')}</span><b>下单成功</b><small>09:24</small></li><li class="done"><span class="sd">${ic('check')}</span><b>审核通过</b><small>已通过</small></li><li class="now"><span class="sd">3</span><b>仓库发货</b><small>待填写</small></li><li class="todo"><span class="sd">4</span><b>客户签收</b><small>待签收</small></li></ol>`;
  const table = `<div class="tabs" style="padding:0"><button class="tab on" type="button">待审核<em>3</em></button><button class="tab" type="button">待发货<em>2</em></button><button class="tab" type="button">已发货<em>2</em></button></div>
    <table class="mini2"><thead><tr><th>订单号</th><th>客户</th><th>状态</th><th class="r">金额</th></tr></thead><tbody><tr><td class="mono">SO-24817</td><td>杭州青禾连锁</td><td>${pill('待审核')}</td><td class="r num">¥894</td></tr><tr><td class="mono">SO-24816</td><td>上海拾光书店</td><td>${pill('待发货')}</td><td class="r num">¥768</td></tr></tbody></table>`;
  const alerts = `<div class="alert">${ic('layers')}<span>信息：订单状态会在详情与结果页实时回写。</span></div>
    <div class="alert d" data-ds-component="ad-comp-alert">${ic('alert')}<span>危险：请填写运单号后再提交。</span></div>
    <div class="alert o">${ic('check')}<span>成功：包裹已交接承运商。</span></div>`;
  const empty = `<div class="empty" data-ds-id="ad-c-empty-1" data-ds-component="ad-comp-empty"><img src="${EMPTY}" alt="空托盘插画" width="150" height="90"><b>暂无匹配订单</b><p>清空筛选条件或更换关键词后重试。</p></div><div class="crow" style="justify-content:center"><button class="btn soft sm" type="button" data-ds-id="ad-empty-go" data-ds-component="ad-comp-btn">去订单列表</button></div>`;
  const usage = `<table class="mini2"><thead><tr><th>组件标识</th><th>已放置位置</th><th class="r">实例</th></tr></thead><tbody>
    <tr><td class="mono">ad-comp-btn</td><td>总览、列表、详情、抽屉、结果页</td><td class="r num">20</td></tr>
    <tr><td class="mono">ad-comp-status</td><td>表格状态列、详情页头</td><td class="r num">14</td></tr>
    <tr><td class="mono">ad-comp-kpi</td><td>总览 ×4、异常台 ×3</td><td class="r num">7</td></tr>
    <tr><td class="mono">ad-comp-field</td><td>发货抽屉表单字段</td><td class="r num">5</td></tr>
    <tr><td class="mono">ad-comp-steps</td><td>订单详情、异常详情</td><td class="r num">5</td></tr>
    <tr><td class="mono">ad-comp-alert</td><td>异常详情、组件板</td><td class="r num">2</td></tr>
    <tr><td class="mono">ad-comp-empty</td><td>组件规范板</td><td class="r num">1</td></tr>
  </tbody></table>`;
  const html = `<div class="spec">
  <header class="shead">
    <span class="lg">${ic('wave')}</span>
    <div><b>设计规范 · 令牌与组件</b><small>DESIGN SYSTEM 1.0 · 色板 / 字阶 / 7 个可复用组件 · 实例带 data-ds-component</small></div>
    <span class="push"></span><span class="chip">${ic('layers')}库：项目组件</span><span class="chip">${ic('book')}规范 08 · 可编辑</span>
    <button class="btn sec sm" type="button" data-ds-id="ad-back-overview" data-ds-component="ad-comp-btn">${ic('arrowLeft')}返回总览</button>
  </header>
  <section class="panel">
    <div class="pt"><h3>01 设计原则与色板</h3><small>冷白画布 + 靛蓝主色 + 蓝紫辅助 · 4px 步进</small></div>
    <div class="rules" style="margin-bottom:9px">
      <div class="rule"><i>01 / DENSITY</i><b>密度优先</b><p>13px 正文、36px 控件；一屏回答「现在怎样、下一步做什么」。</p></div>
      <div class="rule"><i>02 / HIERARCHY</i><b>细线分层</b><p>1px 冷灰描边 + 轻投影；主色只给主操作与关键数字，面积 ≤ 10%。</p></div>
      <div class="rule"><i>03 / STATE</i><b>状态三重编码</b><p>文案 + 色点 + 浅底色；异常用红色并始终给出解除路径。</p></div>
    </div>
    <div class="sws">${sws}</div>
  </section>
  <div class="duo">
    <section class="panel">
      <div class="pt"><h3>02 字阶 · Type</h3><small>系统无衬线 + 等宽数字</small></div>
      <div class="trow"><span class="tspec">display / 26 · 680</span><span class="sd1">1,284 单</span></div>
      <div class="trow"><span class="tspec">title / 20 · 680</span><span class="sd2">订单列表</span></div>
      <div class="trow"><span class="tspec">body / 13 · 400</span><span class="sd4">正文：表格、表单与说明文字</span></div>
      <div class="trow"><span class="tspec">mono / 12 · 500</span><span class="sd6">SO-24817 · SF1420381952</span></div>
    </section>
    <section class="panel">
      <div class="pt"><h3>03 间距 · 圆角 · 阴影 · 动效</h3><small>4px 步进</small></div>
      <div class="sp-row"><span class="sp"><i style="height:4px"></i>4</span><span class="sp"><i style="height:8px"></i>8</span><span class="sp"><i style="height:12px"></i>12</span><span class="sp"><i style="height:16px"></i>16</span><span class="sp"><i style="height:24px"></i>24</span><span class="sp"><i style="height:32px"></i>32</span></div>
      <div class="chips"><span class="rsw s1"></span><span class="rsw s2"></span><span class="rsw s3"></span><span class="rsw s4"></span><span class="shw a"></span><span class="shw b"></span><span class="mchip">80ms 按下</span><span class="mchip">150ms 悬停</span><span class="mchip">220ms 转场</span></div>
      <p class="cnote" style="margin-top:6px">radius 6 / 10 / 14 / 20 · shadow-1 / 2 · reduced-motion 时关闭位移与描边动画。</p>
    </section>
  </div>
  <div class="cgrid">
    ${box('01', '按钮 Button', 'ad-comp-btn', btn, 'hover 变浅提亮、active 下沉 1px、focus-visible 2px 紫色外环；每屏仅一个 pri。')}
    ${box('02', '状态标签 Status', 'ad-comp-status', status, '文案 + 色点 + 浅底色三重编码，不单独依赖颜色。')}
    ${box('03', '指标卡 KPI', 'ad-comp-kpi', kpi, '标签 12px · 数值 26px 等宽 · 说明 11.5px；环比涨跌用语义色。')}
    ${box('04', '表单字段 Field', 'ad-comp-field', field, '输入高 36px、圆角 9px；错误态红色边框 + 紧邻字段的原因文案，不弹窗。')}
    ${box('05', '步骤条 Steps', 'ad-comp-steps', steps, 'done 渐变实心 / now 描边高亮 / todo 置灰 / err 红底冻结，连接线随完成态点亮。')}
    ${box('06', '表格与页签 Table', 'ad-tab / ad-o-*', table, '固定列宽 + 客户列自适应；≤1340px 隐藏渠道与商品列；数字右对齐等宽。')}
    ${box('07', '提示条 Alert', 'ad-comp-alert', alerts, '图标 + 文案 + 浅底色；同屏最多一条危险提示，校验原因紧贴对应字段。')}
    ${box('08', '空状态 Empty', 'ad-comp-empty', empty, '插画来自本地素材 ad-asset-empty；一句原因 + 至多一个恢复动作。')}
    ${box('09', '实例分布 Usage', 'placements', usage, '定义存放于「项目组件」库，页面实例保留 data-ds-id 与 data-ds-component，可覆盖文案与状态。')}
  </div>
  <div class="cfoot">${ic('layers')}<span>规范页为静态示意；规范为静态示意；实机交互请从「订单履约主流程」开始，共 8 个画布、12 个页面。</span></div>
</div>`;
  return page('组件库 · 澜图履约中台', html, CSS_COMPONENTS);
}

/* ------------------------------------------------------------------ *
 * 帧（画布）与页面状态
 * ------------------------------------------------------------------ */
const LIB_ENABLED = [LIB];
const frames = (): Frame[] => [
  {
    id: 'ad-f-overview', name: '01 履约总览', x: 0, y: 200, width: 1440, height: 900, libraries: LIB_ENABLED, sectionId: 'ad-sec-flow',
    html: overviewPage(), states: { 搜索: overviewSearchPage() },
  },
  {
    id: 'ad-f-orders', name: '02 订单列表 · 全部', x: 1540, y: 200, width: 1440, height: 900, libraries: LIB_ENABLED, sectionId: 'ad-sec-flow',
    html: ordersPage('全部'), states: { 待审核: ordersPage('待审核'), 待发货: ordersPage('待发货'), 已发货: ordersPage('已发货') },
  },
  {
    id: 'ad-f-detail', name: '03 订单详情 · 待审核', x: 0, y: 1320, width: 1440, height: 900, libraries: LIB_ENABLED, sectionId: 'ad-sec-flow',
    html: detailPage('待审核'), states: { 已发货: detailPage('已发货') },
  },
  {
    id: 'ad-f-detail-ex', name: '04 异常订单详情', x: 0, y: 200, width: 1440, height: 900, libraries: LIB_ENABLED, sectionId: 'ad-sec-sub',
    html: detailExPage(), states: { 已发货: detailExPage(true) },
  },
  {
    id: 'ad-f-ship', name: '05 发货抽屉 · 浮层 480×840', x: 2020, y: 230, width: 480, height: 840, libraries: LIB_ENABLED, sectionId: 'ad-sec-sub',
    html: shipPage(), states: { 校验: shipPage(true) },
  },
  {
    id: 'ad-f-result', name: '06 发货完成', x: 0, y: 1320, width: 1440, height: 900, libraries: LIB_ENABLED, sectionId: 'ad-sec-sub',
    html: resultPage(),
  },
  {
    id: 'ad-f-exception', name: '07 异常件工作台', x: 1540, y: 1320, width: 1440, height: 900, libraries: LIB_ENABLED, sectionId: 'ad-sec-sub',
    html: exceptionPage(),
  },
  {
    id: 'ad-f-components', name: '08 设计规范 · 令牌与组件', x: 0, y: 200, width: 1440, height: 1440, libraries: LIB_ENABLED, sectionId: 'ad-sec-spec',
    html: componentsPage(),
  },
];

/* ------------------------------------------------------------------ *
 * 链接（全部为真实可执行的引擎动作）
 * ------------------------------------------------------------------ */
function buildLinks(): Link[] {
  let n = 0;
  const L = (from: string, elementId: string, action: string, to = '', extra: Partial<Link> = {}): Link => ({
    id: `ad-l-${String(++n).padStart(2, '0')}`, from, elementId, to, trigger: 'click', action, transition: 'fade', duration: 200, ...extra,
  });
  const links: Link[] = [];
  const data = (from: string, elementId: string, value: string): Link => L(from, elementId, 'set', '', { value, transition: 'none', duration: 0 });
  const navTo = (from: string, active: Nav): void => {
    for (const [key, id, , , target] of NAV) if (key !== active) links.push(L(from, id, 'navigate', target));
  };
  // 按订单状态分流：待审核→详情，待发货→发货抽屉浮层，已发货→结果页，异常→异常台
  const route = (from: string, elementId: string, i: number): void => {
    const o = ORDERS[i];
    if (o.stage === '异常') { links.push(L(from, elementId, 'navigate', 'ad-f-exception')); return; }
    links.push(data(from, elementId, `selected = $orders.${i}`));
    if (o.stage === '待审核') links.push(L(from, elementId, 'navigate', 'ad-f-detail', { duration: 220 }));
    else if (o.stage === '待发货') links.push(L(from, elementId, 'overlay', 'ad-f-ship', { transition: 'slide', duration: 240 }));
    else links.push(L(from, elementId, 'navigate', 'ad-f-result'));
  };

  // 01 总览
  navTo('ad-f-overview', 'overview');
  links.push(L('ad-f-overview', 'ad-start', 'navigate', 'ad-f-orders', { duration: 220 }));
  links.push(L('ad-f-overview', 'ad-hero-ex', 'navigate', 'ad-f-exception'));
  links.push(L('ad-f-overview', 'ad-go-exception', 'navigate', 'ad-f-exception'));
  links.push(L('ad-f-overview', 'ad-search', 'state', '', { value: '搜索', duration: 180 }));
  links.push(L('ad-f-overview', 'ad-q', 'state', '', { trigger: 'key', targetElement: 'Enter', value: '搜索', duration: 180 }));
  links.push(data('ad-f-overview', 'ad-q-clear', 'q = ""'));
  for (const id of ['ad-q-reset', 'ad-q-reset-2']) {
    links.push(data('ad-f-overview', id, 'q = ""'));
    links.push(L('ad-f-overview', id, 'state', '', { value: '', duration: 160 }));
  }
  links.push(L('ad-f-overview', 'ad-all-orders', 'navigate', 'ad-f-orders'));
  for (const i of [0, 3, 4, 1, 5]) route('ad-f-overview', `ad-qk-${i}`, i);
  for (let i = 0; i < ORDERS.length; i++) route('ad-f-overview', `ad-hit-${i}`, i);

  // 02 列表
  navTo('ad-f-orders', 'orders');
  links.push(L('ad-f-orders', 'ad-back-overview', 'navigate', 'ad-f-overview'));
  for (const [id, value] of [['ad-tab-all', ''], ['ad-tab-review', '待审核'], ['ad-tab-ship', '待发货'], ['ad-tab-done', '已发货']] as const)
    links.push(L('ad-f-orders', id, 'state', '', { value, duration: 150 }));
  for (let i = 0; i < ORDERS.length; i++) route('ad-f-orders', `ad-o-${i}`, i);

  // 03 详情（待审核；提交成功返回后按 selected.stage 切换「已发货」状态页）
  navTo('ad-f-detail', 'orders');
  links.push(L('ad-f-detail', 'ad-detail-back', 'navigate', 'ad-f-orders'));
  links.push(L('ad-f-detail', 'ad-approve', 'overlay', 'ad-f-ship', { transition: 'slide', duration: 240 }));
  links.push(L('ad-f-detail', 'ad-view-result', 'navigate', 'ad-f-result'));
  links.push(L('ad-f-detail', 'ad-ex-orders', 'navigate', 'ad-f-orders'));
  links.push(data('ad-f-detail', 'ad-hold', 'selected.issue = "人工标记异常"'));
  links.push(data('ad-f-detail', 'ad-hold', 'selected.stage = "异常"'));
  links.push(L('ad-f-detail', 'ad-hold', 'navigate', 'ad-f-detail-ex'));
  links.push(L('ad-f-detail', 'ad-nav-overview', 'state', '', { trigger: 'load', value: JSON.stringify({ when: `selected.stage == ${JSON.stringify('已发货')}`, value: '已发货' }), transition: 'none', duration: 0 }));
  links.push(L('ad-f-detail', 'ad-nav-overview', 'state', '', { trigger: 'load', value: JSON.stringify({ when: `selected.stage != ${JSON.stringify('已发货')}`, value: '' }), transition: 'none', duration: 0 }));

  // 04 异常详情（异常 base；提交成功返回后同理切到「已发货」状态页）
  navTo('ad-f-detail-ex', 'orders');
  links.push(L('ad-f-detail-ex', 'ad-ex-back', 'navigate', 'ad-f-exception'));
  links.push(L('ad-f-detail-ex', 'ad-ex-orders', 'navigate', 'ad-f-orders'));
  links.push(L('ad-f-detail-ex', 'ad-ex-result', 'navigate', 'ad-f-result'));
  links.push(L('ad-f-detail-ex', 'ad-resolve', 'overlay', 'ad-f-ship', { transition: 'slide', duration: 240 }));
  links.push(L('ad-f-detail-ex', 'ad-nav-overview', 'state', '', { trigger: 'load', value: JSON.stringify({ when: `selected.stage == ${JSON.stringify('已发货')}`, value: '已发货' }), transition: 'none', duration: 0 }));
  links.push(L('ad-f-detail-ex', 'ad-nav-overview', 'state', '', { trigger: 'load', value: JSON.stringify({ when: `selected.stage != ${JSON.stringify('已发货')}`, value: '' }), transition: 'none', duration: 0 }));

  // 05 发货抽屉（单页表单：先保存 page.form.ready = 当前运单号，仅对 trimmed(ready) 有效值写回并跳转；
  // 校验失败切到「校验」状态页展示红色字段与危险提示，并保留 invalid 标记阻止 load 重置状态；关闭 / 取消 / 成功均重置全部字段）
  const MSG = '填写承运商与运单号后提交，可参考 SF1420381952。';
  const ERROR_MSG = '请填写运单号后再提交（必填）。';
  const guarded = (value: string): string => JSON.stringify({ when: 'trimmed(page.form.ready)', value });
  const whenOk = JSON.stringify({ when: 'trimmed(page.form.ready)', value: '' });
  const whenBad = (value: string): string => JSON.stringify({ when: '!trimmed(page.form.ready)', value });
  const reset: [string, string][] = [
    ['receiver', JSON.stringify('周岚')], ['phone', JSON.stringify('138 0013 2046')],
    ['wh', JSON.stringify('华东一仓')], ['carrier', JSON.stringify('顺丰速运')],
    ['tracking', '""'], ['note', '""'], ['express', 'false'], ['msg', JSON.stringify(MSG)], ['invalid', 'false'],
  ];
  for (const id of ['ad-close', 'ad-ship-cancel']) {
    for (const [field, raw] of reset) links.push(data('ad-f-ship', id, `page.form.${field} = ${raw}`));
    links.push(L('ad-f-ship', id, 'back', '', { duration: 160 }));
  }
  links.push(L('ad-f-ship', 'ad-f-2', 'state', '', { trigger: 'load', value: JSON.stringify({ when: '!page.form.invalid', value: '' }), transition: 'none', duration: 0 }));
  links.push(data('ad-f-ship', 'ad-ship-submit', 'page.form.ready = $page.form.tracking'));
  links.push(data('ad-f-ship', 'ad-ship-submit', guarded('selected.stage = "已发货"')));
  links.push(data('ad-f-ship', 'ad-ship-submit', guarded('selected.carrier = $page.form.carrier')));
  links.push(data('ad-f-ship', 'ad-ship-submit', guarded('selected.tracking = $page.form.tracking')));
  links.push(data('ad-f-ship', 'ad-ship-submit', guarded('selected.wh = $page.form.wh')));
  for (const [field, raw] of reset) links.push(data('ad-f-ship', 'ad-ship-submit', guarded(`page.form.${field} = ${raw}`)));
  links.push(data('ad-f-ship', 'ad-ship-submit', whenBad(`page.form.msg = ${JSON.stringify(ERROR_MSG)}`)));
  links.push(data('ad-f-ship', 'ad-ship-submit', whenBad('page.form.invalid = true')));
  links.push(L('ad-f-ship', 'ad-ship-submit', 'navigate', 'ad-f-result', { value: whenOk, duration: 220 }));
  links.push(L('ad-f-ship', 'ad-ship-submit', 'state', '', { value: whenBad('校验'), transition: 'none', duration: 0 }));

  // 06 完成页
  navTo('ad-f-result', 'orders');
  links.push(L('ad-f-result', 'ad-result-orders', 'navigate', 'ad-f-orders'));
  links.push(L('ad-f-result', 'ad-result-ex', 'navigate', 'ad-f-exception'));

  // 07 异常工作台
  navTo('ad-f-exception', 'exception');
  links.push(L('ad-f-exception', 'ad-ex-orders', 'navigate', 'ad-f-orders'));
  for (let i = 0; i < EXCS.length; i++) {
    links.push(data('ad-f-exception', `ad-ex-o-${i}`, `selected = $exceptions.${i}`));
    links.push(L('ad-f-exception', `ad-ex-o-${i}`, 'navigate', 'ad-f-detail-ex', { duration: 220 }));
  }

  // 08 / 09 规范与组件
  links.push(L('ad-f-components', 'ad-empty-go', 'navigate', 'ad-f-orders'));
  links.push(L('ad-f-components', 'ad-back-overview', 'navigate', 'ad-f-overview'));
  return links;
}

/* ------------------------------------------------------------------ *
 * 画板、辅助对象（便签 / 批注 / 分区 / 色板 / 图片）
 * ------------------------------------------------------------------ */
const item = (kind: Item['kind'], id: string, x: number, y: number, width: number, height: number, text: string, extra: Partial<Item> = {}): Item =>
  ({ id, kind, x, y, width, height, text, ...extra });

const BOARDS = (): Project['boards'] => {
  const FRAMES = frames();
  return [
  {
    id: 'ad-board-flow', name: '01 主流程 · 订单履约',
    frames: FRAMES.slice(0, 3),
    items: [
      // 2 × 2 对齐版面：左上总览、右上列表、左下详情、右下设计说明；分区顶部预留 200 给 26px 画布标题。
      item('section', 'ad-sec-flow', -80, 0, 3140, 2300, '主流程 · 概览 → 列表 → 详情 → 发货', { color: '#eef0ff' }),
      item('text', 'ad-txt-1', 1540, 1320, 920, 120, '设计说明 · 履约主流程', { color: '#4338ca', targetId: 'ad-sec-flow' }),
      item('palette', 'ad-pal-flow', 2500, 1376, 480, 64, '#4f46e5 #7c5cff #1b9aaa #0f8a6c #b26a05 #cf3f4c #111a33', { targetId: 'ad-sec-flow' }),
      item('text', 'ad-txt-2', 1540, 1470, 920, 120, '走查路径', { color: '#4338ca', targetId: 'ad-sec-flow' }),
      item('text', 'ad-txt-3', 2500, 1470, 480, 120, '设计约定', { color: '#4338ca', targetId: 'ad-sec-flow' }),
      item('note', 'ad-note-1', 1540, 1620, 920, 240, '总览 → 列表 → 详情 → 抽屉发货 → 完成', { targetId: 'ad-sec-flow' }),
      item('note', 'ad-note-2', 2500, 1620, 480, 240, '关闭即重置，不写入数据。', { targetId: 'ad-sec-flow' }),
      item('comment', 'ad-cmt-1', 1540, 1890, 456, 330, '总览：结论先行，主操作置顶。', { targetId: 'ad-f-overview' }),
      item('comment', 'ad-cmt-2', 2032, 1890, 456, 330, '列表：页签分流，行内直达。', { targetId: 'ad-f-orders' }),
      item('comment', 'ad-cmt-3', 2524, 1890, 456, 330, '详情：单一主操作，审核即发货。', { targetId: 'ad-f-detail' }),
    ],
  },
  {
    id: 'ad-board-sub', name: '02 业务子流 · 异常与发货',
    frames: FRAMES.slice(3, 7),
    items: [
      // 2 × 2 规则网格：异常详情 / 居中抽屉 / 发货完成 / 异常工作台；便签与批注在网格下方分带对齐。
      item('section', 'ad-sec-sub', -80, 0, 3140, 3290, '业务子流 · 异常 → 发货 → 完成', { color: '#eef0ff' }),
      item('text', 'ad-txt-4', 0, 2280, 1440, 120, '异常详情：红色提示条 + 单一主操作。', { color: '#4338ca', targetId: 'ad-sec-sub' }),
      item('text', 'ad-txt-5', 1540, 2280, 1440, 120, '发货抽屉：居中浮层，运单号必填。', { color: '#4338ca', targetId: 'ad-sec-sub' }),
      item('text', 'ad-txt-6', 0, 2430, 1440, 120, '发货完成：回执与已验视印章。', { color: '#4338ca', targetId: 'ad-sec-sub' }),
      item('text', 'ad-txt-7', 1540, 2430, 1440, 120, '异常工作台：三条指标 + 处理入口。', { color: '#4338ca', targetId: 'ad-sec-sub' }),
      item('comment', 'ad-cmt-5', 0, 2580, 940, 260, '异常原因置顶，解除异常即进入发货抽屉。', { targetId: 'ad-f-detail-ex' }),
      item('comment', 'ad-cmt-4', 1020, 2580, 940, 260, '底栏主操作固定；错误提示紧贴运单号字段。', { targetId: 'ad-f-ship' }),
      item('comment', 'ad-cmt-6', 2040, 2580, 940, 260, '三个指标 + 分布条并排，行尾处理直达详情。', { targetId: 'ad-f-exception' }),
      item('note', 'ad-note-3', 0, 2870, 1440, 340, '异常流走查\n异常台 → 详情 → 解除异常 → 抽屉 → 完成', { targetId: 'ad-sec-sub' }),
      item('note', 'ad-note-4', 1540, 2870, 1440, 340, '抽屉规则\n运单号必填；取消或关闭即重置。', { targetId: 'ad-sec-sub' }),
    ],
  },
  {
    id: 'ad-board-spec', name: '03 设计规范 · 令牌与组件',
    frames: FRAMES.slice(7),
    items: [
      // 规范画布下方：标题与品牌标同排、全宽色板、四张说明卡 2 × 2 对齐。
      item('section', 'ad-sec-spec', -80, 0, 1600, 2768, '设计规范 · 令牌与组件', { color: '#eef0ff' }),
      item('text', 'ad-txt-8', 0, 1700, 1100, 120, '设计规范 · 读法与边界', { color: '#4338ca', targetId: 'ad-sec-spec' }),
      item('image', 'ad-img-1', 1320, 1700, 120, 120, LOGO, { targetId: 'ad-sec-spec' }),
      item('palette', 'ad-pal-1', 0, 1860, 1440, 72, '#eef0ff #4f46e5 #7c5cff #1b9aaa #0f8a6c #b26a05 #cf3f4c #111a33', { targetId: 'ad-sec-spec' }),
      item('comment', 'ad-cmt-7', 0, 1972, 702, 340, '强调色不超一成，异常与主色分开。', { targetId: 'ad-f-components' }),
      item('comment', 'ad-cmt-8', 738, 1972, 702, 340, '顶部按钮与侧栏都能回到工作台。', { targetId: 'ad-f-components' }),
      item('note', 'ad-note-5', 0, 2348, 702, 340, '色彩三层\n基础、语义、组件；主色靛蓝，辅色蓝紫。', { targetId: 'ad-sec-spec' }),
      item('note', 'ad-note-6', 738, 2348, 702, 340, '组件库\n7 个组件，改主组件即同步全部实例。', { targetId: 'ad-sec-spec' }),
    ],
  },
  ];
};

/* ------------------------------------------------------------------ *
 * 组装 Project
 * ------------------------------------------------------------------ */
const FLOWS: Project['flows'] = [
  { id: 'ad-flow-main', name: '订单履约主流程', start: 'ad-f-overview', description: '从总览进入订单列表，审核通过后填写发货信息，完成发货并返回列表。' },
  { id: 'ad-flow-exception', name: '异常订单处理', start: 'ad-f-exception', description: '在异常工作台选择冻结订单，解除异常后填写发货信息完成发货。' },
  { id: 'ad-flow-spec', name: '设计规范导览', start: 'ad-f-components', description: '在同一画布查看设计令牌、色板字阶与 7 个可复用组件实例。' },
];

const DESIGN = [
  '使命：让履约运营在一屏内看清「当前状态、下一步动作、异常所在」。',
  '风格：冷白画布 #f2f5fb + 靛蓝主色 #4f46e5 + 蓝紫辅助 #7c5cff，深墨侧栏；卡片 1px 冷灰描边 + 轻投影。',
  '栅格：4px 基础步进、8px 节奏；正文 13px/1.5，指标数字 26px 等宽，表格数字右对齐。',
  '规则：每屏一个主操作；状态 = 文案 + 色点 + 浅底色；异常必须给出解除路径；动效只承担状态切换（80ms 按下 / 150ms 悬停 / 220ms 转场，reduced-motion 关闭）。',
  '约定：画布默认 HTML 为静态可读快照（无插值 / 条件隐藏 / 循环模板），动态值使用 data-ds-bind + 内置文字；搜索与筛选列表使用画布状态；抽屉内联校验并重置表单，全部为虚构演示数据。',
].join('\n');

export function adminDemo(): Project {
  return {
    version: 1,
    id: 'demo-admin',
    name: '企业中台',
    revision: 0,
    updatedAt: 1700000000001,
    boards: BOARDS(),
    links: buildLinks(),
    flows: FLOWS,
    tokens: { ...TOKENS },
    components: COMPONENTS,
    assets: ASSETS,
    libraries: [...LIB_ENABLED],
    design: DESIGN,
    data: {
      ...DATA,
      dsVariables: {
        active: '冷白 · 靛蓝',
        themes: [{
          name: '冷白 · 靛蓝',
          variables: VARS.map(([key, layer, value]) => ({ key, layer, value })),
        }],
      },
    },
    platform: 'desktop',
    style: 'enterprise',
  };
}

