import test from 'node:test';
import assert from 'node:assert/strict';
import { landingDemo } from '../src/demos/landing';
import { framesOf, type Project } from '../src/model';
import { validateProject } from '../src/core/validate';
import { normalizeHtml, validateHtml, listElements } from '../src/document';
import { snapshot } from '../src/prototype/export';
import { engine } from '../src/prototype/engine';
import { safeDocument } from '../src/runtime/html';
import { renderInstance, defaults, instanceAt, saveMain } from '../src/components/instances';
import { validImage } from '../src/resources/assets/library';
import { readSystem, resolveVariables } from '../src/design-system/tokens';

const p = landingDemo();
const frame = (id: string) => {
  const f = framesOf(p).find(x => x.id === id);
  assert.ok(f, `缺少画布 ${id}`);
  return f!;
};
const norm = (id: string) => normalizeHtml(frame(id).html);
const idsIn = (html: string) => listElements(html).map(e => e.id);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const to = (result: unknown) => (result as { visual?: { to?: string } }).visual?.to;
const leadOf = (run: { context: (id?: string) => Record<string, unknown> }, id: string) => run.context(id).lead as Record<string, unknown>;

test('工程身份、子对象前缀与唯一性', () => {
  assert.equal(p.version, 1);
  assert.equal(p.id, 'demo-landing');
  assert.equal(p.name, '企业落地页');
  assert.equal(p.revision, 0);
  assert.equal(p.updatedAt, 1700000000003);
  assert.deepEqual(validateProject(structuredClone(p)).id, 'demo-landing');
  const child = [
    ...p.boards.map(b => b.id), ...framesOf(p).map(f => f.id),
    ...p.boards.flatMap(b => b.items.map(i => i.id)),
    ...p.links.map(l => l.id), ...p.flows.map(f => f.id),
    ...p.components.map(c => c.id), ...p.assets.map(a => a.id),
  ];
  for (const id of child) assert.match(id, /^lp-[a-z0-9-]+$/, `子对象 ID 应以 lp- 开头：${id}`);
  assert.equal(new Set(child).size, child.length, '项目内子对象 ID 必须唯一');
  assert.deepEqual(p.libraries, ['项目组件']);
});

test('所有画布可规范化、无脚本/外链/原始占位，链接节点真实存在', () => {
  for (const f of framesOf(p)) {
    assert.deepEqual(validateHtml(f.html), [], `${f.id} HTML 结构错误`);
    const normalized = normalizeHtml(f.html);
    const declared = (f.html.match(/data-ds-id="[^"]+"/g) || []).map(s => s.slice(12, -1));
    const kept = new Set(idsIn(normalized));
    assert.equal(new Set(declared).size, declared.length, `${f.id} 声明的 data-ds-id 有重复`);
    for (const id of declared) {
      assert.match(id, /^[A-Za-z0-9_-]+$/, `${f.id} data-ds-id 非法：${id}`);
      assert.ok(kept.has(id), `${f.id} 规范化后丢失 ${id}`);
    }
    assert.doesNotMatch(f.html, /<script[\s/>]/i, `${f.id} 不应包含脚本`);
    assert.doesNotMatch(f.html, /\son[a-z]+\s*=/i, `${f.id} 不应包含内联事件`);
    assert.doesNotMatch(f.html, /\s(?:src|href|srcset|action|formaction)\s*=\s*["'](?:https?:)?\/\//i, `${f.id} 不应引用外链`);
    assert.ok(!/\{\{/.test(f.html), `${f.id} 不应残留 {{ 原始占位`);
  }
  // 每个链接的来源、触发元素、目标都存在于规范化后的页面节点中（lp-product 的触发元素需在其默认或 long 状态中存在）
  for (const l of p.links) {
    const src = framesOf(p).find(f => f.id === l.from);
    assert.ok(src, `${l.id} 来源画布不存在`);
    const nodes = new Set([...idsIn(frame(l.from).html), ...Object.values(frame(l.from).states || {}).flatMap(h => idsIn(h))]);
    assert.ok(['navigate', 'overlay', 'back', 'close', 'scroll', 'state', 'set', 'toggle', 'restart'].includes(l.action), `${l.id} 未知动作`);
    for (const key of Object.keys(engine(snapshot(p)).triggers)) void key;
    if (l.elementId) assert.ok(nodes.has(l.elementId), `${l.id} 触发元素 ${l.elementId} 不在 ${l.from}`);
    if (l.action === 'navigate' || l.action === 'overlay') assert.ok(framesOf(p).some(f => f.id === l.to), `${l.id} 目标画布 ${l.to} 不存在`);
    if (l.action === 'scroll') assert.ok(l.targetElement && nodes.has(l.targetElement), `${l.id} 滚动目标不存在`);
    if (l.action === 'state') {
      assert.ok(l.value === '' || Object.hasOwn(src!.states || {}, l.value!), `${l.id} 状态 ${l.value} 不存在`);
      assert.ok(Object.hasOwn(leftStates(src!), l.value || ''), `${l.id} 状态页缺失`);
    }
    if (l.value && l.value.startsWith('{') && l.action !== 'state') {
      const parsed = JSON.parse(l.value);
      assert.equal(typeof parsed.when, 'string');
      assert.equal(typeof parsed.value, 'string');
    }
  }
});
const leftStates = (f: { states?: Record<string, string> }) => ({ '': '', ...(f.states || {}) });

test('画板、画布、分区与批注对象', () => {
  assert.ok(p.boards.length >= 2, '至少 2 个画板');
  assert.ok(framesOf(p).length >= 5, '至少 5 张画布');
  const first = p.boards[0];
  assert.ok(first.frames.length >= 2 && first.frames.length <= 3, '首板以 2–3 张清晰画布为主');
  assert.equal(first.frames[0].id, 'lp-home', '预览入口为第一画板的第一张画布');
  assert.equal(first.frames[0].width, 1440);
  assert.equal(first.frames[0].height, 900);
  const kinds = new Set<string>(p.boards.flatMap(b => b.items.map(i => i.kind)));
  for (const k of ['section', 'note', 'comment', 'palette', 'arrow']) assert.ok(kinds.has(k), `缺少画板对象类型 ${k}`);
  for (const b of p.boards) {
    const sections = b.items.filter(i => i.kind === 'section');
    for (const f of b.frames) {
      assert.ok(f.sectionId && sections.some(s => s.id === f.sectionId), `${f.id} 的分区不存在`);
      const sec = sections.find(s => s.id === f.sectionId)!;
      assert.ok(sec.x <= f.x && sec.y <= f.y && sec.x + sec.width >= f.x + f.width && sec.y + sec.height >= f.y + f.height, `${f.id} 应位于其分区内`);
    }
    for (const a of b.items.filter(i => i.kind === 'arrow')) assert.ok(a.targetId && b.frames.some(f => f.id === a.targetId), `${a.id} 箭头目标不存在`);
  }
  for (const c of p.boards.flatMap(b => b.items.filter(i => i.kind === 'palette'))) {
    const colors = c.text.split(/\s+/).filter(x => /^#[\da-f]{3,8}$/i.test(x));
    assert.ok(colors.length >= 4, `${c.id} 色板至少 4 色`);
  }
});

test('响应式手机关联页与产品页画布状态', () => {
  const mobile = frame('lp-mobile');
  assert.equal(mobile.linkedTo, 'lp-home');
  assert.equal(mobile.width, 390);
  assert.equal(mobile.height, 844);
  assert.equal(mobile.html, frame('lp-home').html, '关联视口与根画布共享同一份响应式源码');
  assert.match(mobile.html, /@media \(max-width:760px\)/);
  // 产品页：默认 + long 两个状态页
  const product = frame('lp-product');
  assert.ok(product.states && Object.hasOwn(product.states, 'long'));
  const std = frame('lp-product').html, long = product.states!.long;
  assert.ok(std.includes('墨线 M1') && std.includes('¥ 168,000') && std.includes('REACH 1300 mm'));
  assert.ok(long.includes('墨线 M1-L') && long.includes('¥ 189,000') && long.includes('REACH 1800 mm'));
  assert.ok(!std.includes('REACH 1800 mm') && !long.includes('¥ 168,000'));
  for (const html of [std, long]) {
    for (const id of ['lp-model-std', 'lp-model-long', 'lp-product-book', 'lp-product-home']) assert.ok(idsIn(normalizeHtml(html)).includes(id), `产品状态页缺少 ${id}`);
  }
  const snap = snapshot(p);
  const screen = snap.screens.find(s => s.id === 'lp-product')!;
  assert.deepEqual(Object.keys(screen.pages).sort(), ['', 'long']);
  assert.ok(screen.pages.long.safe.includes('墨线 M1-L') && screen.pages[''].safe.includes('墨线 M1'));
  assert.equal(screen.state, undefined);
});

test('两个以上命名流程，流程说明不暴露内部 ID', () => {
  assert.ok(p.flows.length >= 2);
  assert.equal(new Set(p.flows.map(f => f.name)).size, p.flows.length);
  for (const f of p.flows) {
    assert.ok(framesOf(p).some(x => x.id === f.start), `${f.id} 启动画布不存在`);
    assert.ok(['desktop', 'phone', 'tablet', 'android', 'frame'].includes(f.device || 'frame'));
    assert.ok(f.description && f.description.length >= 8);
    assert.doesNotMatch(f.description, /lp-|lead\.|data-ds|when|invalid/, '流程说明应是面向用户的中文描述');
  }
  assert.ok(p.flows.some(f => f.device === 'desktop') && p.flows.some(f => f.device === 'phone'));
});

test('关键路径 lp-start 是实质主流程入口（真实组件实例）', () => {
  const start = p.links.find(l => l.elementId === 'lp-start');
  assert.ok(start, '缺少 lp-start 交互');
  assert.deepEqual([start!.id, start!.from, start!.trigger, start!.action, start!.to], ['lp-l-start', 'lp-home', 'click', 'navigate', 'lp-book']);
  assert.ok(idsIn(norm('lp-home')).includes('lp-start'));
  const placed = instanceAt(norm('lp-home'), 'lp-start');
  assert.equal(placed?.componentId, 'lp-cmp-button');
  assert.equal(instancesOf('lp-home').length, 4, '首页 4 个已放置按钮实例（首屏两枚 + 底部行动区两枚）');
  const submit = p.links.find(l => l.id === 'lp-l-submit')!;
  assert.deepEqual([submit.from, submit.trigger, submit.action, submit.to, submit.elementId], ['lp-book', 'click', 'navigate', 'lp-success', 'lp-book-submit']);
  const enter = p.links.find(l => l.id === 'lp-l-enter')!;
  assert.deepEqual([enter.trigger, enter.elementId, enter.targetElement, enter.action, enter.to], ['key', 'lp-book-form', 'Enter', 'navigate', 'lp-success']);
  for (const id of ['lp-l-err-name', 'lp-l-err-phone']) {
    const l = p.links.find(x => x.id === id)!;
    const { when, value } = JSON.parse(l.value!);
    assert.equal(when, id === 'lp-l-err-name' ? '!trimmed(lead.name)' : '!trimmed(lead.phone)');
    assert.equal(value, 'invalid = true');
  }
  assert.equal(p.links.find(l => l.id === 'lp-l-done-back')?.action, 'back');
});
function instancesOf(frameId: string) {
  return listElements(norm(frameId)).filter(e => e.attrs['data-ds-component']);
}

test('引擎走查：空提交 → 错误条 → 补全 → 成功 → 返回修改 → 再次提交', () => {
  const api = engine(snapshot(p));
  const run = api.start('lp-flow-tour');
  assert.equal(run.current(), 'lp-home');
  const click = (ids: string[]) => ({ trigger: 'click', ids });
  const submit = click(['lp-book-submit', 'lp-book-form']);
  // lp-start → 表单
  assert.equal(run.dispatch(click(['lp-start', 'lp-hero-actions'])).visual?.to, 'lp-book');
  assert.equal(run.current(), 'lp-book');
  // 空提交：invalid=true，停留表单
  let r = run.dispatch(submit);
  assert.equal(r.visual, undefined);
  assert.equal(r.changed, true);
  assert.equal(run.current(), 'lp-book');
  assert.equal(run.context().invalid, true);
  // 只填姓名：错误清空；再提交因缺电话仍被拦截
  assert.equal(run.dispatch({ trigger: 'input', ids: ['lp-field-name'], binding: 'lead.name', value: '陈工' }).changed, true);
  assert.equal(run.context('lp-book').invalid, false);
  r = run.dispatch(submit);
  assert.equal(r.visual, undefined);
  assert.equal(run.context('lp-book').invalid, true);
  // 补电话与时段、机型（真实输入路径）
  run.dispatch({ trigger: 'input', ids: ['lp-field-phone'], binding: 'lead.phone', value: '13800001234' });
  run.dispatch({ trigger: 'input', ids: ['lp-field-company'], binding: 'lead.company', value: '苏州明启精密' });
  run.dispatch({ trigger: 'input', ids: ['lp-field-note'], binding: 'lead.note', value: '3C 装配上下料' });
  run.dispatch({ trigger: 'input', ids: ['lp-field-interest'], binding: 'lead.interest', value: 'M1-L 长臂版' });
  run.dispatch(click(['lp-slot-thu', 'lp-slot-row']));
  assert.deepEqual(run.context('lp-book').lead, { name: '陈工', company: '苏州明启精密', phone: '13800001234', interest: 'M1-L 长臂版', slot: '周四 14:00', note: '3C 装配上下料', consent: false });
  // 有效提交 → 回执页；回执页读取 lead.*
  r = run.dispatch(submit);
  assert.equal(r.visual?.to, 'lp-success');
  assert.equal(run.current(), 'lp-success');
  assert.deepEqual(run.context('lp-success').lead, run.context('lp-book').lead);
  // 返回修改预约（back）→ 表单数据保留 → 再次提交（键盘 Enter 链路）
  assert.ok(run.apply(p.links.find(l => l.id === 'lp-l-done-back')!, click(['lp-success-back'])));
  assert.equal(run.current(), 'lp-book');
  assert.equal(leadOf(run, 'lp-book').name, '陈工');
  r = run.dispatch({ trigger: 'key', ids: ['lp-field-phone', 'lp-book-form'], key: 'Enter', value: '13800001234' });
  assert.equal(r.visual?.to, 'lp-success');
  assert.equal(run.current(), 'lp-success');
  // 返回首页
  assert.ok(run.apply(p.links.find(l => l.id === 'lp-l-done-home')!, click(['lp-success-home'])));
  assert.equal(run.current(), 'lp-home');
  // 重新开始：数据回到初始值
  const fresh = api.start('lp-flow-direct');
  assert.equal(fresh.current(), 'lp-book');
  assert.equal(leadOf(fresh, 'lp-book').name, '');
  assert.equal(fresh.context().invalid, false);
  fresh.dispatch(submit);
  assert.equal(fresh.context('lp-book').invalid, true, '空提交应显示错误');
  fresh.dispatch({ trigger: 'input', ids: ['lp-field-name'], binding: 'lead.name', value: '赵工' });
  fresh.dispatch({ trigger: 'input', ids: ['lp-field-phone'], binding: 'lead.phone', value: '4008200196' });
  assert.equal(to(fresh.dispatch(submit)), 'lp-success');
  assert.equal(leadOf(fresh, 'lp-success').name, '赵工');
  assert.equal(leadOf(fresh, 'lp-success').interest, 'M1 标准版');
});

test('产品状态切换与返回动作（引擎）', () => {
  const api = engine(snapshot(p));
  const run = api.start('lp-flow-tour');
  run.dispatch({ trigger: 'click', ids: ['lp-hero-product'] });
  assert.equal(run.current(), 'lp-product');
  assert.equal(run.states.get('lp-product'), '');
  run.dispatch({ trigger: 'click', ids: ['lp-model-long'] });
  assert.equal(run.states.get('lp-product'), 'long');
  run.dispatch({ trigger: 'click', ids: ['lp-model-std'] });
  assert.equal(run.states.get('lp-product'), '');
  run.dispatch({ trigger: 'click', ids: ['lp-product-book'] });
  assert.equal(run.current(), 'lp-book');
  // 表单页「返回首页」是显式跳转；引擎的「返回」动作回到上一张画布
  assert.ok(run.apply(p.links.find(l => l.id === 'lp-l-book-back')!, { trigger: 'click', ids: ['lp-book-back'] }));
  assert.equal(run.current(), 'lp-home');
  assert.ok(run.apply({ id: 'probe-back', from: 'lp-home', to: '', trigger: 'click', action: 'back', transition: 'fade', duration: 0 }, { trigger: 'click', ids: [] }));
  assert.equal(run.current(), 'lp-book');
  // 不存在/断链的动作被忽略
  assert.equal(run.dispatch({ trigger: 'click', ids: ['lp-l-model-long'] }).visual, undefined);
  assert.equal(run.current(), 'lp-book');
});

test('真实可复用组件：变体可渲染、实例可定位、改主组件同步各页', () => {
  assert.deepEqual(p.components.map(c => c.id).sort(), ['lp-cmp-button', 'lp-cmp-metric', 'lp-cmp-tag']);
  for (const def of p.components) {
    assert.ok(def.library === '项目组件' && def.name && def.version === 1);
    for (const variant of ['', ...Object.keys(def.variants || {})]) {
      const html = renderInstance(def, { ...defaults(), variant });
      assert.ok(!/\{\{|\}\}/.test(html), `${def.id} 变体 ${variant || '默认'} 渲染后仍有占位`);
      assert.equal(instanceAt(html, listElements(html)[0].id)?.componentId, def.id);
    }
  }
  // 各页面已放置实例数量（首页 4、产品默认/长臂各 2、回执 2、规范板 8、关联手机页同首页）
  assert.equal(instancesOf('lp-home').length, 4);
  assert.equal(instancesOf('lp-product').length, 2);
  assert.equal(instancesOf('lp-success').length, 2);
  assert.equal(instancesOf('lp-spec').length, 8);
  assert.equal(instancesOf('lp-mobile').length, 4);
  const tag = instancesOf('lp-spec').filter(e => e.attrs['data-ds-component'] === 'lp-cmp-tag');
  assert.equal(tag.length, 2);
  assert.equal(JSON.parse(tag[1].attrs['data-ds-overrides'].replaceAll('&quot;', '"')).variant, '墨色');
  const disabled = instancesOf('lp-spec').filter(e => e.attrs.disabled !== undefined && e.attrs['data-ds-component'] === 'lp-cmp-button');
  assert.equal(disabled.length, 1, '规范板包含一个真实禁用态按钮实例');
  // 修改主组件：各画布默认页面的实例同步；状态页与关联视口由平台保留副本（见下方断言与测试报告）
  const draft: Project = structuredClone(p);
  const button = draft.components.find(c => c.id === 'lp-cmp-button')!;
  const originalHtml = button.html;
  saveMain(draft, { ...button, html: button.html.replace('{{label}}', '{{label}}·'), variants: { 幽灵: button.variants!.幽灵.replace('{{label}}', '{{label}}·') } });
  const after = (id: string) => framesOf(draft).find(f => f.id === id)!;
  assert.ok(after('lp-home').html.includes('预约演示·') && after('lp-home').html.includes('了解 M1 机器人·') && after('lp-home').html.includes('查看产品参数·'), '首页 4 个按钮实例同步主组件更新');
  assert.ok(after('lp-product').html.includes('预约演示·') && after('lp-product').html.includes('返回首页·'), '产品页默认实例同步更新');
  assert.ok(after('lp-success').html.includes('返回首页·') && after('lp-success').html.includes('返回修改预约·'), '回执页实例同步更新');
  assert.ok(after('lp-spec').html.includes('预约演示·') && after('lp-spec').html.includes('本周已约满·'), '规范板样例同步更新');
  // 平台现状：saveMain 只重写 frame.html，状态页（long）与关联视口（lp-mobile）保留各自副本，等待控制器同步或重新插入
  assert.ok(after('lp-product').states!.long.includes('data-ds-id="lp-product-book"') && !after('lp-product').states!.long.includes('预约演示·'));
  assert.ok(!after('lp-mobile').html.includes('预约演示·'));
  assert.ok(after('lp-home').html.includes('data-ds-id="lp-start"'), '同步后首页 lp-start 实例 ID 不变');
  assert.equal(instanceAt(normalizeHtml(after('lp-home').html), 'lp-start')?.componentId, 'lp-cmp-button');
  // 组件更新后交互入口仍然可用：lp-start 仍能进入预约表单，提交链路仍被校验拦截
  const updatedRun = engine(snapshot(draft)).start('lp-flow-tour');
  assert.equal(to(updatedRun.dispatch({ trigger: 'click', ids: ['lp-start'] })), 'lp-book');
  assert.equal(updatedRun.current(), 'lp-book');
  updatedRun.dispatch({ trigger: 'click', ids: ['lp-book-submit', 'lp-book-form'] });
  assert.equal(updatedRun.current(), 'lp-book');
  assert.equal(updatedRun.context('lp-book').invalid, true);
  assert.equal(draft.components.find(c => c.id === 'lp-cmp-button')!.version, 2);
  assert.equal(p.components.find(c => c.id === 'lp-cmp-button')!.html, originalHtml, '原始工程不被 saveMain 修改');
  // 其余组件未被破坏
  assert.equal(instancesOf('lp-spec').length, 8);
});

test('设计令牌：三层变量、主题面板与运行时注入', () => {
  const system = readSystem(p);
  assert.equal(system.active, '暖白 · 墨线');
  const vars = system.themes[0].variables;
  assert.deepEqual([...new Set(vars.map(v => v.layer))].sort(), ['基础', '组件', '语义'].sort());
  for (const layer of ['基础', '语义', '组件']) assert.ok(vars.filter(v => v.layer === layer).length >= 5, `${layer} 层变量过少`);
  assert.deepEqual(resolveVariables(vars), p.tokens);
  assert.equal(p.tokens.paper, '#F4F0E7');
  assert.equal(p.tokens.ink, '#14181C');
  assert.equal(p.tokens.accent, '#E8451C');
  assert.equal(p.tokens['accent-press'], '#B8320F');
  assert.equal(p.tokens.border, 'rgba(20,24,28,.14)');
  assert.equal(p.tokens['font-display'].includes('Bahnschrift'), true);
  assert.equal(p.tokens['font-mono'].includes('Consolas'), true);
  const home = 'lp-home';
  for (const token of ['--bg', '--ink', '--accent', '--accent-press', '--radius-l', '--font-display', '--font-mono', '--ease']) {
    assert.ok(frame(home).html.includes(`var(${token}`), `首页样式应使用 ${token}`);
  }
  // 页面内所有 var(--x) 要么是项目令牌，要么自带回退值
  for (const f of framesOf(p)) {
    for (const m of f.html.matchAll(/var\(--([\w-]+)/g)) {
      assert.ok(Object.hasOwn(p.tokens, m[1]) || f.html.includes(`var(--${m[1]},`), `${f.id} 使用了未定义的变量 --${m[1]}`);
    }
  }
  const safe = safeDocument(frame(home).html, p.tokens);
  assert.ok(safe.includes('--accent:#E8451C;') && safe.includes('--paper:#F4F0E7;'));
  assert.ok(safe.includes("default-src 'none'"));
  assert.ok(JSON.parse(JSON.stringify(p)).data.dsVariables.active === '暖白 · 墨线', '主题随工程持久化');
  // 设计规范文本
  for (const section of ['## 使命', '## 色彩', '## 字体与层级', '## 节奏、圆角与动效', '## 组件使用', '## 交互与可访问性', '## 演示数据', '## Do / Don']) {
    assert.ok(p.design.includes(section), `DESIGN 缺少章节 ${section}`);
  }
  assert.ok(p.design.includes('lp-cmp-button') && p.design.includes('prefers-reduced-motion') && p.design.includes('演示数据'));
});

test('素材：离线 base64 SVG、通过素材库校验并被页面引用', () => {
  assert.ok(p.assets.length >= 2);
  for (const a of p.assets) {
    assert.match(a.id, /^lp-/);
    assert.equal(a.kind, 'svg');
    assert.ok(a.data.startsWith('data:image/svg+xml;base64,'), '素材应为 data:image/svg+xml;base64');
    assert.ok(validImage(a.data), `${a.id} 未通过 validImage`);
  }
  const [mark, joint] = p.assets;
  assert.notEqual(mark.data, joint.data);
  const homeHtml = frame('lp-home').html, specHtml = frame('lp-spec').html;
  assert.ok(homeHtml.includes(`src="${mark.data}"`), '首页页脚实际引用品牌标记素材');
  assert.ok(specHtml.includes(mark.data) && specHtml.includes(joint.data), '规范板实际引用两张素材');
  const safeHome = safeDocument(homeHtml, p.tokens);
  assert.match(safeHome, /<img[^>]+src="data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+"/);
});

test('设计态可读：不依赖 data-ds-if/绑定 也有完整内容，提示与预览态隔离', () => {
  const book = frame('lp-book').html;
  // 错误条在设计态隐藏（hidden 属性），只在预览态由 data-ds-if="invalid" 控制显隐
  const alert = book.match(/<p class="alert"[^>]*>/)?.[0] || '';
  assert.ok(alert.includes(' hidden') && alert.includes('data-ds-if="invalid"'), '错误条静态隐藏并由 data-ds-if 控制');
  assert.ok(alert.indexOf(' hidden') < alert.indexOf('data-ds-if'), 'hidden 写在属性位置');
  // 三个时段里默认只显示第一个勾选；其余两个带 hidden
  const ons = [...book.matchAll(/<span class="chip-on"[^>]*>/g)].map(m => m[0]);
  assert.equal(ons.length, 3);
  assert.equal(ons.filter(x => x.includes(' hidden')).length, 2);
  assert.ok(!ons[0].includes(' hidden'));
  // 成功页回执：绑定元素带示例文本，回退元素默认 hidden
  const done = frame('lp-success').html;
  assert.ok(done.includes('<span data-ds-bind="lead.name">陈工</span>'));
  assert.ok(done.includes('<span data-ds-bind="lead.company">苏州明启精密（示例）</span>'));
  assert.ok(done.includes('<span data-ds-bind="lead.phone">138 0000 0000（示例）</span>'));
  assert.equal((done.match(/hidden data-ds-if=/g) || []).length, 4, '回执四个「未填写」回退默认隐藏');
  assert.ok(done.includes('data-ds-bind="lead.interest">M1 标准版<') && done.includes('data-ds-bind="lead.slot">周三 10:00<'));
  // 设计态（safeDocument，不执行绑定脚本）下首页标题、按钮文字、提示均完整
  for (const id of ['lp-home', 'lp-product', 'lp-book', 'lp-success', 'lp-spec']) {
    const doc = safeDocument(frame(id).html, p.tokens);
    const text = doc.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
    assert.ok(!/\{\{|\}\}/.test(text), `${id} 设计态可见文本存在原始占位`);
    assert.ok(!/undefined|NaN|\[object/.test(text), `${id} 设计态文本出现异常值`);
  }
  // 预览态默认值：lead 为空、invalid=false、时段默认周三、机型默认 M1 标准版
  assert.deepEqual(p.data.lead, { name: '', company: '', phone: '', interest: 'M1 标准版', slot: '周三 10:00', note: '', consent: false });
  assert.equal(p.data.invalid, false);
});

test('体量、确定性与独立性（≤ 180 KB）', () => {
  const json = JSON.stringify(p);
  const bytes = Buffer.byteLength(json, 'utf8');
  assert.ok(bytes <= 180_000, `工程 JSON ${bytes} 字节，应控制在约 180 KB 内`);
  for (const f of framesOf(p)) assert.ok(f.html.length <= 40_000, `${f.id} 单页体积 ${f.html.length}`);
  assert.equal(json, JSON.stringify(landingDemo()), 'landingDemo() 输出必须确定（ID 不随机）');
  const other = landingDemo();
  other.boards[0].frames[0].name = '改动';
  other.tokens.paper = '#000000';
  assert.equal(p.boards[0].frames[0].name, '01 首页 · 首屏', '每次调用返回独立副本');
  assert.equal(landingDemo().tokens.paper, '#F4F0E7');
  // 体积分布参考（便于后续维护）
  const report = framesOf(p).map(f => `${f.id}:${f.html.length}`).join(' ');
  assert.ok(count(json, '"id":"lp-') >= 60, `工程子对象数量参考 ${report}`);
});
