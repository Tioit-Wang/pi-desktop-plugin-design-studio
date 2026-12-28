import { listElements, type ElementInfo } from '../document';
import { framesOf, type Link, type Project } from '../model';
import { kit } from './kit';

/* ------------------------------------------------------------------ *
 * 澜图履约中台 · 内置设计库在业务页中的真实落位
 * Ant Design / Element Plus 设计适配 + Bootstrap 5 官方 CSS。
 * 所有控件都由 kit() 依据真实 catalog 与 renderInstance 生成，
 * 这里只负责替换到位、保留既有 ID / 状态 / 绑定与链接。
 * ------------------------------------------------------------------ */

type Library = 'antd' | 'element' | 'bootstrap';
type Edit = { start: number; end: number; value: string };

const button = (library: Library, id: string, text: string, variant: '' | '次要' = ''): string =>
  kit(`kit-${library}-button`, id, { text }, variant);

function addAttrs(open: string, attrs: Record<string, string>): string {
  let next = open;
  for (const [name, value] of Object.entries(attrs)) {
    const escaped = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const existing = new RegExp(`\\s${name}(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+))?`);
    next = existing.test(next)
      ? next.replace(existing, ` ${name}="${escaped}"`)
      : next.replace(/\s*\/?>$/, tail => ` ${name}="${escaped}"${tail.includes('/>') ? '/>' : '>'}`);
  }
  return next;
}

function setTagAttrs(html: string, tag: string, attrs: Record<string, string>): string {
  const match = new RegExp(`<${tag}\\b[^>]*>`).exec(html);
  if (!match) throw Error(`内置库渲染结果缺少 <${tag}>`);
  return html.slice(0, match.index) + addAttrs(match[0], attrs) + html.slice(match.index + match[0].length);
}

/** kit 输入框保留业务绑定与初始演示值，供原型 bridge 读写。 */
function input(library: Library, id: string, placeholder: string, bind: string, value?: string): string {
  const attrs: Record<string, string> = { 'data-ds-bind': bind };
  if (value !== undefined) attrs.value = value;
  return setTagAttrs(kit(`kit-${library}-input`, id, { text: placeholder }), 'input', attrs);
}

function findEl(els: ElementInfo[], match: (el: ElementInfo) => boolean, label: string): ElementInfo {
  const el = els.find(match);
  if (!el) throw Error(`管理中台内置库适配缺少节点：${label}`);
  return el;
}

/** 一次 listElements 后按源码位置倒序替换，避免逐控件反复解析整页。 */
function applyEdits(html: string, edits: Edit[]): string {
  let out = html;
  for (const edit of [...edits].sort((a, b) => b.start - a.start || b.end - a.end)) {
    out = out.slice(0, edit.start) + edit.value + out.slice(edit.end);
  }
  return out;
}

function elEdit(els: ElementInfo[], id: string, next: string): Edit {
  const el = findEl(els, item => item.id === id, `#${id}`);
  return { start: el.start, end: el.end, value: next };
}

function replaceIds(html: string, replacements: [id: string, next: string][]): string {
  const els = listElements(html);
  // 状态页是同一画布的变体（如「已发货」不再有审核 / 解除按钮），按实际存在的节点替换。
  const edits: Edit[] = [];
  for (const [id, next] of replacements) {
    const el = els.find(item => item.id === id);
    if (el) edits.push({ start: el.start, end: el.end, value: next });
  }
  return applyEdits(html, edits);
}

/**
 * 发货字段：保留原 label 的 data-ds-id / data-ds-component 与文案，
 * 去掉 fld 后代选择器对控件的覆盖，让内置库控件按自身规范显示并获得可见焦点。
 */
function fieldEdit(html: string, els: ElementInfo[], bind: string, control: string): Edit {
  const target = findEl(els, el => el.tag === 'input' && el.attrs['data-ds-bind'] === bind, `输入框 ${bind}`);
  const labelStart = html.lastIndexOf('<label', target.start);
  const close = html.indexOf('</label>', target.end);
  if (labelStart < 0 || close < 0) throw Error(`发货字段缺少 label 包裹：${bind}`);
  const end = close + '</label>'.length;
  const source = html.slice(labelStart, end);
  const open = /^<label\b([^>]*)>/.exec(source);
  if (!open) throw Error(`发货字段 label 无法解析：${bind}`);
  const span = /<span>([\s\S]*?)<\/span>/.exec(source);
  const attrs = open[1].replace(/\s+class="[^"]*"/, '').replace(/\s+style="[^"]*"/, '').trim();
  const text = (span?.[1] ?? '').replace(/<em>/g, '<em style="color:var(--danger);font-style:normal">');
  const value = `<label${attrs ? ` ${attrs}` : ''} style="display:flex;flex-direction:column;gap:5px;min-width:0">` +
    `<span style="font-size:12px;font-weight:600;color:var(--ink-2)">${text}</span>${control}</label>`;
  return { start: labelStart, end, value };
}

/* ------------------------------ 总览 ------------------------------ */

const LEARN_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.2 12 4.6l9 4.6-9 4.6Z"/><path d="M7 11.6v4.2c1.4 1.2 3.1 1.8 5 1.8s3.6-.6 5-1.8v-4.2"/><path d="M21 9.2v5.2"/></svg>';
const LEARN_BUTTON = `<button type="button" data-ds-id="ad-learn">${LEARN_ICON}教学画布<em>3 库</em></button>`;

function styleOverview(html: string, search: boolean): string {
  const els = listElements(html);
  const edits: Edit[] = [];
  if (search) {
    edits.push(elEdit(els, 'ad-all-orders', button('element', 'ad-all-orders', '查看全部订单')));
    edits.push(elEdit(els, 'ad-q-reset-2', button('antd', 'ad-q-reset-2', '清空搜索', '次要')));
  } else {
    // 默认主变体；深色 hero 上通过 --button-bg 保持深靛对比，切换「次要」时变体自带白底 1px 描边。
    edits.push(elEdit(els, 'ad-start', button('antd', 'ad-start', '处理待审核订单')));
    edits.push(elEdit(els, 'ad-go-exception', button('element', 'ad-go-exception', '进入异常工作台', '次要')));
    const hero = els.find(el => el.tag === 'section' && el.attrs.class === 'hero');
    if (hero) {
      const openEnd = html.indexOf('>', hero.start) + 1;
      if (openEnd <= hero.start) throw Error('总览 hero 结构异常');
      edits.push({ start: hero.start, end: openEnd, value: addAttrs(html.slice(hero.start, openEnd), { style: '--button-bg:#312e81' }) });
    }
  }
  if (!html.includes('data-ds-id="ad-learn"')) {
    const system = findEl(els, el => el.id === 'ad-nav-system', '侧栏 ad-nav-system');
    edits.push({ start: system.end, end: system.end, value: LEARN_BUTTON });
  }
  return applyEdits(html, edits);
}

/* ---------------------------- 订单列表 ---------------------------- */

function styleOrders(html: string): string {
  const els = listElements(html);
  const edits: Edit[] = [
    elEdit(els, 'ad-back-overview', button('bootstrap', 'ad-back-overview', '返回总览', '次要')),
  ];
  for (const row of els.filter(el => /^ad-o-\d+$/.test(el.id))) {
    edits.push({ start: row.start, end: row.end, value: button('element', row.id, row.text.trim() || '处理', '次要') });
  }
  return applyEdits(html, edits);
}

/* ---------------------------- 订单详情 ---------------------------- */

function styleDetail(html: string): string {
  return replaceIds(html, [
    ['ad-detail-back', button('element', 'ad-detail-back', '订单列表', '次要')],
    ['ad-approve', button('antd', 'ad-approve', '审核通过并发货')],
  ]);
}

/* -------------------------- 异常订单详情 -------------------------- */

function styleDetailEx(html: string): string {
  return replaceIds(html, [
    ['ad-resolve', button('antd', 'ad-resolve', '解除异常并发货')],
    ['ad-ex-orders', button('bootstrap', 'ad-ex-orders', '订单列表', '次要')],
  ]);
}

/* ---------------------------- 发货抽屉 ---------------------------- */

function styleShip(html: string): string {
  const els = listElements(html);
  return applyEdits(html, [
    fieldEdit(html, els, 'page.form.receiver', input('antd', 'ad-k-receiver', '请输入收货人姓名', 'page.form.receiver', '周岚')),
    fieldEdit(html, els, 'page.form.phone', input('element', 'ad-k-phone', '手机号', 'page.form.phone', '138 0013 2046')),
    fieldEdit(html, els, 'page.form.tracking', input('bootstrap', 'ad-k-tracking', '如 SF1420381952', 'page.form.tracking')),
    elEdit(els, 'ad-ship-cancel', button('antd', 'ad-ship-cancel', '取消', '次要')),
    elEdit(els, 'ad-ship-submit', button('element', 'ad-ship-submit', '确认发货')),
  ]);
}

/* ------------------------------ 完成 ------------------------------ */

function styleResult(html: string): string {
  return replaceIds(html, [
    ['ad-result-orders', button('antd', 'ad-result-orders', '返回订单列表')],
    ['ad-result-ex', button('bootstrap', 'ad-result-ex', '去异常工作台', '次要')],
  ]);
}

/* -------------------------- 异常件工作台 -------------------------- */

function styleException(html: string): string {
  return replaceIds(html, [
    ['ad-ex-orders', button('bootstrap', 'ad-ex-orders', '订单列表', '次要')],
  ]);
}

/* ---------------------------- 入口与说明 ---------------------------- */

const LEARN_LINK = {
  from: 'ad-f-overview', elementId: 'ad-learn', to: 'ad-kit-a',
  trigger: 'click', action: 'navigate', transition: 'fade', duration: 200,
} as const;

function ensureLearnLink(p: Project): void {
  if (p.links.some(l => l.from === LEARN_LINK.from && l.elementId === LEARN_LINK.elementId && l.to === LEARN_LINK.to)) return;
  let seq = 0;
  for (const link of p.links) {
    const found = /^ad-l-(\d+)$/.exec(link.id);
    if (found) seq = Math.max(seq, Number(found[1]));
  }
  let id = `ad-l-${String(seq + 1).padStart(2, '0')}`;
  for (let suffix = seq + 1; p.links.some(link => link.id === id); suffix++) id = `ad-l-${String(suffix).padStart(2, '0')}`;
  const link: Link = { id, ...LEARN_LINK };
  p.links.push(link);
}

const DESIGN_MARK = '内置库分工（按业务页落位，全部为真实 catalog 实例）：';
const DESIGN_LINES = [
  'Ant Design（设计适配）：总览主入口 ad-start「处理待审核订单」保持默认主变体，在深色 hero 上以 --button-bg 保持深靛对比，切换「次要」变体为白底 1px 描边；搜索状态「清空搜索」、订单详情「审核通过并发货」、异常详情「解除异常并发货」、完成回执「返回订单列表」同为 kit-antd-button。发货抽屉收货人使用 kit-antd-input，保留靛蓝主色、6px 圆角与紧凑控件高度。',
  'Element Plus（设计适配）：总览「进入异常工作台」、搜索状态「查看全部订单」、订单列表行内「审核 / 发货 / 查看 / 处理」、订单详情「订单列表」、发货抽屉「确认发货」使用 kit-element-button；发货抽屉联系电话使用 kit-element-input，4px 细边框与冷白卡片协调。',
  'Bootstrap 5（官方 CSS，自动注入）：订单列表「返回总览」、完成回执「去异常工作台」、异常详情与异常工作台「订单列表」使用 kit-bootstrap-button；发货抽屉运单号使用 kit-bootstrap-input，控件外层固定为带 data-ds-bs 的 div，保持官方按钮与表单样式。',
  '教学画布：总览侧栏「教学画布」ad-learn 直达 ad-kit-a，集中查看内置库控件与变体；原「组件与规范」ad-nav-system 与设计规范导览 ad-flow-spec 保持不变。',
];

/**
 * 在已深拷贝的 adminDemo() 上就地落位内置库控件。
 * 由 index.ts 在 registerKits(p) 之前调用；幂等，重复调用不追加链接或说明。
 */
export function useAdminKits(p: Project): void {
  if (p.design.includes(DESIGN_MARK)) return;
  for (const frame of framesOf(p)) {
    const states = frame.states ?? {};
    const map = (fn: (html: string) => string): void => {
      frame.html = fn(frame.html);
      for (const key of Object.keys(states)) states[key] = fn(states[key]);
    };
    switch (frame.id) {
      case 'ad-f-overview':
        frame.html = styleOverview(frame.html, false);
        if (Object.hasOwn(states, '搜索')) states['搜索'] = styleOverview(states['搜索'], true);
        break;
      case 'ad-f-orders': map(styleOrders); break;
      case 'ad-f-detail': map(styleDetail); break;
      case 'ad-f-detail-ex': map(styleDetailEx); break;
      case 'ad-f-ship': map(styleShip); break;
      case 'ad-f-result': map(styleResult); break;
      case 'ad-f-exception': map(styleException); break;
      default: break;
    }
  }
  ensureLearnLink(p);
  p.design = [p.design, DESIGN_MARK, ...DESIGN_LINES].filter(Boolean).join('\n');
}
