import test from 'node:test';
import assert from 'node:assert/strict';
import { adminDemo } from '../src/demos/admin';
import { addAdminGuide } from '../src/demos/admin-guide';
import { registerKits } from '../src/demos/kit';
import { validateProject } from '../src/core/validate';
import { engine, type Snapshot } from '../src/prototype/engine';
import type { Frame, Project } from '../src/model';

const SEED = { delivery: '标准配送', receiver: '周岚', phone: '138 0013 2046', notify: true, channel: '短信', lead: '1 小时', cover: '100' };

function project(): { p: Project; before: Project['boards']; beforeLinks: string[]; beforeFlows: string[]; beforePages: Record<string, unknown> } {
  const base = adminDemo();
  const before = structuredClone(base.boards);
  const beforeLinks = base.links.map(l => l.id);
  const beforeFlows = base.flows.map(f => f.id);
  const beforePages = structuredClone((base.data.pages ?? {}) as Record<string, unknown>);
  addAdminGuide(base);
  return { p: validateProject(base), before, beforeLinks, beforeFlows, beforePages };
}

const board = (p: Project) => p.boards.find(b => b.id === 'ad-board-kit')!;
const frame = (p: Project, id: string) => p.boards.flatMap(b => b.frames).find(f => f.id === id)!;
const tags = (html: string): string[] => [...html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '').matchAll(/<[a-z][^>]*>/gi)].map(m => m[0]);
const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`).exec(tag);
  return m ? (m[1] ?? m[2]) : undefined;
};
const ids = (html: string): string[] => tags(html).map(t => attr(t, 'data-ds-id')).filter((v): v is string => !!v);

function snapshot(p: Project): Snapshot {
  const frames: Frame[] = p.boards.flatMap(b => b.frames);
  return {
    id: p.id,
    screens: frames.map(f => ({
      id: f.id, name: f.name, width: f.width, height: f.height,
      pages: Object.fromEntries(['', ...Object.keys(f.states ?? {})].map(k => [k, { safe: '', channel: '' }])),
    })),
    flows: p.flows, data: p.data, links: p.links,
  };
}

test('GUIDE-01 追加独立画板、两张 1440×900 页面和从 A 开始的命名流程', () => {
  const { p, before, beforeLinks, beforeFlows, beforePages } = project();
  assert.equal(p.boards.length, before.length + 1);
  assert.equal(p.boards.at(-1)!.id, 'ad-board-kit');
  const b = board(p);
  assert.equal(b.name, '组件实战 · 中台');
  assert.deepEqual(b.frames.map(f => f.id), ['ad-kit-a', 'ad-kit-b']);
  for (const f of b.frames) {
    assert.equal(f.width, 1440);
    assert.equal(f.height, 900);
    assert.ok(f.name.length > 4);
    assert.equal(f.linkedTo, undefined, '教学页应为独立画布，不关联旧画布');
  }
  assert.ok(b.frames[0].x + b.frames[0].width < b.frames[1].x, '两张画布在画板上不重叠');
  assert.equal(b.frames[0].y, b.frames[1].y);

  // 既有画板、画布、链接、流程保持原样，只做追加。
  assert.deepEqual(p.boards.slice(0, before.length), before);
  assert.deepEqual(p.links.slice(0, beforeLinks.length).map(l => l.id), beforeLinks);
  assert.deepEqual(p.flows.slice(0, beforeFlows.length).map(f => f.id), beforeFlows);
  const pages = p.data.pages as Record<string, unknown>;
  for (const [key, seed] of Object.entries(beforePages)) assert.deepEqual(pages[key], seed, `不得改写已有页面种子 ${key}`);
  assert.deepEqual(Object.keys(pages).sort(), [...Object.keys(beforePages), 'ad-kit-b'].sort(), '只追加自己的页面种子');
  assert.deepEqual(pages['ad-kit-b'], SEED);

  const flow = p.flows.find(f => f.id === 'ad-flow-kits')!;
  assert.equal(flow.start, 'ad-kit-a');
  assert.ok(flow.name.includes('组件实战'));
  assert.ok((flow.description ?? '').length > 8 && (flow.description ?? '').length < 60);
  assert.doesNotMatch(flow.description ?? '', /ad-f-|ad-kit-|ad-kl-|ad-start/);

  // 画板辅助对象：说明、批注、分区、色板都使用独立前缀，批注目标指向新画布。
  assert.ok(b.items.length >= 6);
  assert.deepEqual([...new Set(b.items.map(i => i.kind))].sort(), ['comment', 'note', 'palette', 'section', 'text']);
  const itemIds = p.boards.flatMap(x => x.items.map(i => i.id));
  assert.equal(new Set(itemIds).size, itemIds.length);
  for (const item of b.items) assert.match(item.id, /^ad-kg-/);
  for (const item of b.items.filter(i => i.kind === 'comment')) assert.ok(['ad-kit-a', 'ad-kit-b'].includes(item.targetId ?? ''));

  // 再调用一次保持幂等，不产生重复画板、流程、链接或种子。
  const again = structuredClone(p);
  addAdminGuide(again);
  assert.equal(again.boards.length, p.boards.length);
  assert.equal(again.links.length, p.links.length);
  assert.equal(again.flows.length, p.flows.length);
  assert.deepEqual(again.data, p.data);
});

test('GUIDE-02 固定交互与补充交互全部真实可执行，链接 ID 全局唯一', () => {
  const { p } = project();
  const a = frame(p, 'ad-kit-a');
  const b = frame(p, 'ad-kit-b');
  const aIds = new Set(ids(a.html));
  const bIds = new Set(ids(b.html));
  const linkIds = p.links.map(l => l.id);
  assert.equal(new Set(linkIds).size, linkIds.length, '链接 ID 不得重复');
  const mine = p.links.filter(l => l.id.startsWith('ad-kl-'));
  assert.equal(mine.length, 13);
  for (const l of mine) {
    assert.equal(l.id.startsWith('ad-kl-'), true);
    assert.ok([a.id, b.id].includes(l.from), `${l.id} 来源画布`);
    assert.ok(l.elementId && (l.from === a.id ? aIds : bIds).has(l.elementId), `${l.id} 触发节点 ${l.elementId} 不存在`);
    assert.equal(l.trigger, 'click');
    assert.ok(p.boards.flatMap(x => x.frames).some(f => f.id === l.from));
    if (l.action === 'navigate') {
      assert.ok(p.boards.flatMap(x => x.frames).some(f => f.id === l.to), `${l.id} 目标 ${l.to} 不存在`);
      assert.ok(l.duration > 0 && l.duration <= 500);
    } else {
      assert.equal(l.action, 'set');
      assert.match(l.value ?? '', /^page\.(delivery|receiver|phone|notify|channel|lead|cover) = .+$/);
    }
  }
  const byElement = (id: string) => mine.filter(l => l.elementId === id);
  // 固定交互：A→B（来自 kit-antd-button）、B→A、B→订单列表。
  for (const [id, from, to] of [['ad-kit-next', 'ad-kit-a', 'ad-kit-b'], ['ad-kit-prev', 'ad-kit-b', 'ad-kit-a'], ['ad-kit-try', 'ad-kit-b', 'ad-f-orders']] as const) {
    const links = byElement(id).filter(l => l.action === 'navigate');
    assert.equal(links.length, 1, `${id} 应只有一条跳转链接`);
    assert.equal(links[0].from, from);
    assert.equal(links[0].to, to);
    assert.equal(links[0].transition, 'fade');
  }
  // A/B 外链、脚本、内联事件均不得出现。
  for (const f of [a, b]) {
    assert.match(f.html, /^<!doctype html>/i);
    assert.doesNotMatch(f.html, /<script\b|<link\b|<iframe\b|https?:\/\/|@import\b|javascript:|\son[a-z]+\s*=/i, `${f.id} 不得加载外链或脚本`);
  }
  // 所有节点 ID 都由本画板前缀派生且单页唯一。
  for (const f of [a, b]) {
    const list = ids(f.html);
    assert.ok(list.length > 0);
    assert.equal(new Set(list).size, list.length, `${f.id} 存在重复 data-ds-id`);
    for (const id of list) assert.match(id, /^ad-kit-/, `${f.id} 非预期前缀 ${id}`);
  }
  // 选项切换/恢复按钮与 7 个重置动作。
  for (const pick of ['standard', 'express', 'pickup']) {
    const l = byElement(`ad-kit-pick-${pick}`);
    assert.equal(l.length, 1);
    assert.equal(l[0].value?.startsWith('page.delivery = '), true);
  }
  const reset = byElement('ad-kit-reset');
  assert.equal(reset.length, 7);
  assert.deepEqual(reset.map(l => l.value!.split(' = ')[0]).sort(), ['page.channel', 'page.cover', 'page.delivery', 'page.lead', 'page.notify', 'page.phone', 'page.receiver']);
});

test('GUIDE-03 A 页用 kit() 呈现三套库的真实控件、变体与禁用状态', () => {
  const { p } = project();
  const a = frame(p, 'ad-kit-a');
  const html = a.html;
  for (const id of ['ad-kit-next']) {
    const t = tags(html).find(x => attr(x, 'data-ds-id') === id)!;
    assert.ok(t, `缺少 ${id}`);
    assert.equal(attr(t, 'data-ds-component'), 'kit-antd-button');
    assert.equal(attr(t, 'type'), 'button');
  }
  for (const lib of ['antd', 'element', 'bootstrap']) {
    assert.ok(html.includes(`${lib === 'antd' ? 'Ant Design' : lib === 'element' ? 'Element Plus' : 'Bootstrap'}`));
    for (const kind of ['button', 'input', 'select', 'check']) {
      const comp = `kit-${lib}-${kind}`;
      assert.ok(html.includes(`data-ds-component="${comp}"`), `A 缺少 ${comp}`);
    }
    for (const n of [1, 2, 3]) assert.ok(html.includes(`data-ds-id="ad-kit-a-${lib}-btn-${n}"`), `${lib} 按钮应含默认 / 次要 / 禁用三个实例`);
    const buttons = tags(html).filter(t => attr(t, 'data-ds-component') === `kit-${lib}-button`);
    assert.equal(buttons.length, lib === 'antd' ? 4 : 3, `${lib} 按钮实例数（antd 另含 A→B 主按钮 ad-kit-next）`);
  }
  for (const comp of ['kit-antd-card', 'kit-element-card', 'kit-bootstrap-range']) {
    assert.ok(html.includes(`data-ds-component="${comp}"`), `A 缺少 ${comp}`);
  }
  assert.ok(html.includes('&quot;variant&quot;:&quot;次要&quot;'), 'A 应实际渲染「次要」变体');
  assert.ok(html.includes('&quot;state&quot;:&quot;禁用&quot;'), 'A 应实际渲染「禁用」状态');
  // 可复用参数与组件标记可见、可编辑。
  for (const label of ['text', 'slot', 'data-ds-component', '次要', '禁用', '内置 HTML 设计适配', '官方 CSS 子集', '不加载外链', '非官方运行时']) {
    assert.ok(html.includes(label), `A 缺少教学信息：${label}`);
  }
  assert.ok(!/https?:\/\//.test(html), 'A 不得引用官方外链或 Logo');
  assert.ok(html.includes('@media (prefers-reduced-motion:reduce)'), 'A 应提供 reduced-motion 规则');
});

test('GUIDE-04 B 页用 kit() 生成真实输入控件并保留绑定与 ID，设计态隐藏态与种子一致', () => {
  const { p } = project();
  const b = frame(p, 'ad-kit-b');
  const html = b.html;
  const all = tags(html);
  const find = (id: string) => all.find(t => attr(t, 'data-ds-id') === id);

  // 固定按钮 + 至少 3 种输入类控件来自 kit()：输入框、开关、滑块。
  for (const id of ['ad-kit-prev', 'ad-kit-try']) {
    const t = find(id)!;
    assert.ok(t, `缺少 ${id}`);
    assert.equal(attr(t, 'data-ds-component'), 'kit-antd-button');
  }
  const components = new Set(all.map(t => attr(t, 'data-ds-component')).filter((v): v is string => !!v));
  assert.deepEqual([...components].sort(), ['kit-antd-button', 'kit-antd-input', 'kit-bootstrap-check', 'kit-bootstrap-range']);

  // 收货人 / 手机号：真实 kit-antd-input 根节点即 input，可双向绑定。
  for (const [id, bind, value] of [['ad-kit-receiver', 'page.receiver', '周岚'], ['ad-kit-phone', 'page.phone', '138 0013 2046']] as const) {
    const input = all.find(t => attr(t, 'data-ds-id') === id)!;
    assert.ok(input.startsWith('<input'), `${id} 应为真实 input`);
    assert.equal(attr(input, 'data-ds-component'), 'kit-antd-input');
    assert.equal(attr(input, 'data-ds-bind'), bind);
    assert.equal(attr(input, 'value'), value);
  }
  // 开关：Bootstrap 官方 CSS 开关由 kit() 生成，绑定注入到真正的复选框上，根 ID 与嵌套 ID 保留。
  assert.ok(find('ad-kit-notify')?.includes('data-ds-component="kit-bootstrap-check"'));
  const toggle = all.find(t => t.startsWith('<input') && attr(t, 'data-ds-bind') === 'page.notify')!;
  assert.ok(toggle, '缺少开关复选框');
  assert.equal(attr(toggle, 'type'), 'checkbox');
  assert.ok(attr(toggle, 'data-ds-id')?.startsWith('ad-kit-notify-'), '开关复选框保留派生 ID');
  assert.equal(attr(find('ad-kit-notify')!, 'data-ds-component'), 'kit-bootstrap-check');
  assert.equal(attr(toggle, 'checked'), undefined, '布尔属性 checked 应存在'); // attr() 只匹配带值属性
  assert.match(toggle, /\schecked(?=[\s>])/);
  // 滑块：Bootstrap 官方 CSS 滑块，范围改写为保价 0–500 / 步进 50，绑定与初始值保留。
  assert.ok(find('ad-kit-cover')?.includes('data-ds-component="kit-bootstrap-range"'));
  const range = all.find(t => t.startsWith('<input') && attr(t, 'data-ds-bind') === 'page.cover' && attr(t, 'type') === 'range')!;
  assert.ok(range, '缺少滑块输入');
  assert.ok(attr(range, 'data-ds-id')?.startsWith('ad-kit-cover-'), '滑块输入保留派生 ID');
  assert.equal(attr(range, 'min'), '0');
  assert.equal(attr(range, 'max'), '500');
  assert.equal(attr(range, 'step'), '50');
  assert.equal(attr(range, 'value'), '100');
  assert.equal(attr(range, 'aria-label'), '保价额度');
  // 其余表单控件保持可操作：配送策略卡片、提醒方式 / 提前时间下拉、保价与恢复按钮。
  assert.deepEqual(['standard', 'express', 'pickup'].map(k => !!find(`ad-kit-pick-${k}`)), [true, true, true]);
  for (const id of ['ad-kit-channel', 'ad-kit-lead']) {
    const sel = all.find(t => t.startsWith('<select') && attr(t, 'data-ds-id') === id)!;
    assert.ok(sel, `缺少下拉 ${id}`);
    assert.ok(attr(sel, 'data-ds-bind')?.startsWith('page.'));
  }
  assert.equal(all.find(t => attr(t, 'data-ds-id') === 'ad-kit-reset')?.startsWith('<button'), true);
  assert.ok(html.includes('data-ds-bind="page.delivery"'));

  // 设计态不执行 if：所有 data-ds-if 的 hidden 必须与种子数据的真值完全一致，不能同时出现矛盾文案。
  const snapApi = engine(snapshot(p));
  const run = snapApi.start('ad-flow-kits');
  run.dispatch({ trigger: 'click', ids: ['ad-kit-next'] });
  assert.equal(run.current(), 'ad-kit-b');
  const ctx = run.context('ad-kit-b');
  const conditionals = all.filter(t => attr(t, 'data-ds-if') !== undefined);
  assert.ok(conditionals.length >= 20, `条件元素数量 ${conditionals.length}`);
  for (const tag of conditionals) {
    const expr = attr(tag, 'data-ds-if')!;
    const truth = snapApi.condition(ctx, expr);
    const hidden = /\shidden(?=[\s>])/.test(tag);
    assert.equal(hidden, !truth, `${expr} 初始 hidden=${hidden}，但种子数据真值为 ${truth}：${tag.slice(0, 100)}`);
  }
  // 关键初始状态：单一 ETA、标准配送已选。
  assert.equal(all.filter(t => t.startsWith('<p ') && attr(t, 'data-ds-if') && !attr(t, 'class')).filter(t => !/\shidden(?=[\s>])/.test(t)).length, 1, '初始只显示一条时效说明');
  const flagOn = all.filter(t => t.includes('gk-opt-flag')).filter(t => !/\shidden(?=[\s>])/.test(t));
  assert.equal(flagOn.length, 1, '初始只有一个策略标记为已选');
  assert.ok(flagOn[0].includes('page.delivery'));
  const optionButtons = all.filter(t => attr(t, 'data-ds-id')?.startsWith('ad-kit-pick-'));
  assert.equal(optionButtons.length, 3);
});

test('GUIDE-05 原型引擎可完成 A→B 实操联动→回 A→去真实订单列表', () => {
  const { p } = project();
  const api = engine(snapshot(p));
  const run = api.start('ad-flow-kits');
  assert.equal(run.current(), 'ad-kit-a');
  let r = run.dispatch({ trigger: 'click', ids: ['ad-kit-next'] });
  assert.equal(r.visual?.to, 'ad-kit-b');
  assert.equal(run.current(), 'ad-kit-b');
  assert.deepEqual(run.context('ad-kit-b').page, SEED);

  // 点选策略：页面数据与即时反馈联动。
  r = run.dispatch({ trigger: 'click', ids: ['ad-kit-pick-express'] });
  assert.equal(r.changed, true);
  assert.equal((run.context('ad-kit-b').page as Record<string, unknown>).delivery, '加急配送');
  assert.equal(api.condition(run.context('ad-kit-b'), 'page.delivery == "加急配送"'), true);
  assert.equal(api.condition(run.context('ad-kit-b'), 'page.delivery == "标准配送"'), false);

  // 表单控件绑定（与浏览器 input 事件同构）：文本、下拉、布尔、滑块。
  assert.equal(run.dispatch({ trigger: 'input', ids: ['ad-kit-receiver'], binding: 'page.receiver', value: '林可' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['ad-kit-phone'], binding: 'page.phone', value: '' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['ad-kit-channel'], binding: 'page.channel', value: '企业微信' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['ad-kit-lead'], binding: 'page.lead', value: '2 小时' }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['ad-kit-notify'], binding: 'page.notify', value: false }).changed, true);
  assert.equal(run.dispatch({ trigger: 'input', ids: ['ad-kit-cover'], binding: 'page.cover', value: '500' }).changed, true);
  const page = run.context('ad-kit-b').page as Record<string, unknown>;
  assert.deepEqual({ ...page }, { delivery: '加急配送', receiver: '林可', phone: '', notify: false, channel: '企业微信', lead: '2 小时', cover: '500' });
  assert.equal(api.condition(run.context('ad-kit-b'), '!page.phone'), true);
  assert.equal(api.condition(run.context('ad-kit-b'), '!page.receiver'), false);
  assert.equal(api.condition(run.context('ad-kit-b'), '!page.notify'), true);
  assert.equal(api.condition(run.context('ad-kit-b'), 'page.cover >= 300'), true);

  // 恢复初始示例：一次点击执行 7 条 set，全部字段回到种子值。
  r = run.dispatch({ trigger: 'click', ids: ['ad-kit-reset'] });
  assert.equal(r.changed, true);
  assert.deepEqual(run.context('ad-kit-b').page, SEED);

  // 返回 A，再进入 B 并跳到真正的订单列表画布。
  r = run.dispatch({ trigger: 'click', ids: ['ad-kit-prev'] });
  assert.equal(r.visual?.to, 'ad-kit-a');
  assert.equal(run.current(), 'ad-kit-a');
  r = run.dispatch({ trigger: 'click', ids: ['ad-kit-next'] });
  assert.equal(run.current(), 'ad-kit-b');
  r = run.dispatch({ trigger: 'click', ids: ['ad-kit-try'] });
  assert.equal(r.visual?.to, 'ad-f-orders');
  assert.equal(run.current(), 'ad-f-orders');
});

test('GUIDE-06 registerKits 注入定义与 Bootstrap 官方样式到新画布，旧页面保持可用', () => {
  const { p } = project();
  const beforeOther = p.boards.filter(b => b.id !== 'ad-board-kit').map(b => b.frames.map(f => f.html));
  registerKits(p);
  const valid = validateProject(p);
  const a = frame(valid, 'ad-kit-a');
  const b = frame(valid, 'ad-kit-b');
  for (const f of [a, b]) assert.match(f.html, /data-ds-bootstrap="/, `${f.id} 应注入本地官方 CSS 子集`);
  assert.equal((a.html.match(/data-ds-bootstrap=/g) ?? []).length, 1);
  assert.equal((b.html.match(/data-ds-bootstrap=/g) ?? []).length, 1);
  assert.ok(valid.components.some(c => c.id === 'kit-antd-input'));
  assert.ok(valid.components.some(c => c.id === 'kit-bootstrap-check'));
  assert.ok(valid.components.some(c => c.id === 'kit-bootstrap-range'));
  assert.ok(valid.libraries.includes('Ant Design') && valid.libraries.includes('Element Plus') && valid.libraries.includes('Bootstrap'));
  // 只应向用到 Bootstrap 的页面注入；旧画板 HTML 不变。
  assert.deepEqual(valid.boards.filter(x => x.id !== 'ad-board-kit').map(x => x.frames.map(f => f.html)), beforeOther);
  // 画板内节点 ID 正式处理（normalize）后仍唯一，且独立于其它画板。
  const boardIds = valid.boards.flatMap(x => x.frames.map(f => f.id));
  assert.equal(new Set(boardIds).size, boardIds.length);
});
