import test from 'node:test';
import assert from 'node:assert/strict';
import { landingDemo } from '../src/demos/landing';
import { addLandingGuide } from '../src/demos/landing-guide';
import { useLandingKits } from '../src/demos/landing-builtins';
import { kit, registerKits } from '../src/demos/kit';
import { framesOf, type Project } from '../src/model';
import { validateProject } from '../src/core/validate';
import { listElements, normalizeHtml, validateHtml } from '../src/document';
import { snapshot } from '../src/prototype/export';
import { engine } from '../src/prototype/engine';
import { safeDocument } from '../src/runtime/html';
import { instanceAt } from '../src/components/instances';

/* ------------------------------------------------------------------ 辅助 */

/** 与示例工程装配流程一致：落地页 → 追加组件实战 → 注入 kit 定义与官方样式 → 校验 → 规范化画布。 */
function studioProject(): Project {
  const p = structuredClone(landingDemo());
  addLandingGuide(p);
  registerKits(p);
  const result = validateProject(structuredClone(p));
  for (const frame of framesOf(result)) if (!frame.linkedTo) frame.html = normalizeHtml(frame.html);
  return result;
}

const KIT_IDS = [
  'kit-shadcn-button', 'kit-shadcn-input', 'kit-shadcn-check', 'kit-shadcn-select', 'kit-shadcn-card',
  'kit-bootstrap-button', 'kit-bootstrap-input', 'kit-bootstrap-check', 'kit-bootstrap-select', 'kit-bootstrap-range',
];

function frameOf(p: Project, id: string) {
  const frame = framesOf(p).find(f => f.id === id);
  assert.ok(frame, `缺少画布 ${id}`);
  return frame!;
}

const guideBoard = (p: Project) => {
  const board = p.boards.find(b => b.name === '组件实战 · 官网');
  assert.ok(board, '缺少独立画板「组件实战 · 官网」');
  return board!;
};

const linkOf = (p: Project, id: string) => {
  const link = p.links.find(l => l.id === id);
  assert.ok(link, `缺少交互 ${id}`);
  return link!;
};

const count = (html: string, needle: string) => html.split(needle).length - 1;

/** 取出某个 data-ds-id 所在元素的起始标签。 */
function startTag(html: string, id: string): string {
  const at = html.search(new RegExp(`<[a-z][^>]*\\sdata-ds-id="${id}"[^>]*>`));
  assert.ok(at >= 0, `缺少元素 ${id}`);
  return html.slice(at, html.indexOf('>', at) + 1);
}

/** 取出双态选项按钮内部两个 span 的起始标签。 */
function optionSpans(html: string, id: string): string[] {
  const at = html.indexOf(`data-ds-id="${id}"`);
  assert.ok(at >= 0, `缺少选项 ${id}`);
  const end = html.indexOf('</button>', at);
  assert.ok(end > at, `选项 ${id} 未闭合`);
  return [...html.slice(at, end).matchAll(/<span([^>]*)>/g)].map(m => m[1]);
}

const isHidden = (spanAttrs: string) => /(?:^|\s)hidden(?:\s|=|$)/.test(spanAttrs);

/** 复刻页面 bound()：在真实 kit 输出里把 data-ds-bind 挂到原生控件上。 */
function expectedBound(html: string, path: string, label?: string): string {
  return html.replace(/<(input|select|textarea)(?=[\s>])([^>]*)>/, (_all, tag: string, attrs: string) => {
    const next = label ? attrs.replace(/\saria-label="[^"]*"/, ` aria-label="${label}"`) : attrs;
    return `<${tag}${next} data-ds-bind="${path}">`;
  });
}

const click = (ids: string[]) => ({ trigger: 'click', ids });

/* ------------------------------------------------------------------ 画板、流程与固定 ID */

test('追加独立画板「组件实战 · 官网」：两张 1440×900 可编辑画布、流程 lp-flow-kits 与幂等', () => {
  const base = landingDemo();
  const before = { boards: base.boards.length, frames: framesOf(base).length, flows: base.flows.length, links: base.links.length };
  addLandingGuide(base);
  assert.equal(base.boards.length, before.boards + 1, '新增且仅新增一个画板');
  assert.equal(framesOf(base).length, before.frames + 2);
  assert.equal(base.flows.length, before.flows + 1);
  const board = guideBoard(base);
  assert.deepEqual(board.frames.map(f => f.id), ['lp-kit-a', 'lp-kit-b']);
  assert.deepEqual([board.frames[0].x, board.frames[0].y, board.frames[1].x, board.frames[1].y], [0, 192, 1816, 192]);
  for (const f of board.frames) {
    assert.equal(f.width, 1440);
    assert.equal(f.height, 900);
    assert.equal(f.locked, undefined);
    assert.equal(f.hidden, undefined);
    assert.equal(f.linkedTo, undefined, '两张画布各自独立可编辑');
    assert.ok(f.name.length >= 6);
    assert.deepEqual(validateHtml(f.html), [], `${f.id} 结构或内联样式有误`);
  }
  // 不可变追加：不污染 landingDemo() 复用的模块级连线 / 流程数组
  assert.ok(!landingDemo().links.some(l => l.id === 'lp-kit-next' || l.id === 'lp-learn' || l.id === 'lp-l-kit-sample-name'));
  assert.ok(!landingDemo().flows.some(f => f.id === 'lp-flow-kits'));
  // 追加操作幂等：主控重复装配不会产生重复画板、画布、流程或交互
  addLandingGuide(base);
  assert.equal(base.boards.filter(b => b.id === board.id).length, 1);
  assert.equal(framesOf(base).length, before.frames + 2);
  assert.equal(base.flows.filter(f => f.id === 'lp-flow-kits').length, 1);
  for (const id of ['lp-kit-next', 'lp-kit-prev', 'lp-kit-try', 'lp-learn']) {
    assert.equal(base.links.filter(l => l.id === id).length, 1, `交互 ${id} 不应重复`);
  }
  // 命名流程从 A 开始，说明面向用户、不暴露内部 ID 或数据路径
  const flow = base.flows.find(f => f.id === 'lp-flow-kits');
  assert.ok(flow, '缺少命名流程 lp-flow-kits');
  assert.equal(flow!.start, 'lp-kit-a');
  assert.equal(flow!.device, 'desktop');
  assert.ok(flow!.name.includes('组件实战'));
  assert.ok(flow!.description && flow!.description.length >= 30);
  assert.doesNotMatch(flow!.description!, /lp-|lead\.|data-ds|when|invalid/);
  // 追加后的工程确定且可校验（未注入 kit 前即可通过 validateProject）
  const build = () => { const p = landingDemo(); addLandingGuide(p); return JSON.stringify(p); };
  assert.equal(build(), build(), 'addLandingGuide 输出必须确定');
  const valid = validateProject(structuredClone(base));
  assert.ok(valid.boards.some(b => b.id === board.id));
});

test('子对象 ID 前缀唯一、画板分区与标注完整、颜色不越界', () => {
  const p = studioProject();
  const board = guideBoard(p);
  const child = [
    ...p.boards.map(b => b.id), ...framesOf(p).map(f => f.id),
    ...p.boards.flatMap(b => b.items.map(i => i.id)),
    ...p.links.map(l => l.id), ...p.flows.map(f => f.id),
    ...p.components.map(c => c.id), ...p.assets.map(a => a.id),
  ];
  for (const id of child) {
    if (id.startsWith('kit-')) { assert.ok(KIT_IDS.includes(id), `未预期的内置组件 ${id}`); continue; }
    assert.match(id, /^lp-[a-z0-9-]+$/, `子对象 ID 应以 lp- 开头：${id}`);
  }
  assert.equal(new Set(child).size, child.length, '工程子对象 ID 必须唯一');
  // 分区完整包住两张画布，且每个画布都指向所属分区
  const sections = board.items.filter(i => i.kind === 'section');
  for (const f of board.frames) {
    assert.ok(f.sectionId && sections.some(s => s.id === f.sectionId), `${f.id} 的分区不存在`);
    const sec = sections.find(s => s.id === f.sectionId)!;
    assert.ok(sec.x <= f.x && sec.y <= f.y && sec.x + sec.width >= f.x + f.width && sec.y + sec.height >= f.y + f.height, `${f.id} 应位于其分区内`);
  }
  // 箭头指向真实画布；色板至少 4 个合法颜色
  const arrows = board.items.filter(i => i.kind === 'arrow');
  assert.ok(arrows.length >= 1);
  for (const a of arrows) assert.ok(a.targetId && board.frames.some(f => f.id === a.targetId), `${a.id} 箭头目标不存在`);
  for (const c of board.items.filter(i => i.kind === 'palette')) {
    const colors = c.text.split(/\s+/).filter(x => /^#[\da-f]{3,8}$/i.test(x));
    assert.ok(colors.length >= 4, `${c.id} 色板至少 4 色`);
  }
  const kinds = new Set(board.items.map(i => i.kind));
  for (const k of ['section', 'note', 'comment', 'palette', 'arrow']) assert.ok(kinds.has(k as never), `缺少画板对象类型 ${k}`);
  // 标注文字只做说明，不含未解析占位
  for (const item of board.items) assert.doesNotMatch(item.text, /\{\{|\}\}/);
});

test('固定交互：lp-kit-next（真实 kit-shadcn-button）、lp-kit-prev、lp-kit-try、lp-learn', () => {
  const p = studioProject();
  const a = frameOf(p, 'lp-kit-a').html;
  const b = frameOf(p, 'lp-kit-b').html;
  const next = linkOf(p, 'lp-kit-next');
  assert.deepEqual([next.from, next.elementId, next.trigger, next.action, next.to, next.transition], ['lp-kit-a', 'lp-kit-next', 'click', 'navigate', 'lp-kit-b', 'fade']);
  const prev = linkOf(p, 'lp-kit-prev');
  assert.deepEqual([prev.from, prev.elementId, prev.trigger, prev.action, prev.to], ['lp-kit-b', 'lp-kit-prev', 'click', 'navigate', 'lp-kit-a']);
  const tryBooking = linkOf(p, 'lp-kit-try');
  assert.deepEqual([tryBooking.from, tryBooking.elementId, tryBooking.trigger, tryBooking.action, tryBooking.to], ['lp-kit-b', 'lp-kit-try', 'click', 'navigate', 'lp-book']);
  const learn = linkOf(p, 'lp-learn');
  assert.deepEqual([learn.from, learn.elementId, learn.trigger, learn.action, learn.to], ['lp-home', 'lp-learn', 'click', 'navigate', 'lp-kit-a']);
  // 触发元素都真实存在
  const aIds = listElements(a).map(e => e.id);
  const bIds = listElements(b).map(e => e.id);
  assert.ok(aIds.includes('lp-kit-next'));
  assert.ok(bIds.includes('lp-kit-prev') && bIds.includes('lp-kit-try'));
  // lp-kit-next 是真实 kit-shadcn-button 实例（不是仿制样式或静态图片）
  const placed = instanceAt(a, 'lp-kit-next');
  assert.equal(placed?.componentId, 'kit-shadcn-button');
  assert.equal(placed?.options.variant, '');
  assert.equal(placed?.options.state, '默认');
  assert.equal(placed?.options.values.text, '进入 02 业务实战 →');
  assert.equal(listElements(a).find(e => e.id === 'lp-kit-next')?.tag, 'button');
  assert.match(startTag(a, 'lp-kit-next'), /data-ds-component="kit-shadcn-button"/);
  const prevPlaced = instanceAt(b, 'lp-kit-prev');
  assert.equal(prevPlaced?.componentId, 'kit-shadcn-button');
  assert.equal(prevPlaced?.options.variant, '次要');
  const tryPlaced = instanceAt(b, 'lp-kit-try');
  assert.equal(tryPlaced?.componentId, 'kit-bootstrap-button');
  assert.ok(startTag(b, 'lp-kit-try').includes('data-ds-bs='), 'lp-kit-try 应走 Bootstrap 官方运行容器');
  // 真实调用 kit()：A 的下一站按钮与直接渲染输出逐字一致
  assert.ok(frameOf(p, 'lp-kit-a').html.includes(kit('kit-shadcn-button', 'lp-kit-next', { text: '进入 02 业务实战 →' })));
});

/* ------------------------------------------------------------------ A 页：认识组件 */

test('A 页同屏演示 shadcn/ui 设计适配与 Bootstrap 官方 CSS 的真实实例', () => {
  const p = studioProject();
  const raw = frameOf(p, 'lp-kit-a').html;
  const html = normalizeHtml(raw);
  const els = listElements(html);
  const instances = els.filter(e => e.attrs['data-ds-component']);
  const of = (id: string) => instances.filter(e => e.attrs['data-ds-component'] === id);
  // 真实实例数量：shadcn/ui 7 个控件 + 下一站按钮；Bootstrap 官方 CSS 7 个控件
  assert.equal(of('kit-shadcn-button').length, 4);
  assert.equal(of('kit-shadcn-input').length, 1);
  assert.equal(of('kit-shadcn-check').length, 1);
  assert.equal(of('kit-shadcn-select').length, 1);
  assert.equal(of('kit-shadcn-card').length, 1);
  assert.equal(of('kit-bootstrap-button').length, 3);
  assert.equal(of('kit-bootstrap-input').length, 1);
  assert.equal(of('kit-bootstrap-check').length, 1);
  assert.equal(of('kit-bootstrap-select').length, 1);
  assert.equal(of('kit-bootstrap-range').length, 1);
  // Bootstrap 官方类名原样呈现：默认 / 次要（outline）/ 禁用为原生 disabled + aria-disabled
  for (const needle of ['class="btn btn-primary"', 'class="btn btn-outline-primary"', 'class="form-control"', 'class="form-select"', 'class="form-check form-switch"', 'class="form-range"', 'class="form-check-input"']) {
    assert.ok(raw.includes(needle), `Bootstrap 真实标记缺失：${needle}`);
  }
  assert.match(raw, /<style[^>]*data-ds-bootstrap="5\.3\.\d+"[^>]*>/, '应注入 Bootstrap 5 官方离线样式表');
  assert.equal(count(raw, 'data-ds-bootstrap='), 1, '官方样式表只注入一次');
  // shadcn/ui 设计适配：样式为可编辑 HTML/CSS，不含官方运行时标记
  const shadcnPanels = raw.slice(raw.indexOf('data-ds-id="lp-kit-a-panel-shadcn"'), raw.indexOf('data-ds-id="lp-kit-a-panel-bootstrap"'));
  assert.ok(shadcnPanels.includes('kit-shadcn-button') && shadcnPanels.includes('kit-shadcn-input') && shadcnPanels.includes('kit-shadcn-check') && shadcnPanels.includes('kit-shadcn-select') && shadcnPanels.includes('kit-shadcn-card'));
  assert.ok(!shadcnPanels.includes('data-ds-bs='), 'shadcn/ui 面板不应混入 Bootstrap 运行容器');
  assert.ok(shadcnPanels.includes('min-height:36px;border-radius:6px'), 'shadcn/ui 实例应保留可编辑的内联样式');
  // 默认 / 次要 / 禁用三种覆盖都真实落在元素上
  const secondary = instanceAt(html, 'lp-kit-a-btn-secondary');
  assert.equal(secondary?.componentId, 'kit-shadcn-button');
  assert.equal(secondary?.options.variant, '次要');
  assert.equal(secondary?.options.values.text, '了解方案');
  assert.equal(instanceAt(html, 'lp-kit-a-bbtn-secondary')?.options.variant, '次要');
  const disabled = instanceAt(html, 'lp-kit-a-btn-disabled');
  assert.equal(disabled?.options.state, '禁用');
  assert.match(startTag(raw, 'lp-kit-a-btn-disabled'), /disabled/, 'shadcn/ui 禁用态应有原生 disabled');
  assert.match(startTag(raw, 'lp-kit-a-btn-disabled'), /aria-disabled="true"/);
  assert.match(startTag(raw, 'lp-kit-a-bbtn-disabled'), /aria-disabled="true"/);
  assert.ok(count(raw, 'disabled=""') >= 2, '两个禁用按钮都落到真实控件');
  const defaultBtn = instanceAt(html, 'lp-kit-a-btn-default');
  assert.equal(defaultBtn?.options.variant, '');
  assert.equal(defaultBtn?.options.state, '默认');
  assert.equal(defaultBtn?.options.values.text, '预约演示');
  // 输入、选择、复选（开关）、卡片、滑块等都在同屏
  assert.equal(instanceAt(html, 'lp-kit-a-input')?.componentId, 'kit-shadcn-input');
  assert.equal(instanceAt(html, 'lp-kit-a-select')?.options.values.slot, '按名称排序');
  assert.equal(instanceAt(html, 'lp-kit-a-check')?.options.values.text, '接收演示通知');
  assert.equal(instanceAt(html, 'lp-kit-a-card')?.options.values.text, '最近更新');
  const range = instanceAt(html, 'lp-kit-a-brange');
  assert.equal(range?.componentId, 'kit-bootstrap-range');
  assert.equal(range?.options.values.number, '45');
  assert.ok(els.some(e => e.attrs['data-ds-id'] === 'lp-kit-a-brange-n1' && e.attrs.value === '45'));
  // 教学说明：资源 → 组件定位、修改参数、应用覆盖到选中实例、编辑主组件并保存
  for (const phrase of ['资源 → 组件', '修改参数', 'Playground', '应用覆盖', '选中实例', '编辑主组件', '保存', '设计适配', '官方 CSS', '无 JS 插件', '@scope', 'btn-outline-primary']) {
    assert.ok(html.includes(phrase), `A 页缺少教学要点：${phrase}`);
  }
});

/* ------------------------------------------------------------------ B 页：业务实战 + 真实绑定 */

test('B 页把输入控件换为真实 kit 实例，同时保留 lead.* 双向绑定', () => {
  const p = studioProject();
  const raw = frameOf(p, 'lp-kit-b').html;
  const b = normalizeHtml(raw);
  const els = listElements(b);
  // 8 个真实 kit 实例：4 个 shadcn/ui 输入框 + Bootstrap 滑块 + Bootstrap 开关 + 两个跳转按钮
  const instances = els.filter(e => e.attrs['data-ds-component']);
  assert.equal(count(raw, 'data-ds-component="kit-shadcn-input"'), 4);
  assert.equal(count(raw, 'data-ds-component="kit-bootstrap-range"'), 1);
  assert.equal(count(raw, 'data-ds-component="kit-bootstrap-check"'), 1);
  assert.equal(count(raw, 'data-ds-component="kit-shadcn-button"'), 1);
  assert.equal(count(raw, 'data-ds-component="kit-bootstrap-button"'), 1);
  assert.equal(instances.length, 8);
  for (const id of ['lp-kit-name', 'lp-kit-phone', 'lp-kit-company', 'lp-kit-note']) {
    assert.equal(instanceAt(b, id)?.componentId, 'kit-shadcn-input', `${id} 应是真实 shadcn/ui 输入框实例`);
  }
  assert.equal(instanceAt(b, 'lp-kit-minutes')?.componentId, 'kit-bootstrap-range');
  assert.equal(instanceAt(b, 'lp-kit-consent')?.componentId, 'kit-bootstrap-check');
  // 渲染结果确实来自 kit()（官方 shadcn/ui 与 Bootstrap 结构），再在原生控件上挂绑定
  const nameKit = kit('kit-shadcn-input', 'lp-kit-name', { text: '如：陈工' });
  assert.ok(raw.includes(expectedBound(nameKit, 'lead.name', '联系人')), '联系人应复用真实 kit-shadcn-input 的输出');
  const rangeKit = kit('kit-bootstrap-range', 'lp-kit-minutes', { number: '45' });
  assert.ok(raw.includes(expectedBound(rangeKit, 'lead.minutes', '期望演示时长')), '时长滑块应复用真实 kit-bootstrap-range 的输出');
  const checkKit = kit('kit-bootstrap-check', 'lp-kit-consent', { text: '同意顾问回访，仅用于本次演示安排（演示数据）' });
  assert.ok(raw.includes(expectedBound(checkKit, 'lead.consent')), '回访开关应复用真实 kit-bootstrap-check 的输出');
  assert.equal(count(raw, 'data-ds-bootstrap='), 1, 'B 页官方样式表也只注入一次');
  // 双向绑定的原生控件：输入框 / 滑块 / 复选
  const control = (path: string) => {
    const el = els.find(e => e.attrs['data-ds-bind'] === path && ['input', 'select', 'textarea'].includes(e.tag));
    assert.ok(el, `缺少原生控件绑定 ${path}`);
    return el!;
  };
  const name = control('lead.name');
  assert.equal(name.tag, 'input');
  assert.equal(name.id, 'lp-kit-name');
  assert.equal(name.attrs.type, 'text');
  assert.equal(name.attrs['aria-label'], '联系人');
  assert.equal(instanceAt(b, name.id)?.componentId, 'kit-shadcn-input');
  const phone = control('lead.phone');
  assert.equal(phone.id, 'lp-kit-phone');
  assert.equal(phone.attrs.type, 'text', '框架内输入框使用原生文本类型，手机号由 aria-label 与占位说明');
  assert.equal(control('lead.company').id, 'lp-kit-company');
  assert.equal(control('lead.note').id, 'lp-kit-note');
  const minutes = control('lead.minutes');
  assert.equal(minutes.id, 'lp-kit-minutes-n1');
  assert.equal(minutes.attrs.type, 'range');
  assert.equal(minutes.attrs.value, '45');
  assert.equal(minutes.attrs['aria-label'], '期望演示时长');
  assert.equal(instanceAt(b, minutes.id)?.componentId, 'kit-bootstrap-range');
  assert.equal(instanceAt(b, minutes.id)?.options.values.number, '45');
  const consent = control('lead.consent');
  assert.equal(consent.id, 'lp-kit-consent-n2');
  assert.equal(consent.attrs.type, 'checkbox');
  assert.equal(instanceAt(b, consent.id)?.componentId, 'kit-bootstrap-check');
  // 绑定控件上方/周围的回显元素（预览摘要、时长读数）读取同一份 lead.*
  for (const path of ['lead.name', 'lead.phone', 'lead.company', 'lead.note', 'lead.interest', 'lead.slot', 'lead.minutes']) {
    assert.ok(els.some(e => e.attrs['data-ds-bind'] === path && !['input', 'select', 'textarea'].includes(e.tag)), `缺少回显绑定 ${path}`);
  }
  // 回访许可由条件显隐文案回显（已同意 / 未同意），不重复绑定同一文本
  assert.ok(els.some(e => e.attrs['data-ds-if'] === 'lead.consent') && els.some(e => e.attrs['data-ds-if'] === '!lead.consent'));
  assert.ok(els.some(e => e.tag === 'output' && e.attrs['data-ds-bind'] === 'lead.minutes'));
  // 业务目的：配置咨询 + 实时预览 + 真实预约
  for (const phrase of ['配置客户咨询', '实时预览', '填入示例', '意向机型', '演示时段', '去预约', '返回 01 认识组件', '演示数据']) {
    assert.ok(b.includes(phrase), `B 页缺少业务文案：${phrase}`);
  }
  // 初始演示数据补上 minutes，且不改动 landing 已有的 lead 字段
  const lead = p.data.lead as Record<string, unknown>;
  assert.equal(lead.minutes, 45);
  assert.equal(lead.people, undefined);
  assert.equal(lead.name, '');
  assert.equal(lead.interest, 'M1 标准版');
  assert.equal(lead.slot, '周三 10:00');
  assert.equal(lead.consent, false);
});

test('B 页隐藏状态与初始 lead.* 对齐，选项与预览分支各有且只有一个可见', () => {
  const p = studioProject();
  const b = frameOf(p, 'lp-kit-b').html;
  // 双态选项：默认选中 M1 标准版 / 周三 10:00
  for (const [id, path, value, selected] of [
    ['lp-kit-interest-std', 'lead.interest', 'M1 标准版', true],
    ['lp-kit-interest-long', 'lead.interest', 'M1-L 长臂版', false],
    ['lp-kit-interest-tbd', 'lead.interest', '尚未确定', false],
    ['lp-kit-slot-wed', 'lead.slot', '周三 10:00', true],
    ['lp-kit-slot-thu', 'lead.slot', '周四 14:00', false],
    ['lp-kit-slot-fri', 'lead.slot', '周五 10:00', false],
  ] as const) {
    const spans = optionSpans(b, id);
    assert.equal(spans.length, 2, `${id} 应有选中 / 未选两个状态层`);
    assert.equal(isHidden(spans[0]), !selected, `${id} 选中态静态显隐错误`);
    assert.ok(spans[0].includes(`data-ds-if="${path} == ${value}"`));
    assert.equal(isHidden(spans[1]), selected, `${id} 未选态静态显隐错误`);
    assert.ok(spans[1].includes(`data-ds-if="${path} != ${value}"`));
    assert.equal((isHidden(spans[0]) ? 0 : 1) + (isHidden(spans[1]) ? 0 : 1), 1, `${id} 任意时刻只显示一层`);
  }
  // 预览摘要：未填写时显示「待填写」，已填回显层默认隐藏
  for (const path of ['lead.name', 'lead.company', 'lead.phone', 'lead.note']) {
    const bound = b.match(new RegExp(`<span[^>]*hidden[^>]*data-ds-bind="${path}"[^>]*>`)) || b.match(new RegExp(`<span[^>]*data-ds-if="${path}"[^>]*>`));
    assert.ok(bound, `${path} 应有默认隐藏的回显层`);
    assert.ok(!bound![0].includes(' data-ds-if="!' + path + '"'));
  }
  for (const fallback of ['data-ds-if="!lead.name"', 'data-ds-if="!lead.company"', 'data-ds-if="!lead.phone"', 'data-ds-if="!lead.note"']) {
    const at = b.indexOf(fallback);
    assert.ok(at > 0, `缺少回退分支 ${fallback}`);
    const tagStart = b.lastIndexOf('<span', at);
    assert.ok(!isHidden(b.slice(tagStart, at)), `${fallback} 回退态在初始状态应可见`);
  }
  assert.equal(count(b, '>待填写<'), 3, '联系人 / 公司 / 电话三处待填写');
  // 演示建议：默认只显示 M1 标准版一段，其余两段隐藏
  const adviceHtml = b.slice(b.indexOf('class="gd-advice"'), b.indexOf('class="gd-handoff"'));
  const advices = [...adviceHtml.matchAll(/<span([^>]*)data-ds-if="lead\.interest == ([^"]+)">/g)].map(m => ({ attrs: m[1], value: m[2] }));
  assert.equal(advices.length, 3);
  assert.equal(isHidden(advices.find(a => a.value === 'M1 标准版')!.attrs), false);
  assert.equal(isHidden(advices.find(a => a.value === 'M1-L 长臂版')!.attrs), true);
  assert.equal(isHidden(advices.find(a => a.value === '尚未确定')!.attrs), true);
  // 回访：初始未同意可见，已同意隐藏
  const agreed = b.match(/<span([^>]*)data-ds-if="lead\.consent">/)!;
  assert.ok(isHidden(agreed[1]));
  const disagreed = b.match(/<span([^>]*)data-ds-if="!lead\.consent">/)!;
  assert.ok(!isHidden(disagreed[1]));
  // 预览摘要与读数在设计态（不执行绑定脚本）也有可读默认值
  const doc = safeDocument(frameOf(p, 'lp-kit-b').html, p.tokens);
  const text = doc.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  for (const needle of ['M1 标准版', '周三 10:00', '45', '待填写', '未同意，仅安排本次演示', '建议演示重点']) assert.ok(text.includes(needle), `设计态文本缺少 ${needle}`);
  assert.doesNotMatch(text, /\{\{|\}\}|undefined|NaN|\[object/);
});

/* ------------------------------------------------------------------ 引擎走查：真实交互链路 */

test('引擎走查：业务首页 lp-learn → A → B → 选项与 kit 控件输入 → 真实预约提交', () => {
  const p = studioProject();
  const api = engine(snapshot(p));
  // 从业务首页的组件实战入口进入 A
  const fromHome = api.start();
  assert.equal(fromHome.current(), 'lp-home');
  assert.equal(fromHome.dispatch(click(['lp-learn'])).visual?.to, 'lp-kit-a');
  assert.equal(fromHome.current(), 'lp-kit-a');
  // 流程 lp-flow-kits 从 A 开始，lp-kit-next 进入 B
  const run = api.start('lp-flow-kits');
  assert.equal(run.current(), 'lp-kit-a');
  let step = run.dispatch(click(['lp-kit-next']));
  assert.equal(step.visual?.to, 'lp-kit-b');
  assert.equal(run.current(), 'lp-kit-b');
  // 通过真实 data-ds-bind 控件输入（bridge 在 input 事件里带 binding 与当前值）
  const b = normalizeHtml(frameOf(p, 'lp-kit-b').html);
  const els = listElements(b);
  const control = (path: string) => {
    const el = els.find(e => e.attrs['data-ds-bind'] === path && e.tag === 'input');
    assert.ok(el, `缺少输入控件 ${path}`);
    return el!;
  };
  const typeInto = (path: string, value: string | boolean) => {
    const el = control(path);
    return run.dispatch({ trigger: 'input', ids: [el.id], binding: path, value });
  };
  assert.equal(typeInto('lead.name', '陈工').changed, true);
  typeInto('lead.phone', '13800001234');
  typeInto('lead.company', '苏州明启精密');
  typeInto('lead.note', '3C 装配上下料，节拍要求 3 s');
  typeInto('lead.minutes', '60');
  typeInto('lead.consent', true);
  let lead = run.context('lp-kit-b').lead as Record<string, unknown>;
  assert.equal(lead.name, '陈工');
  assert.equal(lead.phone, '13800001234');
  assert.equal(lead.company, '苏州明启精密');
  assert.equal(lead.note, '3C 装配上下料，节拍要求 3 s');
  assert.equal(lead.minutes, '60');
  assert.equal(lead.consent, true);
  // 选项按钮改写 lead.interest / lead.slot（同一份数据驱动预览显隐与真实预约表单）
  step = run.dispatch(click(['lp-kit-interest-tbd']));
  assert.equal(step.visual, undefined, '选项只更新数据，不离开画布');
  assert.equal(step.changed, true);
  assert.equal((run.context().lead as Record<string, unknown>).interest, '尚未确定');
  run.dispatch(click(['lp-kit-interest-long']));
  run.dispatch(click(['lp-kit-interest-std']));
  assert.equal((run.context().lead as Record<string, unknown>).interest, 'M1 标准版');
  run.dispatch(click(['lp-kit-slot-fri']));
  assert.equal((run.context().lead as Record<string, unknown>).slot, '周五 10:00');
  run.dispatch(click(['lp-kit-slot-thu']));
  assert.equal((run.context().lead as Record<string, unknown>).slot, '周四 14:00');
  // 回访开关也可由真实控件再次关闭
  typeInto('lead.consent', false);
  assert.equal((run.context().lead as Record<string, unknown>).consent, false);
  typeInto('lead.consent', true);
  // 条件表达式（hidden 状态）随绑定数据变化
  const ctx = { lead: run.context().lead };
  assert.equal(api.condition(ctx, 'lead.interest == M1 标准版'), true);
  assert.equal(api.condition(ctx, 'lead.interest == M1-L 长臂版'), false);
  assert.equal(api.condition(ctx, 'lead.interest != M1 标准版'), false);
  assert.equal(api.condition(ctx, 'lead.slot == 周四 14:00'), true);
  assert.equal(api.condition(ctx, 'lead.name'), true);
  assert.equal(api.condition(ctx, '!lead.name'), false);
  assert.equal(api.condition(ctx, 'lead.consent'), true);
  // lp-kit-try：带着已填资料进入真实预约表单
  step = run.dispatch(click(['lp-kit-try']));
  assert.equal(step.visual?.to, 'lp-book');
  assert.equal(run.current(), 'lp-book');
  lead = run.context('lp-book').lead as Record<string, unknown>;
  assert.equal(lead.name, '陈工');
  assert.equal(lead.phone, '13800001234');
  assert.equal(lead.company, '苏州明启精密');
  assert.equal(lead.interest, 'M1 标准版');
  assert.equal(lead.slot, '周四 14:00');
  assert.equal(lead.note, '3C 装配上下料，节拍要求 3 s');
  assert.equal(lead.consent, true);
  // 真实预约表单校验通过并提交到回执；回执继续读取同一份 lead.*
  run.dispatch(click(['lp-book-submit', 'lp-book-form']));
  assert.equal(run.current(), 'lp-success');
  const receipt = run.context('lp-success').lead as Record<string, unknown>;
  assert.equal(receipt.name, '陈工');
  assert.equal(receipt.interest, 'M1 标准版');
  assert.equal(receipt.slot, '周四 14:00');
  // 表单校验：空姓名 / 空电话会被 lp-book 拦截（说明资料确实来自 lead.*）
  const fresh = api.start('lp-flow-direct');
  fresh.dispatch(click(['lp-book-submit', 'lp-book-form']));
  assert.equal(fresh.current(), 'lp-book');
  assert.equal(fresh.context('lp-book').invalid, true);
});

test('lp-kit-sample 一次填入整份示例资料，并原样带进真实预约', () => {
  const p = studioProject();
  const api = engine(snapshot(p));
  const run = api.start('lp-flow-kits');
  run.dispatch(click(['lp-kit-next']));
  // 8 条 set 链接都挂在真实按钮 lp-kit-sample 上
  const sampleLinks = p.links.filter(l => l.elementId === 'lp-kit-sample');
  assert.equal(sampleLinks.length, 8);
  for (const l of sampleLinks) {
    assert.equal(l.from, 'lp-kit-b');
    assert.equal(l.action, 'set');
    assert.match(l.value!, /^lead\.[a-z]+ = .+$/);
  }
  const html = normalizeHtml(frameOf(p, 'lp-kit-b').html);
  assert.equal(listElements(html).find(e => e.id === 'lp-kit-sample')?.tag, 'button');
  const step = run.dispatch(click(['lp-kit-sample']));
  assert.equal(step.changed, true);
  assert.equal(step.visual, undefined);
  assert.equal(run.current(), 'lp-kit-b');
  const lead = run.context('lp-kit-b').lead;
  assert.deepEqual(lead, {
    name: '陈工', company: '苏州明启精密', phone: '138 0000 1234',
    interest: 'M1-L 长臂版', slot: '周四 14:00', note: '3C 装配上下料，节拍要求 3 s',
    consent: true, minutes: 60,
  });
  // 样例写入后的隐藏分支：选中项、预览建议都指向新的值
  const ctx = { lead };
  assert.equal(api.condition(ctx, 'lead.interest == M1-L 长臂版'), true);
  assert.equal(api.condition(ctx, 'lead.interest == M1 标准版'), false);
  assert.equal(api.condition(ctx, 'lead.slot == 周四 14:00'), true);
  assert.equal(api.condition(ctx, 'lead.slot == 周三 10:00'), false);
  assert.equal(api.condition(ctx, 'lead.consent'), true);
  // 直接把样例资料带到真实预约并提交
  assert.equal(run.dispatch(click(['lp-kit-try'])).visual?.to, 'lp-book');
  assert.deepEqual(run.context('lp-book').lead, lead);
  run.dispatch(click(['lp-book-submit', 'lp-book-form']));
  assert.equal(run.current(), 'lp-success');
  assert.deepEqual(run.context('lp-success').lead, lead);
});

test('返回路径 lp-kit-prev 回到 A，多次往返仍可重新进入 B', () => {
  const p = studioProject();
  const api = engine(snapshot(p));
  const run = api.start('lp-flow-kits');
  run.dispatch(click(['lp-kit-next']));
  assert.equal(run.current(), 'lp-kit-b');
  assert.equal(run.dispatch(click(['lp-kit-prev'])).visual?.to, 'lp-kit-a');
  assert.equal(run.current(), 'lp-kit-a');
  assert.equal(run.dispatch(click(['lp-kit-next'])).visual?.to, 'lp-kit-b');
  // 直接以 B 为起点时，lp-kit-prev 仍显式回到 A
  assert.equal(run.dispatch(click(['lp-kit-prev'])).visual?.to, 'lp-kit-a');
  // 已填数据在跳转中保留（同一会话）
  run.dispatch(click(['lp-kit-next']));
  run.dispatch(click(['lp-kit-sample']));
  run.dispatch(click(['lp-kit-prev']));
  run.dispatch(click(['lp-kit-next']));
  assert.equal((run.context().lead as Record<string, unknown>).name, '陈工');
});

/* ------------------------------------------------------------------ 注入、安全与体量 */

test('registerKits 注入官方样式与项目定义：仅注册用到的 kit，画布可直接编辑', () => {
  const p = landingDemo();
  addLandingGuide(p);
  const board = guideBoard(p);
  // 主控调用 registerKits 之前：画布尚未注入 Bootstrap 官方样式，kit 定义也尚未登记
  const beforeIds = new Set(p.components.map(c => c.id));
  assert.ok(!board.frames.some(f => f.html.includes('data-ds-bootstrap=')));
  assert.equal((p.data.lead as Record<string, unknown>).minutes, 45);
  registerKits(p);
  // 只注册两张画布真正用到的 10 个主组件，且不重复
  for (const id of KIT_IDS) assert.ok(p.components.some(c => c.id === id), `registerKits 未登记 ${id}`);
  const registered = p.components.filter(c => c.id.startsWith('kit-')).map(c => c.id);
  assert.equal(new Set(registered).size, registered.length, 'kit 组件定义不应重复');
  if (beforeIds.size === 0 || ![...beforeIds].some(id => id.startsWith('kit-'))) assert.deepEqual([...registered].sort(), [...KIT_IDS].sort());
  assert.equal(new Set(p.components.map(c => c.id)).size, p.components.length);
  for (const def of p.components.filter(c => c.id.startsWith('kit-'))) {
    assert.ok(def.library === 'shadcn/ui' || def.library === 'Bootstrap');
    assert.ok(def.name && def.html.length > 20 && def.props);
  }
  // 项目 / 画板启用对应组件库
  assert.ok(p.libraries.includes('shadcn/ui') && p.libraries.includes('Bootstrap'));
  assert.ok(board.libraries?.includes('shadcn/ui') && board.libraries?.includes('Bootstrap'));
  // 官方样式只注入到真正用到 Bootstrap 的画布，且每页仅一份
  for (const id of ['lp-kit-a', 'lp-kit-b']) {
    const html = frameOf(p, id).html;
    assert.equal(count(html, 'data-ds-bootstrap='), 1, `${id} 应注入且仅注入一份 Bootstrap 官方样式`);
    assert.match(html, /Bootstrap v5\.3\.\d+ · scoped CSS subset/);
    assert.ok(html.includes('@scope ([data-ds-bs])'));
    assert.ok(html.startsWith('<style data-ds-bootstrap='), '官方样式应位于画布最前');
  }
  assert.ok(!frameOf(p, 'lp-home').html.includes('data-ds-bootstrap='), '未使用 Bootstrap 的画布不注入样式');
  // 编辑选中实例：instanceAt 能解析 kit 实例及覆盖值
  const a = normalizeHtml(frameOf(p, 'lp-kit-a').html);
  const resolved = instanceAt(a, 'lp-kit-a-btn-secondary');
  assert.equal(resolved?.componentId, 'kit-shadcn-button');
  assert.deepEqual(resolved?.options, { values: { text: '了解方案' }, variant: '次要', state: '默认' });
  const enabled = normalizeHtml(frameOf(p, 'lp-kit-b').html);
  const resolvedB = instanceAt(enabled, 'lp-kit-consent-n2');
  assert.equal(resolvedB?.componentId, 'kit-bootstrap-check');
  // 选中实例后可以重新渲染（组件面板的应用覆盖 / 参数修改路径可用）
  const def = p.components.find(c => c.id === 'kit-shadcn-button')!;
  const rerendered = kit('kit-shadcn-button', 'lp-kit-a-btn-secondary', { text: '改后的文字' }, '次要');
  assert.ok(rerendered.includes(def.id) && rerendered.includes('改后的文字'));
  assert.ok(!/\{\{|\}\}/.test(rerendered));
  // 完整校验仍通过
  assert.equal(validateProject(structuredClone(p)).id, 'demo-landing');
});

test('安全与可访问标记：无脚本、无外链、无未解析占位，var 均有令牌或回退', () => {
  const p = studioProject();
  for (const id of ['lp-kit-a', 'lp-kit-b']) {
    const raw = frameOf(p, id).html;
    const html = normalizeHtml(raw);
    assert.deepEqual(validateHtml(raw), [], `${id} HTML 校验失败`);
    assert.doesNotMatch(raw, /<script[\s/>]/i, `${id} 不应包含脚本`);
    assert.doesNotMatch(raw, /\son[a-z]+\s*=/i, `${id} 不应包含内联事件`);
    assert.doesNotMatch(raw, /\s(?:src|href|srcset|action|formaction)\s*=\s*["'](?:https?:)?\/\//i, `${id} 不应引用外链`);
    assert.ok(!raw.includes('{{'), `${id} 不应残留原始占位`);
    const markupOnly = raw.replace(/<style[\s\S]*?<\/style>/g, '');
    assert.ok(!/\{\{|\}\}/.test(markupOnly), `${id} 标记中不应残留原始占位`);
    // data-ds-id 全部合法且唯一；规范化后不丢节点
    const declared = (raw.match(/data-ds-id="[^"]+"/g) || []).map(s => s.slice(12, -1));
    assert.equal(new Set(declared).size, declared.length, `${id} 声明的 data-ds-id 有重复`);
    const kept = new Set(listElements(html).map(e => e.id));
    for (const eid of declared) {
      assert.match(eid, /^[A-Za-z0-9_-]+$/, `${id} data-ds-id 非法：${eid}`);
      assert.ok(kept.has(eid), `${id} 规范化后丢失 ${eid}`);
    }
    // 自有样式与 kit 内联样式里，所有 var(--x) 必须来自项目令牌，或自带回退值
    // （Bootstrap 官方样式表在 @scope 内自定义 --bs-* 变量，属于第三方离线资源，单独断言）
    const own = raw.replace(/<style[^>]*data-ds-bootstrap[\s\S]*?<\/style>/g, '');
    assert.ok(!own.includes('data-ds-bootstrap='), '剥离后不应再有官方样式表');
    for (const m of own.matchAll(/var\(--([\w-]+)/g)) {
      assert.ok(Object.hasOwn(p.tokens, m[1]) || own.includes(`var(--${m[1]},`), `${id} 使用了未定义且无回退的变量 --${m[1]}`);
    }
    // 运行时安全预览：无脚本、CSP 最小权限、设计态文本完整
    const doc = safeDocument(raw, p.tokens);
    assert.ok(doc.includes("default-src 'none'") && !/<script/i.test(doc));
    const text = doc.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /\{\{|\}\}|undefined|NaN|\[object/);
    // 体量：含官方样式表在内控制在合理范围
    assert.ok(raw.length <= 64_000, `${id} 单页体积 ${raw.length} 超过预期`);
    // 交互控件具备可读文本或 aria-label
    const interactive = listElements(html).filter(e => ['button', 'input', 'select'].includes(e.tag));
    assert.ok(interactive.length >= (id === 'lp-kit-a' ? 12 : 10));
    for (const el of interactive) {
      if (el.tag === 'input' && ['text', 'checkbox', 'range'].includes(el.attrs.type || 'text')) {
        assert.ok((el.attrs['aria-label'] || el.attrs.placeholder || el.attrs.type === 'checkbox'), `${id} 输入控件缺少可读标签：${el.id}`);
      }
    }
  }
  // A 页教学：三步说明写明资源 → 组件、修改参数、应用覆盖到选中实例
  const aText = normalizeHtml(frameOf(p, 'lp-kit-a').html).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  for (const needle of ['定位', '资源 → 组件', '修改参数', '应用覆盖', '应用到选中实例', '编辑主组件', '保存', '同款实例同步']) {
    assert.ok(aText.includes(needle), `A 页文本缺少 ${needle}`);
  }
  // B 页明确标注演示数据，不假装是真实提交
  const bText = normalizeHtml(frameOf(p, 'lp-kit-b').html).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  assert.ok(bText.includes('演示数据') && bText.includes('不连接后端') && bText.includes('不会上传'));
});

test('与业务页内置组件接入兼容：useLandingKits → addLandingGuide → registerKits 只保留一条 lp-learn 导航', () => {
  const p = structuredClone(landingDemo());
  const originalLinks = landingDemo().links.length;
  assert.ok(!landingDemo().links.some(l => l.id === 'lp-kit-next' || l.id === 'lp-learn'), '装配前 landingDemo 的连线数组仍应是干净的');
  assert.ok(!landingDemo().flows.some(f => f.id === 'lp-flow-kits'), '装配前 landingDemo 的流程数组仍应是干净的');
  useLandingKits(p);
  addLandingGuide(p);
  registerKits(p);
  assert.equal(new Set(p.links.map(l => l.id)).size, p.links.length, '交互 ID 不得重复');
  const learnLinks = p.links.filter(l => l.from === 'lp-home' && l.elementId === 'lp-learn' && l.action === 'navigate' && l.to === 'lp-kit-a');
  assert.equal(learnLinks.length, 1, 'lp-learn → lp-kit-a 只保留一条导航（不重复挂载）');
  assert.equal(landingDemo().links.length, originalLinks, 'addLandingGuide 不应原地改写 landingDemo 的连线数组');
  const result = validateProject(structuredClone(p));
  for (const f of framesOf(result)) if (!f.linkedTo) f.html = normalizeHtml(f.html);
  const home = frameOf(result, 'lp-home');
  assert.ok(home.html.includes('data-ds-id="lp-learn"'), '业务首页应有 lp-learn 触发元素');
  const api = engine(snapshot(result));
  const run = api.start();
  assert.equal(run.current(), 'lp-home');
  assert.equal(run.dispatch(click(['lp-learn'])).visual?.to, 'lp-kit-a');
  assert.equal(run.current(), 'lp-kit-a');
  assert.equal(run.dispatch(click(['lp-kit-next'])).visual?.to, 'lp-kit-b');
  assert.equal(run.current(), 'lp-kit-b');
  run.dispatch(click(['lp-kit-sample']));
  assert.equal(run.dispatch(click(['lp-kit-try'])).visual?.to, 'lp-book');
  run.dispatch(click(['lp-book-submit', 'lp-book-form']));
  assert.equal(run.current(), 'lp-success');
  assert.equal((run.context('lp-success').lead as Record<string, unknown>).name, '陈工');
});


test('390 手机入口：两张教学画布具备同源响应式降级，桌面 1440 固定版式与操作按钮保留', () => {
  const p = studioProject();
  for (const id of ['lp-kit-a', 'lp-kit-b']) {
    const raw = frameOf(p, id).html;
    // 桌面 1440 固定画布与投影保留
    assert.ok(raw.includes('.gd{display:flex;flex-direction:column;width:1440px;height:900px;'), `${id} 桌面 1440 固定版式被改动`);
    assert.ok(raw.includes('@media (max-width:760px){'), `${id} 缺少手机视口响应式降级`);
    const mobile = raw.slice(raw.indexOf('@media (max-width:760px){'), raw.indexOf('@media (prefers-reduced-motion:reduce)'));
    assert.ok(mobile.length > 0, `${id} 手机响应式块为空`);
    for (const rule of [
      '.gd{width:100%;max-width:100%;height:auto;min-height:100vh;margin:0}',
      '.gd-head{height:auto;min-height:56px;padding:10px 16px;flex-wrap:wrap',
      '.gd-panels{display:flex;flex-direction:column',
      '.gd-next{flex-direction:column;align-items:stretch',
      '.gd-b-grid{display:flex;flex-direction:column',
      '.gd-fields{grid-template-columns:minmax(0,1fr)',
      '.gd-consent{flex-wrap:wrap',
      '.gd-fact b{white-space:normal;overflow-wrap:anywhere}',
    ]) assert.ok(mobile.includes(rule), `${id} 手机响应式缺少 ${rule}`);
    // 手机端不隐藏任何跳转 / 操作按钮（仅折叠装饰性英文与步骤连接线）
    for (const action of ['lp-kit-next', 'lp-kit-prev', 'lp-kit-try', 'lp-kit-sample']) {
      assert.ok(!new RegExp(`[^}]*${action}[^{]*\{[^}]*display\s*:\s*none`).test(mobile), `${id} 手机端不应隐藏 ${action}`);
    }
  }
  // 两张教学画布共享同一份 GUIDE_CSS：响应式规则逐字一致
  const cssOf = (html: string) => html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
  assert.equal(cssOf(frameOf(p, 'lp-kit-a').html), cssOf(frameOf(p, 'lp-kit-b').html), '两张教学画布应共享同一份样式');
  assert.equal(validateProject(structuredClone(p)).id, 'demo-landing');
});
