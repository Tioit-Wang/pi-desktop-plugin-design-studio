// 墨线 INKLINE · 企业落地页（可编辑示例工程）
// 仅由本文件与 landing-pages.ts 组成：离线 HTML + CSS + 原创内联 SVG，无外链、无脚本、无新依赖。
// 页面中的产品、指标、价格与联系方式均为虚构的演示数据。
import type { Asset, Board, ComponentDef, Flow, Item, Link, Project } from '../model';
import { resolveVariables, type Variable } from '../design-system/tokens';
import {
  COMPONENTS, DEMO_ASSETS, SPEC_HEIGHT,
  homeHtml, productHtml, bookHtml, successHtml, specHtml,
} from './landing-pages';

/* ------------------------------------------------------------------ 设计令牌（基础 → 语义 → 组件 三层） */
const VARS: Variable[] = [
  { key: 'paper', layer: '基础', value: '#F4F0E7' },
  { key: 'paper-2', layer: '基础', value: '#EAE4D7' },
  { key: 'card', layer: '基础', value: '#FBF9F4' },
  { key: 'ink', layer: '基础', value: '#14181C' },
  { key: 'ink-2', layer: '基础', value: '#2E353B' },
  { key: 'muted', layer: '基础', value: '#6E6B62' },
  { key: 'line', layer: '基础', value: 'rgba(20,24,28,.14)' },
  { key: 'flame', layer: '基础', value: '#E8451C' },
  { key: 'flame-deep', layer: '基础', value: '#B8320F' },
  { key: 'flame-soft', layer: '基础', value: '#F8DCD1' },
  { key: 'steel', layer: '基础', value: '#B9B2A3' },
  { key: 'bg', layer: '语义', value: '{paper}' },
  { key: 'surface', layer: '语义', value: '{card}' },
  { key: 'surface-2', layer: '语义', value: '{paper-2}' },
  { key: 'text', layer: '语义', value: '{ink}' },
  { key: 'text-2', layer: '语义', value: '{ink-2}' },
  { key: 'text-soft', layer: '语义', value: '{muted}' },
  { key: 'border', layer: '语义', value: '{line}' },
  { key: 'accent', layer: '语义', value: '{flame}' },
  { key: 'accent-press', layer: '语义', value: '{flame-deep}' },
  { key: 'accent-soft', layer: '语义', value: '{flame-soft}' },
  { key: 'focus', layer: '语义', value: '{flame}' },
  { key: 'radius-s', layer: '组件', value: '4px' },
  { key: 'radius-m', layer: '组件', value: '12px' },
  { key: 'radius-l', layer: '组件', value: '24px' },
  { key: 'nav-h', layer: '组件', value: '72px' },
  { key: 'btn-h', layer: '组件', value: '48px' },
  { key: 'ease', layer: '组件', value: 'cubic-bezier(.2,.8,.2,1)' },
  { key: 'font-display', layer: '组件', value: '"Bahnschrift","DIN Alternate","PingFang SC","Microsoft YaHei",sans-serif' },
  { key: 'font-body', layer: '组件', value: '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif' },
  { key: 'font-mono', layer: '组件', value: '"JetBrains Mono","Cascadia Mono","SFMono-Regular",Consolas,"Liberation Mono",monospace' },
];
// 令牌在预览时由运行时注入为 :root 变量；值必须可安全写入 CSS。
const TOKENS: Record<string, string> = resolveVariables(VARS);

/* ------------------------------------------------------------------ 原型交互（所有节点均为页面内真实 data-ds-id） */
type LinkOpts = Partial<Pick<Link, 'elementId' | 'value' | 'targetElement' | 'transition' | 'duration' | 'delay'>>;
const L = (id: string, from: string, trigger: string, action: string, to: string, o: LinkOpts = {}): Link =>
  ({ id, from, trigger, action, to, transition: 'none', duration: 0, ...o });
const fade = (duration = 260) => ({ transition: 'fade', duration });

const LINKS: Link[] = [
  /* ---- 首页 lp-home：主路径 lp-start → 预约表单 ---- */
  L('lp-l-start', 'lp-home', 'click', 'navigate', 'lp-book', { elementId: 'lp-start', ...fade(260) }),
  L('lp-l-hero-product', 'lp-home', 'click', 'navigate', 'lp-product', { elementId: 'lp-hero-product', ...fade(260) }),
  L('lp-l-nav-brand', 'lp-home', 'click', 'scroll', '', { elementId: 'lp-nav-brand', targetElement: 'lp-home-top-anchor' }),
  L('lp-l-nav-product', 'lp-home', 'click', 'navigate', 'lp-product', { elementId: 'lp-nav-product', transition: 'slide', duration: 300 }),
  L('lp-l-nav-scenes', 'lp-home', 'click', 'scroll', '', { elementId: 'lp-nav-scenes', targetElement: 'lp-home-scenes' }),
  L('lp-l-nav-tech', 'lp-home', 'click', 'scroll', '', { elementId: 'lp-nav-tech', targetElement: 'lp-home-tech' }),
  L('lp-l-nav-book', 'lp-home', 'click', 'navigate', 'lp-book', { elementId: 'lp-nav-book', ...fade(260) }),
  L('lp-l-home-book', 'lp-home', 'click', 'navigate', 'lp-book', { elementId: 'lp-home-book', ...fade(260) }),
  L('lp-l-home-product', 'lp-home', 'click', 'navigate', 'lp-product', { elementId: 'lp-home-product', ...fade(260) }),
  L('lp-l-foot-product', 'lp-home', 'click', 'navigate', 'lp-product', { elementId: 'lp-foot-product', ...fade(220) }),
  L('lp-l-foot-book', 'lp-home', 'click', 'navigate', 'lp-book', { elementId: 'lp-foot-book', ...fade(220) }),

  /* ---- 产品页 lp-product：机型切换 = 画布状态（long / 默认），CTA → 预约 ---- */
  L('lp-l-model-long', 'lp-product', 'click', 'state', '', { elementId: 'lp-model-long', value: 'long', ...fade(200) }),
  L('lp-l-model-std', 'lp-product', 'click', 'state', '', { elementId: 'lp-model-std', value: '', ...fade(200) }),
  L('lp-l-product-book', 'lp-product', 'click', 'navigate', 'lp-book', { elementId: 'lp-product-book', ...fade(260) }),
  L('lp-l-product-home', 'lp-product', 'click', 'navigate', 'lp-home', { elementId: 'lp-product-home', ...fade(260) }),
  L('lp-l-p-brand', 'lp-product', 'click', 'navigate', 'lp-home', { elementId: 'lp-nav-brand', ...fade(240) }),
  L('lp-l-p-nav-book', 'lp-product', 'click', 'navigate', 'lp-book', { elementId: 'lp-nav-book', ...fade(260) }),
  L('lp-l-p-nav-home', 'lp-product', 'click', 'navigate', 'lp-home', { elementId: 'lp-nav-home', ...fade(240) }),

  /* ---- 预约表单 lp-book：点击「提交预约」或按回车（key Enter）→ 条件校验（达标才跳转）→ 成功回执 ---- */
  L('lp-l-submit', 'lp-book', 'click', 'navigate', 'lp-success', { elementId: 'lp-book-submit', value: JSON.stringify({ value: '', when: '!invalid' }), ...fade(260) }),
  L('lp-l-reset', 'lp-book', 'click', 'set', '', { elementId: 'lp-book-submit', value: 'invalid = false' }),
  L('lp-l-err-name', 'lp-book', 'click', 'set', '', { elementId: 'lp-book-submit', value: JSON.stringify({ value: 'invalid = true', when: '!trimmed(lead.name)' }) }),
  L('lp-l-err-phone', 'lp-book', 'click', 'set', '', { elementId: 'lp-book-submit', value: JSON.stringify({ value: 'invalid = true', when: '!trimmed(lead.phone)' }) }),
  L('lp-l-enter', 'lp-book', 'key', 'navigate', 'lp-success', { elementId: 'lp-book-form', targetElement: 'Enter', value: JSON.stringify({ value: '', when: '!invalid' }), ...fade(260) }),
  L('lp-l-enter-reset', 'lp-book', 'key', 'set', '', { elementId: 'lp-book-form', targetElement: 'Enter', value: 'invalid = false' }),
  L('lp-l-enter-err-name', 'lp-book', 'key', 'set', '', { elementId: 'lp-book-form', targetElement: 'Enter', value: JSON.stringify({ value: 'invalid = true', when: '!trimmed(lead.name)' }) }),
  L('lp-l-enter-err-phone', 'lp-book', 'key', 'set', '', { elementId: 'lp-book-form', targetElement: 'Enter', value: JSON.stringify({ value: 'invalid = true', when: '!trimmed(lead.phone)' }) }),
  L('lp-l-fix-name', 'lp-book', 'input', 'set', '', { elementId: 'lp-field-name', value: 'invalid = false' }),
  L('lp-l-fix-phone', 'lp-book', 'input', 'set', '', { elementId: 'lp-field-phone', value: 'invalid = false' }),
  L('lp-l-slot-wed', 'lp-book', 'click', 'set', '', { elementId: 'lp-slot-wed', value: 'lead.slot = 周三 10:00' }),
  L('lp-l-slot-thu', 'lp-book', 'click', 'set', '', { elementId: 'lp-slot-thu', value: 'lead.slot = 周四 14:00' }),
  L('lp-l-slot-fri', 'lp-book', 'click', 'set', '', { elementId: 'lp-slot-fri', value: 'lead.slot = 周五 10:00' }),
  L('lp-l-book-back', 'lp-book', 'click', 'navigate', 'lp-home', { elementId: 'lp-book-back', ...fade(260) }),
  L('lp-l-book-brand', 'lp-book', 'click', 'navigate', 'lp-home', { elementId: 'lp-nav-brand', ...fade(240) }),
  L('lp-l-book-nav-product', 'lp-book', 'click', 'navigate', 'lp-product', { elementId: 'lp-nav-product', ...fade(260) }),

  /* ---- 预约成功 lp-success：回执读取 lead.*；返回修改预约用「返回」动作 ---- */
  L('lp-l-done-home', 'lp-success', 'click', 'navigate', 'lp-home', { elementId: 'lp-success-home', ...fade(260) }),
  L('lp-l-done-back', 'lp-success', 'click', 'back', '', { elementId: 'lp-success-back', ...fade(240) }),
  L('lp-l-done-brand', 'lp-success', 'click', 'navigate', 'lp-home', { elementId: 'lp-nav-brand', ...fade(240) }),
  L('lp-l-done-nav-product', 'lp-success', 'click', 'navigate', 'lp-product', { elementId: 'lp-nav-product', ...fade(260) }),
  L('lp-l-done-nav-book', 'lp-success', 'click', 'navigate', 'lp-book', { elementId: 'lp-nav-book', ...fade(260) }),
];

/* ------------------------------------------------------------------ 命名流程 */
const FLOWS: Flow[] = [
  {
    id: 'lp-flow-tour', name: '官网主路径 · 浏览到预约', start: 'lp-home', device: 'desktop',
    description: '从首屏「预约演示」进入表单，填写并提交后查看回执，可返回修改或回到首页。',
  },
  {
    id: 'lp-flow-phone', name: '手机端 · 响应式预约', start: 'lp-home', device: 'phone',
    description: '在 390 手机视口下浏览响应式首页，并走完预约到回执的全流程；手机画布与桌面首页共享同一份源码。',
  },
  {
    id: 'lp-flow-direct', name: '预约直达 · 校验与回执', start: 'lp-book', device: 'desktop',
    description: '直接打开预约表单：先空提交查看错误提示，再填写姓名与电话提交，查看带所填信息的回执。',
  },
];

/* ------------------------------------------------------------------ 画板 / 画布 / 批注对象 */
const home = homeHtml();

function demoBoards(): Board[] {
  const notes = (list: Item[]) => list;
  const siteFrames = [
    { id: 'lp-home', name: '01 首页 · 首屏', x: 0, y: 192, width: 1440, height: 900, html: home, sectionId: 'lp-sec-site' },
    { id: 'lp-product', name: '02 产品 · M1 / M1-L', x: 1680, y: 192, width: 1440, height: 900, html: productHtml('std'), states: { long: productHtml('long') }, sectionId: 'lp-sec-site' },
    { id: 'lp-book', name: '03 预约演示 · 表单', x: 1680, y: 1272, width: 1440, height: 900, html: bookHtml(), sectionId: 'lp-sec-site' },
  ];
  const site: Board = {
    id: 'lp-board-site', name: '官网 · 桌面端主路径', background: '#EFEAE0',
    frames: siteFrames,
    items: notes([
      { id: 'lp-sec-site', kind: 'section', x: -64, y: 0, width: 3248, height: 2240, text: '官网 · 桌面端主路径' },
      { id: 'lp-pal-site', kind: 'palette', x: 0, y: 1272, width: 1440, height: 32, text: '#F4F0E7 #FBF9F4 #E8451C #14181C #2E353B #6E6B62', targetId: 'lp-sec-site' },
      { id: 'lp-note-home', kind: 'note', x: 0, y: 1360, width: 1440, height: 224, text: '首页：左文案、右主视觉，首屏直达预约与了解产品。', targetId: 'lp-sec-site' },
      { id: 'lp-cm-product', kind: 'comment', x: 0, y: 1632, width: 1440, height: 224, text: '产品：M1 与 M1-L 一键切换，图纸、规格和价格同步更新。', targetId: 'lp-sec-site' },
      { id: 'lp-cm-book', kind: 'comment', x: 0, y: 1904, width: 1440, height: 224, text: '预约：先校验姓名与电话，漏填会提示，提交后进入回执页。', targetId: 'lp-sec-site' },
      { id: 'lp-arrow-1', kind: 'arrow', x: 1504, y: 614, width: 112, height: 56, text: '→', color: '#E8451C', targetId: 'lp-product' },
      { id: 'lp-arrow-2', kind: 'arrow', x: 1532, y: 1118, width: 56, height: 128, text: '↓', color: '#E8451C', targetId: 'lp-book' },
    ]),
  };

  const flow: Board = {
    id: 'lp-board-flow', name: '转化 · 回执与手机端', background: '#ECE6DA',
    frames: [
      { id: 'lp-success', name: '04 预约成功 · 回执', x: 0, y: 192, width: 1440, height: 900, html: successHtml(), sectionId: 'lp-sec-flow' },
      { id: 'lp-mobile', name: '05 手机端 · 响应式首页', x: 1850, y: 192, width: 390, height: 844, html: home, linkedTo: 'lp-home', sectionId: 'lp-sec-flow' },
    ],
    items: [
      { id: 'lp-sec-flow', kind: 'section', x: -64, y: 0, width: 2368, height: 1540, text: '转化 · 回执与手机端' },
      { id: 'lp-pal-flow', kind: 'palette', x: 0, y: 1156, width: 2240, height: 32, text: '#E8451C #F8DCD1 #14181C #EAE4D7 #F4F0E7', targetId: 'lp-sec-flow' },
      { id: 'lp-note-flow', kind: 'note', x: 0, y: 1244, width: 1096, height: 224, text: '回执展示已填信息；返回修改时，姓名、电话与时段都会保留。', targetId: 'lp-sec-flow' },
      { id: 'lp-cm-mobile', kind: 'comment', x: 1144, y: 1244, width: 1096, height: 224, text: '手机端与桌面首页共用一份响应式稿，切换手机设备预览即可检查。', targetId: 'lp-sec-flow' },
      { id: 'lp-arrow-3', kind: 'arrow', x: 1600, y: 614, width: 112, height: 56, text: '→', color: '#E8451C', targetId: 'lp-mobile' },
    ],
  };

  const spec: Board = {
    id: 'lp-board-spec', name: '规范 · 组件与设计契约', background: '#E8E2D5',
    frames: [
      { id: 'lp-spec', name: '06 组件与设计规范板', x: 0, y: 192, width: 1280, height: SPEC_HEIGHT, html: specHtml(), sectionId: 'lp-sec-spec' },
    ],
    items: [
      { id: 'lp-sec-spec', kind: 'section', x: -64, y: 0, width: 1408, height: 1920, text: '规范 · 组件与设计契约' },
      { id: 'lp-pal-spec', kind: 'palette', x: 0, y: 1256, width: 1280, height: 32, text: '#F4F0E7 #EAE4D7 #FBF9F4 #E8451C #B8320F #14181C #2E353B #6E6B62', targetId: 'lp-sec-spec' },
      { id: 'lp-note-spec', kind: 'note', x: 0, y: 1344, width: 1280, height: 224, text: '修改主组件后，首页、产品页与回执页的实例会同步更新。', targetId: 'lp-sec-spec' },
      { id: 'lp-cm-spec', kind: 'comment', x: 0, y: 1616, width: 1280, height: 224, text: '色彩、字体与 8px 节奏来自项目令牌，改令牌即可全站换肤。', targetId: 'lp-sec-spec' },
    ],
  };
  return [site, flow, spec];
}

/* ------------------------------------------------------------------ 项目设计规范（DESIGN.md） */
const DESIGN = `# 墨线 INKLINE · 官网设计契约

## 使命
用克制的版式与精密的主视觉，让工业机器人像一件可被信任的仪器：一屏只讲一件事，先给结论，再给证据；只服务一个转化——预约演示（lp-start）。

## 色彩（暖白 · 深墨 · 橙红）
- 暖白 --bg / --paper #F4F0E7 打底；纸白 --surface #FBF9F4 只用于卡片、表单与回执；沙白 --surface-2 #EAE4D7 用于图纸底与分段控件。
- 深墨 --text #14181C 承担标题与主按钮，正文用 --text-2 #2E353B，辅助文字用 --text-soft #6E6B62；描边统一 --border rgba(20,24,28,.14)。
- 橙红 --accent #E8451C 只做强调、主按钮与状态；悬停压深到 --accent-press #B8320F，浅底用 --accent-soft #F8DCD1。同一屏最多一个实心橙红按钮。
- 深色区块（技术底座、产品技术要点）用 --ink 底 + --paper 字，标签用 #FF9C7A。

## 字体与层级
- 展示 / 标题 / 数字：--font-display（Bahnschrift → PingFang SC / 微软雅黑），800 字重、字距 -0.03em，首屏 H1 为 clamp(46px,5.3vw,86px)。
- 正文 / 导语：--font-body，15–16px、行高 1.6–1.8，导语不超过 3 行；产品页有一句宋体衬线标语作为唯一的编辑感点缀。
- 编号 / 图注 / 单位：--font-mono，10–12px、字距 0.14–0.2em，仅用于编号、图注与图纸标注。

## 节奏、圆角与动效（4 / 8px 基准）
- 间距取 4 的倍数、以 8 为主：8 / 12 / 16 / 24 / 32 / 48 / 64；区块留白 clamp(48px, 7.6vh, 88px)，桌面内容边距 clamp(20px, 4.6vw, 72px)。
- 圆角：控件 8px、卡片 12px、面板 24px（--radius-l）、标签胶囊 999px；控件高 48px、导航高 72px。
- 动效 180–260ms、缓动 var(--ease)=cubic-bezier(.2,.8,.2,1)，只承载悬停、按下与状态切换；页面切换由原型过渡承担（fade / slide）；prefers-reduced-motion 下降为 0.01ms 并关闭位移。

## 组件使用（项目组件库「项目组件」）
- lp-cmp-button：默认变体用于每屏唯一主行动（首屏 lp-start、产品页 lp-product-book、回执页 lp-success-home）；幽灵变体用于次级行动；禁用态透明度 0.55 且不响应指针。
- lp-cmp-tag：描边变体用于技术标签，墨色变体用于年份或状态标记。
- lp-cmp-metric：数值与标签成对出现，橙红变体只给最关键的一项指标。
- 修改主组件后各页面实例自动同步；不要在实例内写死与令牌冲突的颜色。

## 交互与可访问性
- 所有可点击元素都是真实 button，带中文文本或 aria-label；当前页导航项用 aria-current="page" 的 span 呈现，不做假链接。
- 焦点环 2px 橙红、偏移 3px；橙红底与深色底上改用深墨或纸白，保证可见。
- 表单：姓名与电话必填（只含空白字符视为未填写），错误用文字条说明（不依赖颜色），输入即清除错误；点击「提交预约」或按回车提交，提交链路用 click / key 触发（不依赖沙箱允许表单提交），只写入当前会话的模拟数据。
- 画布状态：产品页的 M1 / M1-L 切换使用「切换页面状态」动作；手机端 lp-mobile 通过 linkedTo 关联 lp-home。

## 演示数据
- 产品、指标、价格、回执编号与联系方式均为虚构示例，页脚、表单、回执与规范板均已标注「演示数据 / 示例」。

## Do / Don't
- Do：大字标题 + 细线图纸 + 橙红单点；Do：每屏一个主行动；Do：先校验后跳转并保留已填内容。
- Don't：渐变卡片、玻璃拟态、大面积橙红铺底；Don't：用 emoji 代替图标；Don't：没有去向的装饰按钮与首屏长段说明。`;

/* ------------------------------------------------------------------ 导出：企业落地页示例工程 */
export function landingDemo(): Project {
  return {
    version: 1,
    id: 'demo-landing',
    name: '企业落地页',
    revision: 0,
    updatedAt: 1700000000003,
    boards: demoBoards(),
    links: LINKS,
    flows: FLOWS,
    tokens: { ...TOKENS },
    components: structuredClone(COMPONENTS) as ComponentDef[],
    assets: structuredClone(DEMO_ASSETS) as Asset[],
    libraries: ['项目组件'],
    design: DESIGN,
    platform: 'desktop',
    style: '暖白 · 墨线',
    data: {
      lead: { name: '', company: '', phone: '', interest: 'M1 标准版', slot: '周三 10:00', note: '', consent: false },
      invalid: false,
      dsVariables: { active: '暖白 · 墨线', themes: [{ name: '暖白 · 墨线', variables: structuredClone(VARS) }] },
    },
  };
}

export default landingDemo;
