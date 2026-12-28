import type { Board, Flow, Frame, Item, Link, Project } from '../model'
import { CORE_CSS, doc, ic, statusBar } from './mobile-kit'
import { kit } from './kit'

/**
 * 城浪 CITYWAVE · 手机软件（手机参考）· 第三画板「移动组件实战」。
 * A 页陈列内置设计适配（Vant / 自研 iOS / Ionic），B 页是可操作的预约提醒个人设置。
 * 全部为离线静态 HTML + 内联样式，无脚本、无外链；Vant / Ionic 为各自项目商标，此处只是设计适配。
 */

const A = 'mb-kit-a'
const B = 'mb-kit-b'
const BOARD = 'mb-b-kit'
const DISCOVER = 'mb-f-discover'
const FLOW_ID = 'mb-flow-kits'
const KIT_LIB = '城浪 · 组件'

/** 预约提醒演示数据初始值（全部为虚构示例，与原型引擎的 kit.* 模拟数据一一对应）。 */
const KIT_DATA = { arrive: false, change: false, lead: '提前 1 天', channel: '应用内通知', segList: true, segQuiet: false }

const css = (...parts: string[]) => parts.join('')

/** 为内置选择器补上可读的无障碍名称；只替换 aria-label，不改动组件结构、样式或组件标记。 */
const named = (html: string, label: string): string => html.replace('aria-label="选择"', `aria-label="${label}"`)

/**
 * 给内置控件的原生输入元素补上真实双向绑定：原型引擎按 data-ds-bind 在进入页面 / 数据变化时
 * 同步 checked 与 value（回填实际控件状态），用户操作触发的原生 input 事件再写回 kit.*。
 * 只新增一个 data-ds-bind 属性，保留主组件标记、参数覆盖与内置样式。
 */
const bindCheck = (html: string, path: string): string =>
  html.replace('<input type="checkbox"', `<input type="checkbox" data-ds-bind="${path}"`)
const bindSelect = (html: string, path: string): string =>
  html.replace(/<select\b/, `<select data-ds-bind="${path}"`)

/**
 * 分段选择同样用真实原生控件：给内置 kit-ios-segment 的两个原生 checkbox 分别绑定
 * kit.segList / kit.segQuiet，再由输入事件链接保证同一时刻只勾选一段（见 LINKS）。
 * 只新增 data-ds-bind 属性，保留主组件标记、参数覆盖与内置样式；主组件重渲染时
 * data-ds-bind 会被 instances.ts 的运行时属性继承保留。
 */
const bindSegment = (html: string, paths: [string, string]): string => {
  let index = 0
  const out = html.replace(/<input type="checkbox"/g, tag => {
    const path = paths[index++]
    if (!path) throw Error('分段选择实例的原生 checkbox 数量超出预期')
    return `${tag} data-ds-bind="${path}"`
  })
  if (index !== paths.length) throw Error(`分段选择实例应有 ${paths.length} 个原生 checkbox，实际 ${index}`)
  return out
}

// ───────────────────────── 公共外壳（城浪风格：墨线、硬投影、纸白卡片、安全区） ─────────────────────────

const BASE_CSS = `.kg{min-height:100vh;display:flex;flex-direction:column;background:var(--paper);color:var(--ink);padding-bottom:0}.kg .homebar{margin-top:auto;height:var(--safe-bottom);flex:none}.kg .sb{color:var(--ink)}.kg-bar{padding-top:0;min-height:48px}.kg-brand{display:flex;align-items:center;gap:9px;min-width:0}.kg-mark{display:grid;place-items:center;flex:none;width:34px;height:34px;border:2px solid var(--ink);border-radius:10px;background:var(--sun);box-shadow:2px 2px 0 var(--ink);color:var(--ink)}.kg-mark--teal{background:var(--teal)}.kg-brand b{display:block;font:900 16px/1.15 var(--font-sans);letter-spacing:.01em}.kg-brand em{display:block;margin-top:1px;font:700 8.5px/1.4 var(--font-mono);letter-spacing:.13em;color:var(--muted)}.kg-pill{flex:none;display:inline-flex;align-items:center;height:26px;padding:0 10px;border:2px solid var(--ink);border-radius:999px;background:var(--card);box-shadow:2px 2px 0 var(--teal);font:800 10px/1 var(--font-mono);letter-spacing:.03em;white-space:nowrap}.kg-head{padding:2px var(--gutter) 0}.kg-head h1{margin:5px 0 4px;font:900 27px/1.16 var(--font-sans);letter-spacing:-.01em}.kg-head h1 em{display:inline-block;margin-left:2px;padding:0 7px 1px;border:2px solid var(--ink);border-radius:10px;background:var(--teal);box-shadow:2px 2px 0 var(--ink);line-height:1.12;transform:rotate(-1.5deg)}.kg-head p{font:600 11.5px/1.45 var(--font-sans);color:var(--muted)}.kg-stack{display:flex;flex-direction:column;gap:9px;padding:10px var(--gutter) 10px}.kg-card{padding:11px 12px 12px;border:2px solid var(--ink);border-radius:18px;background:var(--card);box-shadow:4px 4px 0 var(--ink)}.kg-ch{display:flex;align-items:baseline;gap:7px;margin-bottom:8px}.kg-ch i{font:800 10px/1 var(--font-mono);letter-spacing:.06em;color:var(--teal-deep)}.kg-ch h2{font:900 14.5px/1.2 var(--font-sans);letter-spacing:-.01em}.kg-src{margin-left:auto;font:700 9px/1 var(--font-mono);letter-spacing:.04em;color:var(--muted);white-space:nowrap}`

/** 每个库小组只声明自己的 --primary，让内置控件保持原库品牌色；选中描边与勾选强调色随之取色。 */
const LIB_CSS = `.lib-vant{--primary:#1989fa}.lib-ios{--primary:#007aff}.lib-ionic{--primary:#0054e9}`

// ───────────────────────── A 页 · 控件陈列 ─────────────────────────

const A_CSS = `.kg-samples{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px}.kg-s{display:flex;flex-direction:column;gap:4px;min-width:0}.kg-s small{font:700 9px/1.3 var(--font-sans);color:var(--muted);text-align:center;white-space:nowrap}.kg-libs{display:flex;flex-direction:column;gap:7px}.kg-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}.kg-steps li{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px;align-items:start}.kg-steps b{display:grid;place-items:center;width:22px;height:22px;border:2px solid var(--ink);border-radius:7px;background:var(--sun);box-shadow:1.5px 1.5px 0 var(--ink);font:800 11px/1 var(--font-mono)}.kg-steps span{font:600 11px/1.5 var(--font-sans);color:var(--ink)}.kg-steps strong{font-weight:900;color:var(--teal-deep)}.kg-tip{margin:7px 2px 0;font:600 9.5px/1.5 var(--font-sans);color:var(--muted)}.kg-libs label{background:transparent!important;box-shadow:none!important;border-radius:8px;cursor:pointer;transition:background-color var(--motion-base) ease,box-shadow var(--motion-base) ease}.kg-libs label:has(input:checked){background:#fff!important;box-shadow:0 1px 4px #0002!important}`

const aHtml = (): string => doc('移动组件实战 · 控件陈列 · 城浪 CITYWAVE', css(CORE_CSS, BASE_CSS, LIB_CSS, A_CSS), `<main class="screen kg kga" data-ds-id="mb-kit-a">${statusBar()}<div class="appbar kg-bar"><div class="kg-brand"><span class="kg-mark">${ic('spark', 18)}</span><span><b>移动组件实战</b><em>KIT LAB · A 陈列</em></span></div><span class="kg-pill">A · 控件陈列</span></div><header class="kg-head"><span class="eyebrow">BUILT-IN ADAPTATIONS · 真库控件</span><h1>真库控件，<em>放进城浪里</em></h1><p>Vant 与自研 iOS 的内置设计适配：可点、可改、可离线导出。</p></header><div class="kg-stack"><section class="kg-card"><header class="kg-ch"><i>01</i><h2>按钮</h2><span class="kg-src">Vant / Ionic · 设计适配</span></header><div class="lib-vant">${kit('kit-vant-button', 'mb-kit-next', { text: '下一步 · 去设预约提醒' })}</div><div class="kg-samples"><div class="kg-s lib-vant">${kit('kit-vant-button', 'mb-kit-next-alt', { text: '次要' }, '次要')}<small>Vant · 变体 次要</small></div><div class="kg-s lib-vant">${kit('kit-vant-button', 'mb-kit-off', { text: '禁用' }, '', '禁用')}<small>Vant · 状态 禁用</small></div><div class="kg-s lib-ionic">${kit('kit-ionic-button', 'kit-ionic-s', { text: 'Ionic' }, '次要')}<small>Ionic · 变体 次要</small></div></div></section><section class="kg-card"><header class="kg-ch"><i>02</i><h2>单元格 &amp; 分段选择</h2><span class="kg-src">自研 iOS / Vant · 设计适配</span></header><div class="kg-libs"><div class="lib-ios">${bindSegment(kit('kit-ios-segment', 'kit-ios-segment', { text: '提醒清单', slot: '安静时段' }), ['kit.segList', 'kit.segQuiet'])}</div><div class="lib-vant">${kit('kit-vant-cell', 'kit-vant-cell', { text: '单元格 · 提醒方式', slot: '应用内通知 · 点这里展开查看说明' })}</div><div class="lib-ios">${kit('kit-ios-cell', 'kit-ios-cell', { text: '单元格 · 提前量', slot: '默认提前 1 天 · 可在 B 页更改' })}</div></div><p class="kg-tip">分段选择与单元格都是内置定义：分段选择为真实单选互斥（点选后写回模拟数据），点单元格标题可展开查看内容。</p></section><section class="kg-card"><header class="kg-ch"><i>03</i><h2>在「资源 → 组件」里修改</h2><span class="kg-src">HOW TO</span></header><ol class="kg-steps"><li><b>1</b><span>打开左侧「<strong>资源</strong>」→ 顶部「<strong>组件</strong>」，在「浏览组件库」选择 <strong>Vant</strong> 或 <strong>自研 iOS</strong>。</span></li><li><b>2</b><span>点选组件，改参数 text / slot、变体「次要」或状态「默认 / 选中 / 禁用」后插入；选中实例点「编辑选中实例」，改主组件并保存后全部实例同步。</span></li><li><b>3</b><span>以上为离线设计适配（可编辑 HTML 与样式），不含官方框架运行时，也不代表官方出品。</span></li></ol></section></div><div class="homebar"><i></i></div></main>`)

// ───────────────────────── B 页 · 预约提醒个人设置 ─────────────────────────

const B_CSS = `.kg-head--tight h1{margin-bottom:0;font-size:26px}.kg-preview{margin:7px var(--gutter) 0;padding:8px 12px 9px;border:2px solid var(--ink);border-radius:18px;background:var(--navy);color:var(--paper);box-shadow:4px 4px 0 var(--teal)}.kg-pv-top{display:flex;align-items:center;justify-content:space-between;gap:8px}.kg-pv-tag{font:700 9px/1 var(--font-mono);letter-spacing:.12em;color:var(--teal)}.kg-pv-dot{display:inline-flex;align-items:center;height:18px;padding:0 7px;border:1.5px solid rgba(255,253,247,.45);border-radius:999px;font:700 8.5px/1 var(--font-mono);letter-spacing:.05em;color:rgba(255,253,247,.82)}.kg-pv-line{margin:4px 0 1px;font:800 13px/1.35 var(--font-sans)}.kg-pv-line b{color:var(--sun)}.kg-pv-text{font:600 11px/1.45 var(--font-sans);color:rgba(255,253,247,.84)}.kg-pv-text b{color:var(--teal);font-weight:800}.kg-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}.kg-tag{display:inline-flex;align-items:center;height:20px;padding:0 8px;border:1.5px solid rgba(255,253,247,.35);border-radius:999px;font:700 9.5px/1 var(--font-sans);color:rgba(255,253,247,.72);white-space:nowrap}.kg-tag--on{border-color:var(--ink);background:var(--teal);color:var(--ink);box-shadow:1.5px 1.5px 0 var(--ink)}.kgb-body{display:flex;flex-direction:column;gap:6px;padding:5px var(--gutter) 0}.kg-card--tight{padding:8px 12px 8px}.kgb-body .kg-ch{margin-bottom:5px}.kg-fb{display:flex;align-items:center;gap:4px;min-height:16px;margin:0 0 1px 30px;font:700 10.5px/1.35 var(--font-sans)}.kg-fb span{display:inline-flex;align-items:center;gap:4px}.kg-on{color:var(--teal-deep)}.kg-off{color:var(--muted)}.kg-fb b{font-weight:800;color:var(--ink)}.kg-field + .kg-field{margin-top:5px}.kg-lab{display:block;margin-bottom:3px;font:800 11px/1.3 var(--font-sans);color:var(--ink)}.kg-field .kg-fb{margin:3px 0 0}.kg-actions{display:flex;flex-direction:column;gap:5px;padding:5px var(--gutter) 3px}.kg-note{margin:0;font:600 9.5px/1.4 var(--font-sans);color:var(--muted);text-align:center}`

const bHtml = (): string => doc('预约提醒个人设置 · 移动组件实战 · 城浪 CITYWAVE', css(CORE_CSS, BASE_CSS, LIB_CSS, B_CSS), `<main class="screen kg kgb" data-ds-id="mb-kit-b">${statusBar()}<div class="appbar kg-bar"><div class="kg-brand"><span class="kg-mark kg-mark--teal">${ic('calendar', 18)}</span><span><b>预约提醒</b><em>REMINDER SETTINGS · 演示</em></span></div><span class="kg-pill">B · 个人设置</span></div><header class="kg-head kg-head--tight"><span class="eyebrow">LIVE CONTROLS · 点按即刻反馈</span><h1>提醒，按<em>你的节奏</em></h1></header><section class="kg-preview" aria-label="当前提醒方案预览"><div class="kg-pv-top"><span class="kg-pv-tag">城浪 · 提醒预览</span><span class="kg-pv-dot">演示数据</span></div><p class="kg-pv-line"><b>浦江夜航</b> · 周六 19:30 · 十六铺码头</p><p class="kg-pv-text">将在 <b data-ds-bind="kit.lead">提前 1 天</b> 通过 <b data-ds-bind="kit.channel">应用内通知</b> 提醒你</p><div class="kg-tags"><span class="kg-tag kg-tag--on" data-ds-if="kit.arrive" hidden>到场提醒 · 开</span><span class="kg-tag" data-ds-if="!kit.arrive">到场提醒 · 关</span><span class="kg-tag kg-tag--on" data-ds-if="kit.change" hidden>改期通知 · 开</span><span class="kg-tag" data-ds-if="!kit.change">改期通知 · 关</span></div></section><div class="kgb-body"><section class="kg-card kg-card--tight"><header class="kg-ch"><i>01</i><h2>要收到哪些提醒</h2><span class="kg-src">复选框 · Vant / 自研 iOS</span></header><div class="lib-vant">${bindCheck(kit('kit-vant-check', 'mb-kit-arrive', { text: '到场提醒 · 出发前提醒我' }), 'kit.arrive')}</div><p class="kg-fb"><span class="kg-on" data-ds-if="kit.arrive" hidden>✓ 已开启 · 按提前量提醒到场</span><span class="kg-off" data-ds-if="!kit.arrive">○ 已关闭 · 不发到场提醒</span></p><div class="lib-ios">${bindCheck(kit('kit-ios-check', 'mb-kit-change', { text: '改期与取消通知' }), 'kit.change')}</div><p class="kg-fb"><span class="kg-on" data-ds-if="kit.change" hidden>✓ 已开启 · 场次变动会通知你</span><span class="kg-off" data-ds-if="!kit.change">○ 已关闭 · 场次变动不通知</span></p></section><section class="kg-card kg-card--tight"><header class="kg-ch"><i>02</i><h2>提前多久 · 怎么提醒</h2><span class="kg-src">选择器 · Vant / 自研 iOS</span></header><div class="kg-field"><span class="kg-lab">提前量</span><div class="lib-vant">${bindSelect(named(kit('kit-vant-select', 'mb-kit-lead', { text: '提前 1 天', slot: '提前 2 小时' }), '提前量'), 'kit.lead')}</div><p class="kg-fb kg-on">当前：<b data-ds-bind="kit.lead">提前 1 天</b> 提醒</p></div><div class="kg-field"><span class="kg-lab">提醒渠道</span><div class="lib-ios">${bindSelect(named(kit('kit-ios-select', 'mb-kit-channel', { text: '应用内通知', slot: '仅票夹角标' }), '提醒渠道'), 'kit.channel')}</div><p class="kg-fb kg-on">当前：<b data-ds-bind="kit.channel">应用内通知</b></p></div></section></div><div class="kg-actions"><div class="lib-vant">${kit('kit-vant-button', 'mb-kit-try', { text: '保存并去发现活动' })}</div><div class="lib-ios">${kit('kit-ios-button', 'mb-kit-prev', { text: '返回组件陈列' }, '次要')}</div><p class="kg-note">演示数据 · 保存只跳到发现页，不会真实发送通知；设置仅在本次原型会话内保留。</p></div><div class="homebar"><i></i></div></main>`)

// ───────────────────────── 交互（原型引擎） ─────────────────────────

/** 触发元素的 data-ds-id 与 link.id、link.elementId 三者一致，便于在画布与链接面板里对照。 */
const nav = (id: string, from: string, to: string, transition: string, duration: number): Link =>
  ({ id, from, elementId: id, to, trigger: 'click', action: 'navigate', transition, duration })

/** 原生控件 input 事件写回：可按 event.input 条件执行，用于分段选择的互斥约束。 */
const inputSet = (id: string, from: string, elementId: string, expr: string, when: string): Link =>
  ({ id, from, elementId, to: '', trigger: 'input', action: 'set', transition: 'none', duration: 0, value: JSON.stringify({ when, value: expr }) })

const LINKS: Link[] = [
  nav('mb-kit-next', A, B, 'slide', 320),
  nav('mb-kit-next-alt', A, B, 'slide', 320),
  // Ionic 次要按钮同样是 A→B 的真实入口，不再是无响应的样本
  ({ id: 'mb-kit-ionic', from: A, elementId: 'kit-ionic-s', to: B, trigger: 'click', action: 'navigate', transition: 'slide', duration: 320 }),
  nav('mb-kit-prev', B, A, 'left', 260),
  nav('mb-kit-try', B, DISCOVER, 'slide', 320),
  // 分段选择互斥：选中一段时清掉另一段；重复点击已选段时把自身重新勾回（等价单选语义）
  inputSet('mb-l-kit-seg-list-on', A, 'kit-ios-segment-n2', 'kit.segQuiet = false', 'input'),
  inputSet('mb-l-kit-seg-list-keep', A, 'kit-ios-segment-n2', 'kit.segList = true', '!input'),
  inputSet('mb-l-kit-seg-quiet-on', A, 'kit-ios-segment-n4', 'kit.segList = false', 'input'),
  inputSet('mb-l-kit-seg-quiet-keep', A, 'kit-ios-segment-n4', 'kit.segQuiet = true', '!input'),
]

const FLOW: Flow = {
  id: FLOW_ID,
  name: '移动组件实战：从控件陈列到预约提醒',
  start: A,
  device: 'phone',
  description: '打开后先看 A 页的按钮、单元格与分段选择陈列：点 Vant 主按钮、次要按钮或 Ionic 次要按钮都能进入 B 页的预约提醒个人设置。分段选择为真实单选互斥；勾选到场提醒、改期通知，切换提前量与提醒渠道，预览卡、标签与行内反馈会随操作即时更新；点「返回组件陈列」回到 A 页，设置仍然保留；点「保存并去发现活动」跳到发现首页。全部为演示数据，不会真实发送通知。',
}

// ───────────────────────── 画布与画板标注 ─────────────────────────

const frames = (): Frame[] => [
  { id: A, name: 'A · 控件陈列', x: 0, y: 0, width: 390, height: 844, html: aHtml(), sectionId: 'mb-it-kit-sec' },
  { id: B, name: 'B · 预约提醒', x: 486, y: 0, width: 390, height: 844, html: bHtml(), sectionId: 'mb-it-kit-sec' },
]

const items = (): Item[] => [
  // 与主工程同一套栏目栅格：画布对齐四列，说明与色板放右侧两列，分区统一内边距
  { id: 'mb-it-kit-title', kind: 'text', x: 0, y: -480, width: 1200, height: 74, text: '移动组件实战 · 内置控件设计适配 · 390 × 844', color: '#101A3A' },
  { id: 'mb-it-kit-sec', kind: 'section', x: -72, y: -150, width: 1992, height: 1258, text: '04 移动组件实战 · 控件陈列 → 预约提醒' },
  { id: 'mb-it-kit-arrow', kind: 'arrow', x: 394, y: 406, width: 88, height: 32, text: '→', targetId: B, color: '#101A3A' },
  { id: 'mb-it-kit-note', targetId: B, kind: 'note', x: 972, y: 0, width: 390, height: 450, text: '怎么玩\n点按钮去设提醒\n勾选或切换选项\n预览即时更新\n返回后设置仍保留\n保存跳到发现页' },
  { id: 'mb-it-kit-palette-label', targetId: A, kind: 'text', x: 972, y: 474, width: 876, height: 76, text: '控件库原色与城浪色板 · 8 色', color: '#101A3A' },
  { id: 'mb-it-kit-palette', targetId: A, kind: 'palette', x: 972, y: 574, width: 876, height: 96, text: '#1989FA #007AFF #0054E9 #12CDB6 #FFD338 #0D1B4C #F5F0E4 #101A3A' },
  { id: 'mb-it-kit-cm-a', kind: 'comment', x: 0, y: 868, width: 390, height: 168, text: '点按按钮，去设预约提醒', targetId: A },
  { id: 'mb-it-kit-cm-b', kind: 'comment', x: 486, y: 868, width: 390, height: 168, text: '改设置，预览即时更新', targetId: B },
]

// ───────────────────────── 追加第三画板 ─────────────────────────

/**
 * 向「手机软件（手机参考）」工程追加第三个独立画板「移动组件实战」：
 * 两张 390×844 可编辑画布（mb-kit-a / mb-kit-b）、命名手机流程 mb-flow-kits 与交互链接。
 * 主控 index.ts 在本函数之后调用 registerKits，自动注册用到的内置组件定义与组件库。
 */
export function addMobileGuide(p: Project): void {
  if (p.boards.some(b => b.id === BOARD)) return
  const board: Board = { id: BOARD, name: '移动组件实战', background: '#E7ECF0', frames: [], items: [] }
  board.frames.push(...frames())
  board.items.push(...items())
  p.boards.push(board)
  p.links.push(...LINKS.map(l => ({ ...l })))
  p.flows.push({ ...FLOW })
  if (!p.data || typeof p.data !== 'object' || Array.isArray(p.data)) p.data = {}
  p.data.kit = { ...KIT_DATA }
  if (!Array.isArray(p.libraries)) p.libraries = []
  if (!p.libraries.includes(KIT_LIB)) p.libraries.push(KIT_LIB)
}
