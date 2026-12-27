import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { adminDemo } from '../src/demos/admin';
import { useAdminKits } from '../src/demos/admin-builtins';
import { kit, registerKits } from '../src/demos/kit';
import { catalog, kits } from '../src/components/catalog';
import { decodeInstance, renderInstance } from '../src/components/instances';
import { validateProject } from '../src/core';
import { listElements, validateHtml } from '../src/document';
import { framesOf, type Frame, type Project } from '../src/model';
import { standalonePrototype } from '../src/prototype/export';

const build = () => {
  const p = adminDemo();
  useAdminKits(p);
  registerKits(p);
  return validateProject(p);
};
const frameOf = (p: Project, id: string): Frame => framesOf(p).find(frame => frame.id === id)!;
const docsOf = (frame: Frame): [string, string][] => [
  [frame.id, frame.html],
  ...Object.entries(frame.states ?? {}).map(([key, html]) => [`${frame.id}#${key}`, html] as [string, string]),
];
const allDocs = (p: Project): [string, string][] => framesOf(p).flatMap(docsOf);
const definitions = new Map(kits.flatMap(catalog).map(def => [def.id, def]));
const original = adminDemo();

/** 比较 catalog 重渲染结果时忽略实例 ID 与业务绑定属性。 */
const canonical = (html: string): string => html
  .replace(/\sdata-ds-id="[^"]*"/g, '')
  .replace(/\sdata-ds-bind="[^"]*"/g, '')
  .replace(/\svalue="[^"]*"/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const launch = async () => {
  const executablePath = [chromium.executablePath(), 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x => x && existsSync(x));
  return chromium.launch({ executablePath });
};

test('ADMIN-KITS 三套内置库真实落位到中台业务页，每库至少两种控件且保留原文与默认主变体', () => {
  const p = build();
  const frames = new Map(framesOf(p).map(frame => [frame.id, frame]));
  const pages = new Map<string, Set<string>>();
  const kinds = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, key: string, value: string) => {
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(value);
  };

  for (const [name, html] of allDocs(p)) {
    const els = listElements(html);
    for (const el of els) {
      const component = el.attrs['data-ds-component'];
      if (!component?.startsWith('kit-')) continue;
      const def = definitions.get(component);
      assert.ok(def, `${name} ${el.id} 使用了不存在于 catalog 的组件 ${component}`);
      const match = /^kit-(antd|element|bootstrap)-([a-z]+)$/.exec(component);
      assert.ok(match, `未知内置库标识 ${component}`);
      const [, library, kind] = match;
      add(pages, library, name.split('#')[0]);
      add(kinds, library, kind);

      const instance = decodeInstance(el.attrs['data-ds-overrides']);
      assert.equal(el.attrs['data-ds-overrides'] !== undefined, true, `${name} ${el.id} 缺少实例参数`);
      const actual = html.slice(el.start, el.end);
      const expected = renderInstance(def, instance, [], el.id);
      assert.equal(canonical(actual), canonical(expected), `${name} ${el.id} 不是真实 renderInstance 结果`);
      if (library === 'bootstrap') {
        assert.equal(el.tag, 'div', `${name} ${el.id}：Bootstrap 外层应为 div`);
        assert.ok(Object.hasOwn(el.attrs, 'data-ds-bs'), `${name} ${el.id} 缺少 data-ds-bs 作用域`);
        assert.match(actual, /class="(?:btn|form-control)\b/, `${name} ${el.id} 未使用官方 Bootstrap 类`);
      }
    }
  }

  for (const library of ['antd', 'element', 'bootstrap']) {
    assert.ok((pages.get(library)?.size ?? 0) >= 3, `${library} 应真正用于至少 3 张业务页：${[...(pages.get(library) ?? [])].join(',')}`);
    assert.ok((kinds.get(library)?.size ?? 0) >= 2, `${library} 至少需要 2 种控件：${[...(kinds.get(library) ?? [])].join(',')}`);
    assert.ok(kinds.get(library)!.has('button') && kinds.get(library)!.has('input'), `${library} 控件类型`);
  }
  for (const id of ['ad-f-overview', 'ad-f-orders', 'ad-f-ship', 'ad-f-result', 'ad-f-exception']) {
    const used = [...pages.values()].some(set => set.has(id));
    assert.ok(used, `${id} 应使用内置库控件`);
  }

  // 总览主入口：ad-start 必须为 kit-antd-button 原主变体，原文不变，深色 hero 保留深靛对比。
  const overview = frames.get('ad-f-overview')!;
  const overviewEls = listElements(overview.html);
  const start = overviewEls.find(el => el.id === 'ad-start')!;
  assert.equal(start.tag, 'button');
  assert.equal(start.attrs['data-ds-component'], 'kit-antd-button');
  assert.equal(start.text, '处理待审核订单');
  const startInstance = decodeInstance(start.attrs['data-ds-overrides']);
  assert.equal(startInstance.variant, '', 'ad-start 应为默认主变体');
  assert.equal(startInstance.state, '默认');
  assert.deepEqual(startInstance.values, { text: '处理待审核订单' });
  assert.equal(overviewEls.find(el => el.id)!.id, 'ad-start', '首画布首个 data-ds-id 仍为 ad-start');
  assert.match(overview.html, /<section class="hero" style="--button-bg:#312e81">/);
  const primary = kit('kit-antd-button', 'ad-start', { text: '处理待审核订单' });
  const secondary = kit('kit-antd-button', 'ad-start', { text: '处理待审核订单' }, '次要');
  assert.match(primary, /background:var\(--button-bg,var\(--primary,#1677ff\)\)/);
  assert.doesNotMatch(primary, /background:white/);
  assert.match(secondary, /background:white;color:var\(--primary,#1677ff\);border:1px solid var\(--primary,#1677ff\)/);

  // 总览侧栏直达教学画布入口 ad-learn，保留 ad-nav-system。
  for (const html of [overview.html, overview.states!['搜索']]) {
    const learn = listElements(html).find(el => el.id === 'ad-learn')!;
    assert.equal(learn.tag, 'button');
    assert.match(learn.text, /教学画布/);
    const nav = html.slice(html.indexOf('<div class="nav">'), html.indexOf('<div class="who">'));
    assert.ok(nav.includes('data-ds-id="ad-nav-system"'));
    assert.ok(nav.includes('data-ds-id="ad-learn"'));
    assert.ok(nav.indexOf('data-ds-id="ad-nav-system"') < nav.indexOf('data-ds-id="ad-learn"'));
  }
  const learnLinks = p.links.filter(link => link.from === 'ad-f-overview' && link.elementId === 'ad-learn');
  assert.equal(learnLinks.length, 1);
  assert.equal(learnLinks[0].to, 'ad-kit-a');
  assert.equal(learnLinks[0].action, 'navigate');
  assert.match(learnLinks[0].id, /^ad-l-\d+$/);
  assert.ok(p.flows.some(flow => flow.id === 'ad-flow-spec' && flow.start === 'ad-f-components'));

  // 订单操作：行内按钮来自 Element Plus，顶部返回来自 Bootstrap 官方按钮。
  const beforeOrders = frameOf(original, 'ad-f-orders');
  const orderLabels = new Map([beforeOrders.html, ...Object.values(beforeOrders.states ?? {})]
    .flatMap(html => listElements(html).filter(el => /^ad-o-\d+$/.test(el.id)).map(el => [el.id, el.text] as const)));
  const orders = frames.get('ad-f-orders')!;
  for (const [name, html] of docsOf(orders)) {
    const rows = listElements(html).filter(el => /^ad-o-\d+$/.test(el.id));
    assert.ok(rows.length > 0);
    for (const row of rows) {
      assert.equal(row.attrs['data-ds-component'], 'kit-element-button', `${name} ${row.id}`);
      assert.equal(row.text, orderLabels.get(row.id));
      assert.equal(decodeInstance(row.attrs['data-ds-overrides']).variant, '次要');
    }
    const back = listElements(html).find(el => el.id === 'ad-back-overview')!;
    assert.equal(back.attrs['data-ds-component'], 'kit-bootstrap-button');
    assert.equal(back.tag, 'div');
    assert.match(html, /class="btn btn-outline-primary"/);
    assert.match(html, />返回总览<\/button>/);
  }

  // 详情 / 异常 / 回执页的主操作与次操作。
  const detail = listElements(frames.get('ad-f-detail')!.html);
  assert.equal(detail.find(el => el.id === 'ad-approve')!.attrs['data-ds-component'], 'kit-antd-button');
  assert.equal(detail.find(el => el.id === 'ad-approve')!.text, '审核通过并发货');
  assert.equal(detail.find(el => el.id === 'ad-detail-back')!.attrs['data-ds-component'], 'kit-element-button');
  const detailEx = listElements(frames.get('ad-f-detail-ex')!.html);
  assert.equal(detailEx.find(el => el.id === 'ad-resolve')!.attrs['data-ds-component'], 'kit-antd-button');
  assert.equal(detailEx.find(el => el.id === 'ad-resolve')!.text, '解除异常并发货');
  assert.equal(detailEx.find(el => el.id === 'ad-ex-orders')!.attrs['data-ds-component'], 'kit-bootstrap-button');
  const result = listElements(frames.get('ad-f-result')!.html);
  assert.equal(result.find(el => el.id === 'ad-result-orders')!.attrs['data-ds-component'], 'kit-antd-button');
  assert.equal(result.find(el => el.id === 'ad-result-ex')!.attrs['data-ds-component'], 'kit-bootstrap-button');
  assert.equal(listElements(frames.get('ad-f-exception')!.html).find(el => el.id === 'ad-ex-orders')!.attrs['data-ds-component'], 'kit-bootstrap-button');

  // 发货抽屉：三套库同时服务真实表单，绑定、占位与初始演示值完整保留。
  const ship = frames.get('ad-f-ship')!;
  const shipEls = listElements(ship.html);
  const byBind = (bind: string) => shipEls.find(el => el.tag === 'input' && el.attrs['data-ds-bind'] === bind)!;
  const receiver = byBind('page.form.receiver');
  assert.equal(receiver.attrs['data-ds-component'], 'kit-antd-input');
  assert.equal(receiver.attrs.placeholder, '请输入收货人姓名');
  assert.equal(receiver.attrs.value, '周岚');
  const phone = byBind('page.form.phone');
  assert.equal(phone.attrs['data-ds-component'], 'kit-element-input');
  assert.equal(phone.attrs.placeholder, '手机号');
  assert.equal(phone.attrs.value, '138 0013 2046');
  const tracking = byBind('page.form.tracking');
  assert.equal(tracking.attrs.placeholder, '如 SF1420381952');
  const trackRoot = shipEls.find(el => el.id === 'ad-k-tracking')!;
  assert.equal(trackRoot.tag, 'div');
  assert.equal(trackRoot.attrs['data-ds-component'], 'kit-bootstrap-input');
  assert.ok(Object.hasOwn(trackRoot.attrs, 'data-ds-bs'));
  assert.equal(tracking.parentId, 'ad-k-tracking');
  const receiverLabel = shipEls.find(el => el.id === 'ad-f-1')!;
  assert.equal(receiverLabel.tag, 'label');
  assert.equal(receiverLabel.attrs.class, undefined, '发货字段需脱离 fld 后代选择器覆盖');
  assert.equal(receiverLabel.attrs['data-ds-component'], 'ad-comp-field');
  assert.match(ship.html.slice(receiverLabel.start, receiverLabel.end), /收货人/);
  const cancel = shipEls.find(el => el.id === 'ad-ship-cancel')!;
  assert.equal(cancel.attrs['data-ds-component'], 'kit-antd-button');
  assert.equal(cancel.text, '取消');
  const submit = shipEls.find(el => el.id === 'ad-ship-submit')!;
  assert.equal(submit.attrs['data-ds-component'], 'kit-element-button');
  assert.equal(submit.text, '确认发货');
  // 原生业务控件保持不变：仓库、承运商选项与加急复选框。
  const carrier = shipEls.find(el => el.tag === 'select' && el.attrs['data-ds-bind'] === 'page.form.carrier')!;
  assert.equal((ship.html.slice(carrier.start, carrier.end).match(/<option\b/g) ?? []).length, 4);
  const wh = shipEls.find(el => el.tag === 'select' && el.attrs['data-ds-bind'] === 'page.form.wh')!;
  assert.equal((ship.html.slice(wh.start, wh.end).match(/<option\b/g) ?? []).length, 3);
  const express = shipEls.find(el => el.id === 'ad-express')!;
  assert.equal(express.tag, 'input');
  assert.equal(express.attrs.type, 'checkbox');
  assert.equal(express.attrs['data-ds-bind'], 'page.form.express');
});

test('ADMIN-KITS 保留既有 ID、状态、验证、搜索、数据绑定与页面 CSS，并写入内置库说明', () => {
  const before = adminDemo();
  const mid = adminDemo();
  useAdminKits(mid);
  assert.deepEqual(mid.tokens, before.tokens);
  assert.deepEqual(mid.data, before.data);
  assert.deepEqual(mid.flows, before.flows);
  assert.deepEqual(mid.components, before.components);
  for (const frame of framesOf(before)) assert.deepEqual(frameOf(mid, frame.id).libraries, frame.libraries);

  const p = build();
  assert.deepEqual(validateProject(p), p);
  const frames = new Map(framesOf(p).map(frame => [frame.id, frame]));
  for (const frame of framesOf(before)) {
    const after = frames.get(frame.id)!;
    assert.ok(after, frame.id);
    for (const key of ['name', 'x', 'y', 'width', 'height'] as const) assert.equal(after[key], frame[key], `${frame.id}.${key}`);
    assert.deepEqual(Object.keys(after.states ?? {}), Object.keys(frame.states ?? {}));
    const pairs = docsOf(frame).map(([name, html], index) => [name, html, docsOf(after)[index][1]] as const);
    for (const [name, oldHtml, newHtml] of pairs) {
      assert.deepEqual(validateHtml(newHtml), [], `${name} HTML 无效`);
      const markup = newHtml.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
      assert.doesNotMatch(markup, /\{\{|data-ds-repeat|<script|<link|https?:\/\//i);
      const style = /<style>[\s\S]*?<\/style>/.exec(oldHtml)![0];
      assert.ok(newHtml.includes(style), `${name} 原有页面 CSS 被改动`);
      const oldEls = listElements(oldHtml);
      const newEls = listElements(newHtml);
      const newIds = new Set(newEls.map(el => el.id).filter(Boolean));
      for (const el of oldEls) if (el.id) assert.ok(newIds.has(el.id), `${name} 丢失既有 ID ${el.id}`);
      assert.equal(new Set(newEls.map(el => el.id).filter(Boolean)).size, newEls.filter(el => el.id).length, `${name} ID 重复`);
      const binds = (els: ReturnType<typeof listElements>) => els.map(el => el.attrs['data-ds-bind']).filter(Boolean).sort();
      assert.deepEqual(binds(newEls), binds(oldEls), `${name} 数据绑定发生变化`);
      const bootstrap = newEls.some(el => (el.attrs['data-ds-component'] ?? '').startsWith('kit-bootstrap-'));
      assert.equal(newHtml.includes('data-ds-bs='), bootstrap);
      const sheet = newHtml.split('<style data-ds-bootstrap=').length - 1;
      assert.equal(sheet, bootstrap ? 1 : 0, `${name} Bootstrap 官方样式注入次数`);
      if (bootstrap) {
        assert.match(newHtml, /@scope \(\[data-ds-bs\]\)/);
        assert.match(newHtml, /The Bootstrap Authors/);
        const sheetCss = /<style data-ds-bootstrap="[^"]*">([\s\S]*?)<\/style>/.exec(newHtml)![1];
        assert.doesNotMatch(sheetCss, /<link\b|<script\b|url\(\s*['"]?https?:/i);
      }
      if (oldEls.some(el => el.id === 'ad-nav-system')) assert.ok(newHtml.includes('data-ds-id="ad-nav-system"'), `${name} 缺少 ad-nav-system`);
      if (frame.id !== 'ad-f-overview') assert.ok(!newHtml.includes('data-ds-id="ad-learn"'), `${name} 不应插入教学入口`);
    }
  }

  const overview = frameOf(p, 'ad-f-overview');
  const search = overview.states!['搜索'];
  assert.ok(Object.hasOwn(overview.states!, '搜索'));
  assert.equal(listElements(search).find(el => el.id === 'ad-q')?.tag, undefined, '搜索状态页本身没有 ad-q（使用 ad-q2）');
  assert.equal(listElements(search).find(el => el.id === 'ad-q2')!.tag, 'input');
  assert.equal(listElements(search).find(el => el.id === 'ad-q-reset-2')!.attrs['data-ds-component'], 'kit-antd-button');
  assert.equal(listElements(search).find(el => el.id === 'ad-all-orders')!.attrs['data-ds-component'], 'kit-element-button');
  assert.equal(listElements(overview.html).find(el => el.id === 'ad-q')!.tag, 'input');
  assert.equal(listElements(overview.html).find(el => el.id === 'ad-search')!.text, '搜索');
  assert.ok(overview.html.includes('data-ds-id="ad-hit-0"') === false, '命中列表只在搜索状态页');
  assert.ok(search.includes('data-ds-id="ad-hit-0"'));

  // 原有链接与流程完整保留，只新增 ad-learn → ad-kit-a 一条教学入口链接。
  for (const link of before.links) assert.ok(p.links.some(item => JSON.stringify(item) === JSON.stringify(link)), `链接变化 ${link.id}`);
  assert.equal(p.links.length, before.links.length + 1);
  assert.equal(new Set(p.links.map(link => link.id)).size, p.links.length);
  const learnLinks = p.links.filter(link => link.elementId === 'ad-learn');
  assert.equal(learnLinks.length, 1);
  assert.equal(learnLinks[0].to, 'ad-kit-a');
  assert.ok(p.flows.some(flow => flow.id === 'ad-flow-spec'));
  const shipLinks = p.links.filter(link => link.from === 'ad-f-ship');
  for (const id of ['ad-ship-submit', 'ad-ship-cancel', 'ad-close']) assert.ok(shipLinks.some(link => link.elementId === id), `发货链接缺失 ${id}`);
  assert.ok(shipLinks.some(link => link.elementId === 'ad-ship-submit' && (link.value ?? '').includes('page.form.ready')));

  // 组件注册：仅注册实际用到的 kit 定义，旧组件原样保留，可重复调用。
  const usedKits = new Set(allDocs(p).flatMap(([, html]) => listElements(html)
    .map(el => el.attrs['data-ds-component']).filter((value): value is string => !!value?.startsWith('kit-'))));
  const kitDefs = p.components.filter(def => def.id.startsWith('kit-'));
  assert.deepEqual(kitDefs.map(def => def.id).sort(), [...usedKits].sort());
  for (const def of kitDefs) assert.deepEqual(def, definitions.get(def.id));
  assert.deepEqual(p.components.slice(0, before.components.length), before.components);
  assert.deepEqual(p.libraries, ['Bootstrap', 'Ant Design', 'Element Plus', '项目组件']);
  assert.ok(frameOf(p, 'ad-f-overview').libraries!.includes('Ant Design'));
  assert.ok(frameOf(p, 'ad-f-ship').libraries!.includes('Bootstrap'));

  // p.design 解释三套库各承担哪些控件，并说明教学入口与原有规范入口。
  assert.ok(p.design.startsWith(before.design));
  const note = p.design.slice(before.design.length);
  for (const text of [
    'Ant Design', 'kit-antd-button', 'kit-antd-input', 'ad-start', '处理待审核订单', '--button-bg',
    'Element Plus', 'kit-element-button', 'kit-element-input', '确认发货',
    'Bootstrap 5', 'kit-bootstrap-button', 'kit-bootstrap-input', 'data-ds-bs', '自动注入',
    'ad-learn', 'ad-kit-a', 'ad-nav-system', 'ad-flow-spec',
  ]) assert.ok(note.includes(text), `p.design 缺少说明：${text}`);

  // 幂等：重复调用不追加链接、说明或改动 HTML。
  const snapshot = JSON.stringify(p);
  useAdminKits(p);
  registerKits(p);
  assert.equal(JSON.stringify(p), snapshot);
  const again = structuredClone(mid);
  useAdminKits(again);
  assert.deepEqual(again, mid);
});

test('ADMIN-KITS 浏览器实测：主/次变体、焦点、校验、绑定回写、Bootstrap 官方样式与原型跳转', async () => {
  const p = build();
  const frame = (id: string) => frameOf(p, id);
  const px = Object.fromEntries(Object.entries(p.tokens).map(([key, value]) => [`--${key}`, value])) as Record<string, string>;
  const withTokens = (html: string) => html.replace('</head>', `<style>:root{${Object.entries(px).map(([k, v]) => `${k}:${v};`).join('')}}</style></head>`);
  const browser = await launch();
  try {
    const raw = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // 默认主变体深靛对比；切换「次要」后白底 1px 描边。
    await raw.setContent(withTokens(frame('ad-f-overview').html));
    await raw.evaluate('window.__name = (f) => f');
    const primary = await raw.evaluate(() => {
      const el = document.querySelector<HTMLElement>('[data-ds-id="ad-start"]')!;
      const style = getComputedStyle(el);
      return { tag: el.tagName, component: el.dataset.dsComponent, text: el.textContent?.trim(), bg: style.backgroundColor, color: style.color };
    });
    assert.deepEqual(primary, { tag: 'BUTTON', component: 'kit-antd-button', text: '处理待审核订单', bg: 'rgb(49, 46, 129)', color: 'rgb(255, 255, 255)' });
    const secondary = await raw.evaluate((html) => {
      document.querySelector('[data-ds-id="ad-start"]')!.outerHTML = html;
      const el = document.querySelector<HTMLElement>('[data-ds-id="ad-start"]')!;
      const style = getComputedStyle(el);
      return { bg: style.backgroundColor, borderWidth: style.borderTopWidth, borderColor: style.borderTopColor, color: style.color };
    }, kit('kit-antd-button', 'ad-start', { text: '处理待审核订单' }, '次要'));
    assert.deepEqual(secondary, { bg: 'rgb(255, 255, 255)', borderWidth: '1px', borderColor: 'rgb(79, 70, 229)', color: 'rgb(79, 70, 229)' });

    // 发货抽屉：Bootstrap 官方表单样式生效，三个输入均保留可见键盘焦点。
    await raw.setViewportSize({ width: 480, height: 840 });
    await raw.setContent(withTokens(frame('ad-f-ship').html));
    await raw.evaluate('window.__name = (f) => f');
    await raw.waitForTimeout(120);
    const shipStyles = await raw.evaluate(() => {
      const info = (selector: string) => {
        const el = document.querySelector<HTMLElement>(selector)!;
        const style = getComputedStyle(el);
        return { height: style.height, fontSize: style.fontSize, borderRadius: style.borderRadius };
      };
      return {
        antd: info('input[data-ds-bind="page.form.receiver"]'),
        element: info('input[data-ds-bind="page.form.phone"]'),
        bootstrap: info('input[data-ds-bind="page.form.tracking"]'),
      };
    });
    assert.deepEqual(shipStyles.antd, { height: '32px', fontSize: '14px', borderRadius: '6px' });
    assert.deepEqual(shipStyles.element, { height: '32px', fontSize: '14px', borderRadius: '4px' });
    assert.deepEqual(shipStyles.bootstrap, { height: '38px', fontSize: '16px', borderRadius: '6px' });
    await raw.locator('input[data-ds-bind="page.form.receiver"]').focus();
    const focusAntd = await raw.evaluate(() => {
      const el = document.querySelector<HTMLElement>('input[data-ds-bind="page.form.receiver"]')!;
      return { focusVisible: el.matches(':focus-visible'), outline: getComputedStyle(el).outlineStyle, width: getComputedStyle(el).outlineWidth };
    });
    assert.deepEqual(focusAntd, { focusVisible: true, outline: 'solid', width: '2px' });
    await raw.locator('input[data-ds-bind="page.form.tracking"]').focus();
    await raw.locator('input[data-ds-bind="page.form.tracking"]').evaluate(async el => {
      await Promise.all(el.getAnimations().map(animation => animation.finished));
    });
    const focusBootstrap = await raw.evaluate(() => {
      const el = document.querySelector<HTMLElement>('input[data-ds-bind="page.form.tracking"]')!;
      const style = getComputedStyle(el);
      return { border: style.borderTopColor, shadow: style.boxShadow };
    });
    assert.equal(focusBootstrap.border, 'rgb(134, 183, 254)');
    assert.match(focusBootstrap.shadow, /rgba\(13, 110, 253, 0\.25\)/);
    await raw.close();

    // 原型端到端：主流程、抽屉校验与回写、搜索、异常台 Bootstrap 按钮跳转。
    const dir = mkdtempSync(join(tmpdir(), 'admin-builtins-'));
    const file = join(dir, 'prototype.html');
    writeFileSync(file, standalonePrototype(p));
    const page = await browser.newPage({ viewport: { width: 1640, height: 1120 } });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const frameLocator = (id: string) => page.frameLocator(`[data-testid="prototype-frame-${id}"]`);
    const ready = async (id: string) => {
      await page.locator(`iframe[data-testid="prototype-frame-${id}"]`).waitFor({ state: 'visible', timeout: 8000 });
      await frameLocator(id).locator('[data-ds-id]').first().waitFor({ timeout: 8000 });
      await page.waitForTimeout(200);
    };
    try {
      await page.goto('file:///' + file.split('\\').join('/'));
      await ready('ad-f-overview');
      const ov = frameLocator('ad-f-overview');
      const entry = ov.locator('[data-ds-id="ad-start"]');
      assert.equal(await entry.evaluate(el => el.tagName), 'BUTTON');
      assert.equal(await entry.getAttribute('data-ds-component'), 'kit-antd-button');
      assert.equal(((await entry.textContent()) ?? '').trim(), '处理待审核订单');
      await ov.locator('[data-ds-id="ad-learn"]').waitFor({ state: 'visible' });
      assert.match((await ov.locator('[data-ds-id="ad-learn"]').textContent()) ?? '', /教学画布/);

      await entry.click();
      await ready('ad-f-orders');
      const orders = frameLocator('ad-f-orders');
      assert.equal(await orders.locator('tbody tr').count(), 8);
      assert.equal(await orders.locator('[data-ds-id="ad-o-0"]').getAttribute('data-ds-component'), 'kit-element-button');
      assert.equal(((await orders.locator('[data-ds-id="ad-o-0"]').textContent()) ?? '').trim(), '审核');
      await orders.locator('[data-ds-id="ad-tab-ship"]').click();
      await page.waitForTimeout(540);
      await ready('ad-f-orders');
      assert.equal(await frameLocator('ad-f-orders').locator('tbody tr').count(), 2);
      await frameLocator('ad-f-orders').locator('[data-ds-id="ad-o-1"]').click();
      await ready('ad-f-ship');
      await page.waitForTimeout(320);
      const ship = frameLocator('ad-f-ship');
      assert.equal(await ship.locator('input[data-ds-bind="page.form.receiver"]').inputValue(), '周岚');
      assert.equal(await ship.locator('input[data-ds-bind="page.form.phone"]').inputValue(), '138 0013 2046');
      assert.equal(await ship.locator('input[data-ds-bind="page.form.tracking"]').getAttribute('placeholder'), '如 SF1420381952');
      assert.equal(await ship.locator('select[data-ds-bind="page.form.carrier"] option').count(), 4);
      await ship.locator('[data-ds-id="ad-ship-submit"]').click();
      await page.waitForTimeout(520);
      assert.ok(((await ship.locator('.fld-msg').textContent()) ?? '').includes('请填写运单号'));
      assert.equal(await page.locator('iframe[data-testid="prototype-frame-ad-f-ship"]').count(), 1, '空运单号不应离开抽屉');
      await ship.locator('input[data-ds-bind="page.form.tracking"]').fill('SF9000112233');
      await page.waitForTimeout(260);
      await ship.locator('[data-ds-id="ad-ship-submit"]').click();
      await ready('ad-f-result');
      await page.waitForTimeout(420);
      const resultText = (await frameLocator('ad-f-result').locator('.rmain').textContent()) ?? '';
      assert.ok(resultText.includes('SO-24816') && resultText.includes('SF9000112233') && resultText.includes('顺丰速运'), resultText);
      await frameLocator('ad-f-result').locator('[data-ds-id="ad-result-orders"]').click();
      await ready('ad-f-orders');

      // 异常工作台：Bootstrap 外层 div 上的 data-ds-id 仍可驱动真实跳转。
      await frameLocator('ad-f-orders').locator('[data-ds-id="ad-nav-exception"]').click();
      await ready('ad-f-exception');
      const exception = frameLocator('ad-f-exception');
      assert.equal(await exception.locator('tbody tr').count(), 4);
      const exOrders = exception.locator('[data-ds-id="ad-ex-orders"]');
      assert.equal(await exOrders.evaluate(el => el.tagName), 'DIV');
      assert.equal(await exOrders.getAttribute('data-ds-component'), 'kit-bootstrap-button');
      await exOrders.locator('button').click();
      await ready('ad-f-orders');

      // 搜索状态页：原有搜索与精确命中保持不变。
      await frameLocator('ad-f-orders').locator('[data-ds-id="ad-nav-overview"]').click();
      await ready('ad-f-overview');
      await frameLocator('ad-f-overview').locator('input[data-ds-id="ad-q"]').fill('SO-24814');
      await frameLocator('ad-f-overview').locator('input[data-ds-id="ad-q"]').press('Enter');
      await page.waitForTimeout(700);
      const hits = frameLocator('ad-f-overview').locator('.qrow:visible');
      assert.equal(await hits.count(), 1);
      assert.ok(((await hits.first().textContent()) ?? '').includes('南京栖霞食品'));
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
      rmSync(dir, { recursive: true, force: true });
    }
  } finally {
    await browser.close();
  }
});
