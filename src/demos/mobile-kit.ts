import type {Asset, ComponentDef} from '../model'

/** 城浪 CITYWAVE · 手机软件（手机参考）公共设计套件：令牌、图标、基础样式、主组件与实例渲染。 */

export const LIB = '城浪 · 组件'

export const LOGO = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTYiIGZpbGw9IiNGRkQzMzgiLz48cGF0aCBkPSJNMzIgOWw2LjIgMTYuOEw1NSAzMmwtMTYuOCA2LjJMMzIgNTVsLTYuMi0xNi44TDkgMzJsMTYuOC02LjJ6IiBmaWxsPSIjMTAxQTNBIi8+PGNpcmNsZSBjeD0iMzIiIGN5PSIzMiIgcj0iNiIgZmlsbD0iIzEyQ0RCNiIvPjwvc3ZnPg=='
export const QR = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0NCA0NCI+PHJlY3Qgd2lkdGg9IjQ0IiBoZWlnaHQ9IjQ0IiByeD0iNiIgZmlsbD0iI0ZGRkRGNyIvPjxwYXRoIGZpbGw9IiMxMDFBM0EiIGZpbGwtcnVsZT0iZXZlbm9kZCIgZD0iTTQgNGgxMnYxMkg0ek03IDd2Nmg2Vjd6TTI4IDRoMTJ2MTJIMjh6TTMxIDd2Nmg2Vjd6TTQgMjhoMTJ2MTJINHpNNyAzMXY2aDZ2LTZ6Ii8+PHBhdGggZmlsbD0iIzEwMUEzQSIgZD0iTTkgOWgydjJIOXpNMzMgOWgydjJoLTJ6TTkgMzNoMnYySDl6TTIwIDVoM3YzaC0zek0yMCAxMmgzdjNoLTN6TTUgMjBoM3YzSDV6TTEyIDIwaDd2M2gtN3pNMjEgMjFoM3Y2aC0zek0yOCAyMGg0djNoLTR6TTM1IDIwaDR2M2gtNHpNMjAgMzBoNHYzaC00ek0yOCAzMGg2djNoLTZ6TTM2IDMxaDN2M2gtM3pNMjEgMzZoNnYzaC02ek0zMSAzNmgzdjNoLTN6TTM3IDM2aDN2M2gtM3oiLz48L3N2Zz4='

export const ASSETS: Asset[] = [
  {id: 'mb-a-logo', name: '城浪星芒标 · 向日黄', kind: 'svg', data: LOGO, tags: ['品牌', '标识'], favorite: true},
  {id: 'mb-a-qr', name: '入场码样张 · 墨线', kind: 'svg', data: QR, tags: ['票务', '图形']}
]

/** 语义令牌：全部以 CSS 变量注入，可在设计系统面板直接改值换肤。 */
export const TOKENS: Record<string, string> = {
  teal: '#12CDB6',
  'teal-deep': '#079686',
  blue: '#2B50FF',
  sun: '#FFD338',
  coral: '#FF6A4D',
  navy: '#0D1B4C',
  ink: '#101A3A',
  paper: '#F5F0E4',
  card: '#FFFDF7',
  muted: '#55618A',
  line: '#CFC8B4',
  'font-sans': '-apple-system,"PingFang SC","HarmonyOS Sans SC","Microsoft YaHei",system-ui,sans-serif',
  'font-mono': '"DIN Alternate","Bahnschrift","SFMono-Regular",ui-monospace,monospace',
  'radius-s': '10px',
  'radius-m': '16px',
  'radius-l': '26px',
  'radius-pill': '999px',
  gutter: '20px',
  'safe-top': '54px',
  'safe-bottom': '34px',
  touch: '44px',
  'motion-fast': '120ms',
  'motion-base': '220ms',
  'ease-spring': 'cubic-bezier(.2,.9,.25,1.2)'
}

/** 演示数据初始值（全部为虚构示例，不连接任何服务）。 */
export const DATA = {
  fav: {night: false, photo: false, market: false},
  filter: {cat: 'all', count: 24, area: 'all'},
  order: {slot: 'sat', slotLabel: '周六 19:30', qty: 2, total: 136, name: '林小满', phone: '138 0013 8000'}
}

const PATHS: Record<string, string> = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
  ticket: '<path d="M4 8.2A2.2 2.2 0 0 1 6.2 6h11.6A2.2 2.2 0 0 1 20 8.2v1.6a2.2 2.2 0 0 0 0 4.4v1.6a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 15.8v-1.6a2.2 2.2 0 0 0 0-4.4z"/><path d="M14.5 6.5v2M14.5 11v2M14.5 15.5v2"/>',
  sliders: '<path d="M4 7h8M17 7h3M4 17h3M12 17h8"/><circle cx="14.5" cy="7" r="2.2"/><circle cx="9.5" cy="17" r="2.2"/>',
  heart: '<path d="M12 20S4.5 15.6 4.5 10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  back: '<path d="M14.5 5 7.5 12l7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  pin: '<path d="M12 21s6.3-5.4 6.3-10.6a6.3 6.3 0 1 0-12.6 0C5.7 15.6 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.4V12l3 1.9"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  minus: '<path d="M5.5 12h13"/>',
  check: '<path d="m5 12.6 4.6 4.6L19 7.4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  spark: '<path d="M12 3.2l2.2 6.1 6.1 2.2-6.1 2.2L12 19.8l-2.2-6.1-6.1-2.2 6.1-2.2z"/>',
  users: '<circle cx="9" cy="8.2" r="3.2"/><path d="M2.8 19.2c.6-3.1 3-4.7 6.2-4.7s5.6 1.6 6.2 4.7M16 5.4a3.1 3.1 0 0 1 0 5.7M17.6 14.9c2.1.5 3.4 1.9 3.8 4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'
}

export const ic = (name: string, size = 22, fill = false): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`

export const statusBar = (): string =>
  `<div class="sb"><b>9:41</b><span><svg viewBox="0 0 62 12" width="62" height="12" fill="currentColor" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="4.4" y="6" width="3" height="6" rx="1"/><rect x="8.8" y="3.5" width="3" height="8.5" rx="1"/><rect x="13.2" y="1" width="3" height="11" rx="1"/><path d="M22 4.4a8.4 8.4 0 0 1 11.6 0l-1.5 1.6a6.2 6.2 0 0 0-8.6 0zM24.6 7.2a4.8 4.8 0 0 1 6.4 0l-1.5 1.6a2.6 2.6 0 0 0-3.4 0z"/><circle cx="27.8" cy="10.4" r="1.3"/><rect x="37.5" y="1" width="21" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="39.5" y="3" width="14" height="6" rx="1.5"/><rect x="59.6" y="4" width="2" height="4" rx="1"/></svg></span></div>`

/** 壳层样式拆分：按页面所需组合，全部只依赖项目令牌。 */
export const CORE_CSS = `*{box-sizing:border-box}html,body{margin:0;padding:0}body{font:14px/1.45 var(--font-sans);color:var(--ink);background:var(--paper);-webkit-font-smoothing:antialiased}[hidden]{display:none!important}button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit;-webkit-tap-highlight-color:transparent}input{font:inherit;color:inherit}:focus-visible{outline:3px solid var(--blue);outline-offset:2px}img,svg{display:block}em,i{font-style:normal}h1,h2,h3,p{margin:0}.sb{height:var(--safe-top);display:flex;align-items:flex-end;justify-content:space-between;padding:0 24px 9px 30px;font:700 15px/1 var(--font-sans);letter-spacing:.01em;color:var(--ink);flex:none}.sb span{display:inline-flex}.appbar{min-height:52px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 var(--gutter);color:var(--ink)}.eyebrow{font:700 10.5px/1.4 var(--font-mono);letter-spacing:.16em;text-transform:uppercase;color:var(--muted)}.homebar{display:flex;align-items:center;justify-content:center;height:var(--safe-bottom);pointer-events:none;color:currentColor}.homebar i{display:block;width:134px;height:5px;border-radius:9px;background:currentColor;opacity:.9}.scroll{padding-bottom:calc(84px + var(--safe-bottom))}.action{padding-bottom:calc(124px + var(--safe-bottom))}.plain{padding-bottom:calc(24px + var(--safe-bottom))}@media (prefers-reduced-motion:reduce){*{transition-duration:.001ms!important;animation-duration:.001ms!important}}`
export const ICON_CSS = `.iconbtn{width:44px;height:44px;display:inline-grid;place-items:center;border:2px solid var(--ink);border-radius:999px;background:var(--card);color:var(--ink);box-shadow:2px 2px 0 var(--ink);transition:transform var(--motion-fast) var(--ease-spring),box-shadow var(--motion-fast) var(--ease-spring);flex:none}.iconbtn:active{transform:translate(2px,2px);box-shadow:0 0 0 var(--ink)}`
export const BTN_CSS = `.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:52px;padding:0 22px;border:2px solid var(--ink);border-radius:var(--radius-pill);background:var(--sun);color:var(--ink);font:800 16px/1 var(--font-sans);letter-spacing:.02em;box-shadow:3px 3px 0 var(--ink);transition:transform var(--motion-fast) var(--ease-spring),box-shadow var(--motion-fast) var(--ease-spring),background-color var(--motion-fast) ease;white-space:nowrap}.btn:active{transform:translate(3px,3px);box-shadow:0 0 0 var(--ink)}.btn.blue{background:var(--blue);color:#fff}.btn.wide{width:100%}.btn.light{background:transparent;color:var(--paper);border-color:var(--paper);box-shadow:none}.btn.light:active{transform:scale(.98);background:rgba(255,253,247,.12)}.cbtn:active{transform:translate(3px,3px);box-shadow:0 0 0 var(--ink)!important}`
export const ACT_CSS = `.actionbar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px var(--gutter) calc(12px + var(--safe-bottom));background:var(--card);border-top:2px solid var(--ink);color:var(--ink)}.actionbar .homebar{position:absolute;left:0;right:0;bottom:0;height:var(--safe-bottom)}`
export const TAB_CSS = `.tab{position:fixed;left:0;right:0;bottom:0;z-index:30;height:calc(60px + var(--safe-bottom));padding:0 16px var(--safe-bottom);display:grid;grid-template-columns:repeat(3,1fr);align-items:center;background:var(--card);border-top:2px solid var(--ink);color:var(--ink)}.tabi{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0;font:700 10.5px/1 var(--font-sans);color:var(--muted)}.tabi svg{width:34px;height:34px;padding:6px;border-radius:999px;border:2px solid transparent}.tabi.on{color:var(--ink)}.tabi.on svg{background:var(--sun);border-color:var(--ink);box-shadow:2px 2px 0 var(--ink)}.tabi .badge{position:absolute;top:0;left:calc(50% + 6px);min-width:18px;height:18px;padding:0 4px;display:grid;place-items:center;border:1.5px solid var(--ink);border-radius:999px;background:var(--coral);color:#fff;font:800 10px/1 var(--font-mono)}.tab .homebar{position:absolute;left:0;right:0;bottom:0;height:var(--safe-bottom)}`

const TICKET_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>'
const PIN_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s6.3-5.4 6.3-10.6a6.3 6.3 0 1 0-12.6 0C5.7 15.6 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.3"/></svg>'
const USERS_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.2" r="3.2"/><path d="M2.8 19.2c.6-3.1 3-4.7 6.2-4.7s5.6 1.6 6.2 4.7M16 5.4a3.1 3.1 0 0 1 0 5.7"/></svg>'

const BTN_STYLE = 'display:inline-flex;align-items:center;justify-content:center;gap:8px;height:52px;padding:0 22px;border:2px solid var(--ink);border-radius:999px;background:var(--sun);color:var(--ink);font:800 16px/1 var(--font-sans);letter-spacing:.02em;box-shadow:3px 3px 0 var(--ink);cursor:pointer;transition:transform .12s var(--ease-spring),box-shadow .12s var(--ease-spring)'
const btn = (style: string): string => `<button type="button" data-ds-id="mb-cbtn" class="cbtn" style="${style}">{{label}}</button>`
const CHIP_STYLE = 'display:inline-flex;align-items:center;height:36px;padding:0 16px;border:2px solid var(--ink);border-radius:999px;background:var(--card);color:var(--ink);font:700 13px/1 var(--font-sans);white-space:nowrap'
const chip = (style: string): string => `<span data-ds-id="mb-cchip" style="${style}">{{label}}</span>`

// data-ds-if 必须挂在 HTML 元素上：SVG 元素没有 hidden IDL 属性，条件切换不会反映到属性。
const HEART_ON = '<span data-ds-id="{{onId}}" data-ds-if="{{onIf}}" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:var(--coral)" aria-hidden="true"><path d="M12 20S4.5 15.6 4.5 10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg></span>'
const HEART_OFF = '<span data-ds-id="{{offId}}" data-ds-if="{{offIf}}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20S4.5 15.6 4.5 10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg></span>'

/** 四个主组件：页面只放实例，修改主组件会同步全部实例。 */
export const COMPONENTS: ComponentDef[] = [
  {
    id: 'mb-c-btn', name: '主按钮', library: LIB, version: 1, description: '预约路径的主操作：高 52、2px 墨线、硬投影 3px，按下位移回弹。',
    props: {label: '立即预约'},
    html: btn(BTN_STYLE),
    variants: {
      '蓝色': btn(BTN_STYLE.replace('background:var(--sun);color:var(--ink)', 'background:var(--blue);color:#fff')),
      '虚线': btn(BTN_STYLE.replace('background:var(--sun);color:var(--ink)', 'background:var(--card);color:var(--muted)').replace('box-shadow:3px 3px 0 var(--ink)', 'border-style:dashed;box-shadow:none'))
    }
  },
  {
    id: 'mb-c-chip', name: '筛选胶囊', library: LIB, version: 1, description: '分类与区域筛选；未选纸白底，选中墨底向日黄字。',
    props: {label: '全部'},
    html: chip(CHIP_STYLE),
    variants: {'选中': chip(CHIP_STYLE.replace('background:var(--card);color:var(--ink)', 'background:var(--ink);color:var(--sun);box-shadow:2px 2px 0 var(--teal)'))}
  },
  {
    id: 'mb-c-event', name: '活动条目', library: LIB, version: 1, description: '热榜列表行：序号海报 + 标签 + 标题 + 时间地点 + 收藏按钮；收藏图标由 fav.* 数据驱动。',
    props: {no: '01', tag: '活动', title: '活动标题', meta: '时间 · 地点', goId: 'mb-go', favId: 'mb-fav', onId: 'mb-fav-on', offId: 'mb-fav-off', onIf: 'fav.on', offIf: '!fav.on'},
    html: `<article data-ds-id="mb-crow" style="display:grid;grid-template-columns:76px minmax(0,1fr) 44px;gap:12px;align-items:center;width:100%;padding:8px 0;border-bottom:1.5px dashed var(--line)"><span style="position:relative;display:block;width:76px;height:84px;border-radius:16px;border:2px solid var(--ink);overflow:hidden;background:radial-gradient(circle at 72% 26%,var(--sun) 0 17%,transparent 17.5%),linear-gradient(140deg,var(--teal) 0 55%,var(--blue) 55%)"><b style="position:absolute;left:8px;bottom:5px;font:900 24px/1 var(--font-mono);color:var(--ink);letter-spacing:-.02em;text-shadow:0 1px 0 var(--card)">{{no}}</b></span><span style="display:block;min-width:0"><em style="display:block;font:700 10px/1.4 var(--font-mono);letter-spacing:.12em;color:var(--teal-deep)">{{tag}}</em><button type="button" data-ds-id="{{goId}}" style="display:flex;align-items:center;width:100%;min-height:44px;margin:0;padding:0;font:800 15.5px/1.3 var(--font-sans);color:var(--ink);letter-spacing:-.01em;text-align:left;cursor:pointer">{{title}}</button><small style="display:block;margin-top:2px;font:500 11.5px/1.4 var(--font-sans);color:var(--muted)">{{meta}}</small></span><button type="button" data-ds-id="{{favId}}" aria-label="收藏活动" style="display:grid;place-items:center;width:44px;height:44px;border:2px solid var(--ink);border-radius:999px;background:var(--card);color:var(--ink);cursor:pointer">${HEART_ON}${HEART_OFF}</button></article>`
  },
  {
    id: 'mb-c-ticket', name: '电子票', library: LIB, version: 1, description: '票夹里的电子票根：主券绑定时间/数量/入场人，副券为入场码样张。',
    props: {title: '浦江夜航 · 声音漫游', dateId: 'mb-ct-date', dateBind: 'order.slotLabel', date: '周六 19:30', qtyId: 'mb-ct-qty', qtyBind: 'order.qty', qty: '2', nameId: 'mb-ct-name', nameBind: 'order.name', name: '林小满', code: 'CW-0614-0921'},
    html: `<div data-ds-id="mb-cticket" style="position:relative;display:grid;grid-template-columns:minmax(0,1fr) 104px;margin:0 20px;border:2px solid var(--ink);border-radius:24px;background:var(--card);color:var(--ink);box-shadow:5px 5px 0 var(--ink);overflow:hidden"><div style="padding:16px 12px 15px 16px;min-width:0;background:linear-gradient(180deg,var(--teal) 0 6px,var(--card) 6px)"><div style="display:flex;align-items:center;gap:6px;margin-top:4px;font:800 10px/1 var(--font-mono);letter-spacing:.13em;color:var(--teal-deep)"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 3.2l2.2 6.1 6.1 2.2-6.1 2.2L12 19.8l-2.2-6.1-6.1-2.2 6.1-2.2z"/></svg>CITYWAVE · 电子票</div><b style="display:block;margin:8px 0;font:900 21px/1.22 var(--font-sans);letter-spacing:-.01em">{{title}}</b><span style="display:flex;align-items:center;gap:6px;font:800 13px/1.4 var(--font-sans)">${TICKET_ICON}<b data-ds-id="{{dateId}}" data-ds-bind="{{dateBind}}" style="font:800 13px/1.4 var(--font-sans)">{{date}}</b></span><span style="display:flex;align-items:center;gap:6px;margin-top:5px;font:600 11.5px/1.4 var(--font-sans);color:var(--muted)">${PIN_ICON}<span>十六铺码头 2 号口 · 提前 15 分钟</span></span><span style="display:flex;align-items:center;gap:6px;margin-top:5px;font:600 11.5px/1.4 var(--font-sans);color:var(--muted)">${USERS_ICON}<span><b data-ds-id="{{qtyId}}" data-ds-bind="{{qtyBind}}" style="font:800 13px/1 var(--font-mono);color:var(--ink)">{{qty}}</b> 张 · <b data-ds-id="{{nameId}}" data-ds-bind="{{nameBind}}" style="font-weight:800;color:var(--ink)">{{name}}</b></span></span></div><div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:12px 8px;border-left:2px dashed var(--ink);background:var(--paper);text-align:center"><em style="font:700 9.5px/1 var(--font-mono);letter-spacing:.14em;color:var(--muted)">入场码</em><img src="${QR}" alt="入场码样张" width="72" height="72" style="display:block;width:72px;height:72px;border:2px solid var(--ink);border-radius:12px;background:var(--card)"><b style="font:800 12px/1 var(--font-mono);letter-spacing:.06em">{{code}}</b><small style="font:600 9.5px/1.25 var(--font-sans);color:var(--muted)">演示样张 · 截图无效</small></div></div>`
  }
]

const escAttr = (value: string): string => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

/**
 * 手写实例：按主组件模板插值，保留主组件的组件标记与覆盖值；
 * 为每个后代节点补上稳定的 mb- 前缀 data-ds-id，行为与设计器插入的实例一致。
 */
export function inst(componentId: string, id: string, values: Record<string, string>, variant = '', state: '默认' | '禁用' = '默认'): string {
  const def = COMPONENTS.find(c => c.id === componentId)
  if (!def) throw Error('未知组件：' + componentId)
  const merged = {...def.props, ...values}
  let html = variant && def.variants?.[variant] ? def.variants[variant] : def.html
  html = html.replace(/\{\{\s*([a-zA-Z_][\w-]*)\s*\}\}/g, (_, key: string) => {
    if (!Object.hasOwn(merged, key)) throw Error(`组件 ${componentId} 缺少参数 ${key}`)
    return merged[key]
  })
  if (/\{\{|\}\}/.test(html)) throw Error(`组件 ${componentId} 存在未替换参数`)
  const overrides = escAttr(JSON.stringify({values, variant, state}))
  const start = html.search(/<[a-zA-Z]/)
  const end = html.indexOf('>', start)
  let root = html.slice(start, end)
  if (root.includes('data-ds-id="')) root = root.replace(/data-ds-id="[^"]*"/, `data-ds-id="${id}"`)
  else root = root.replace(/^<([a-zA-Z][\w-]*)/, `<$1 data-ds-id="${id}"`)
  if (root.endsWith('/')) root = root.slice(0, -1).trimEnd() + ` data-ds-component="${componentId}" data-ds-overrides="${overrides}" /`
  else root += ` data-ds-component="${componentId}" data-ds-overrides="${overrides}"`
  if (state === '禁用') {
    // 与 renderInstance 的「禁用」状态（instances.ts）保持同一语义：真实 disabled + inert + aria-disabled，并压低透明度
    root = root.replace(/ style="([^"]*)"/, (_, style: string) => ` style="${style};opacity:.55"`)
    root += ' aria-disabled="true" inert'
    if (/^<(?:button|input|select|textarea|fieldset|option)\b/i.test(root)) root += ' disabled'
  }
  let n = 0
  const leaf = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'g'])
  const rest = html.slice(end).replace(/<([a-zA-Z][\w-]*)(?=[\s/>])/g, (tag, name: string, offset: number, source: string) => {
    if (leaf.has(name)) return tag
    const close = source.indexOf('>', offset)
    const inner = source.slice(offset, close)
    if (!inner.includes('data-ds-id="')) return `${tag} data-ds-id="${id}-n${++n}"`
    return tag
  })
  return html.slice(0, start) + root + rest
}

export const doc = (title: string, css: string, body: string): string =>
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${css}</style></head><body>${body}</body></html>`
