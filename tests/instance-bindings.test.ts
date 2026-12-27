import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeFrame, makeProject, type ComponentDef, type Project } from '../src/model';
import { listElements, patchElement } from '../src/document';
import { bootstrapSheet, catalog, kits } from '../src/components/catalog';
import { defaults, editInstance, instanceAt, insertInstance, saveMain } from '../src/components/instances';
import { globalLibrary, pack, unpack } from '../src/components/libraries';
import { COMPONENTS as MOBILE_COMPONENTS } from '../src/demos/mobile-kit';

function design(): Project {
  const p = makeProject('实例运行时语义');
  p.boards[0].frames.push({ ...makeFrame('画布', '<main data-ds-id="page"></main>'), id: 'page' });
  return p;
}
const frame = (p: Project) => p.boards[0].frames[0];
function element(html: string, id: string) {
  const found = listElements(html).find(e => e.id === id);
  assert.ok(found, `找不到元素 ${id}`);
  return found;
}

const bootstrapRoot = new URL('../node_modules/bootstrap/', import.meta.url);
const bootstrapVersion = JSON.parse(readFileSync(new URL('package.json', bootstrapRoot), 'utf8')).version as string;
const sheet = bootstrapSheet(
  readFileSync(new URL('dist/css/bootstrap.css', bootstrapRoot), 'utf8'),
  readFileSync(new URL('LICENSE', bootstrapRoot), 'utf8'),
  bootstrapVersion,
);
const controls = catalog(kits.find(k => k.id === 'bootstrap')!);
const control = (id: string) => {
  const def = controls.find(c => c.id === `kit-bootstrap-${id}`);
  assert.ok(def, `缺少内置 Bootstrap 组件 ${id}`);
  return def!;
};

test('编辑内置 Bootstrap 实例（参数/变体/禁用与恢复）保留外层 div 与内部 input/select 的运行时语义和原 ID', () => {
  const p = design();
  insertInstance(p, 'page', control('input'), defaults(), sheet, 'bs-input');
  insertInstance(p, 'page', control('select'), defaults(), sheet, 'bs-select');
  insertInstance(p, 'page', control('button'), defaults(), sheet, 'bs-button');
  const f = frame(p);
  const inputBefore = listElements(f.html).find(e => e.parentId === 'bs-input' && e.tag === 'input')!;
  const selectBefore = listElements(f.html).find(e => e.parentId === 'bs-select' && e.tag === 'select')!;
  const buttonBefore = listElements(f.html).find(e => e.parentId === 'bs-button' && e.tag === 'button')!;
  f.html = patchElement(f.html, 'bs-input', { attrs: { 'data-ds-name': '邮箱字段', 'data-ds-if': 'form.showEmail' } });
  f.html = patchElement(f.html, inputBefore.id, { attrs: { 'data-ds-bind': 'form.email', 'data-ds-name': '邮箱输入' } });
  f.html = patchElement(f.html, 'bs-select', { attrs: { 'data-ds-if': 'form.showWarehouse' } });
  f.html = patchElement(f.html, selectBefore.id, { attrs: { 'data-ds-bind': 'form.warehouse' } });
  f.html = patchElement(f.html, 'bs-button', { attrs: { 'data-ds-name': '提交按钮' } });
  f.html = patchElement(f.html, buttonBefore.id, { attrs: { 'data-ds-bind': 'form.submitLabel', 'data-ds-if': 'form.canSubmit' } });

  // 修改参数：外层 div 与后代 input 的运行时语义、元素 ID 都应沿用。
  editInstance(p, 'page', 'bs-input', { ...defaults(), values: { text: '邮箱地址' } }, sheet);
  const inputRoot = element(f.html, 'bs-input');
  const input = element(f.html, inputBefore.id);
  assert.equal(instanceAt(f.html, 'bs-input')?.componentId, 'kit-bootstrap-input');
  assert.equal(inputRoot.attrs['data-ds-name'], '邮箱字段');
  assert.equal(inputRoot.attrs['data-ds-if'], 'form.showEmail');
  assert.equal(input.attrs['data-ds-bind'], 'form.email');
  assert.equal(input.attrs['data-ds-name'], '邮箱输入');
  assert.equal(input.attrs.placeholder, '邮箱地址');

  editInstance(p, 'page', 'bs-select', { ...defaults(), values: { text: '华东一仓', slot: '华南二仓' } }, sheet);
  const selectRoot = element(f.html, 'bs-select');
  const select = element(f.html, selectBefore.id);
  assert.equal(selectRoot.attrs['data-ds-if'], 'form.showWarehouse');
  assert.equal(select.attrs['data-ds-bind'], 'form.warehouse');
  assert.ok(select.text.includes('华东一仓') && select.text.includes('华南二仓'));

  // 变体切换：替换内部根标签样式时仍沿用同位置同 tag 的语义与 ID。
  editInstance(p, 'page', 'bs-button', { ...defaults(), values: { text: '稍后处理' }, variant: '次要' }, sheet);
  const buttonRoot = element(f.html, 'bs-button');
  const button = element(f.html, buttonBefore.id);
  assert.equal(buttonRoot.attrs['data-ds-name'], '提交按钮');
  assert.match(button.attrs.class, /\bbtn-outline-primary\b/);
  assert.equal(button.attrs['data-ds-bind'], 'form.submitLabel');
  assert.equal(button.attrs['data-ds-if'], 'form.canSubmit');
  assert.equal(button.text, '稍后处理');

  // 禁用 → 恢复：禁用注入的非语义属性不反向复制，运行时语义继续保留。
  editInstance(p, 'page', 'bs-input', { ...defaults(), values: { text: '邮箱地址' }, state: '禁用' }, sheet);
  assert.equal(element(f.html, 'bs-input').attrs['aria-disabled'], 'true');
  assert.equal(element(f.html, inputBefore.id).attrs.disabled, '');
  assert.equal(element(f.html, inputBefore.id).attrs['data-ds-bind'], 'form.email');
  editInstance(p, 'page', 'bs-input', { ...defaults(), values: { text: '邮箱地址' }, state: '默认' }, sheet);
  const restoredRoot = element(f.html, 'bs-input');
  const restoredInput = element(f.html, inputBefore.id);
  assert.equal(restoredRoot.id, 'bs-input');
  assert.equal(restoredRoot.attrs['aria-disabled'], undefined);
  assert.equal(restoredRoot.attrs.inert, undefined);
  assert.equal(restoredRoot.attrs.style, undefined);
  assert.equal(restoredRoot.attrs['data-ds-name'], '邮箱字段');
  assert.equal(restoredRoot.attrs['data-ds-if'], 'form.showEmail');
  assert.equal(restoredInput.id, inputBefore.id);
  assert.equal(restoredInput.attrs.disabled, undefined);
  assert.equal(restoredInput.attrs['data-ds-bind'], 'form.email');
  assert.equal(restoredInput.attrs['data-ds-name'], '邮箱输入');
});

test('主组件明确声明的 data-ds-* 新语义优先于原实例附加语义（editInstance 与 saveMain）', () => {
  const p = design();
  const ticket = MOBILE_COMPONENTS.find(c => c.id === 'mb-c-ticket')!;
  const event = MOBILE_COMPONENTS.find(c => c.id === 'mb-c-event')!;
  insertInstance(p, 'page', ticket, defaults(), '', 'ticket');
  insertInstance(p, 'page', event, defaults(), '', 'event');
  const f = frame(p);
  const dateBefore = listElements(f.html).find(e => e.attrs['data-ds-bind'] === 'order.slotLabel')!;
  const heartBefore = listElements(f.html).find(e => e.attrs['data-ds-if'] === 'fav.on')!;
  f.html = patchElement(f.html, 'ticket', { attrs: { 'data-ds-name': '页面票根', 'data-ds-if': 'ticket.show' } });
  f.html = patchElement(f.html, dateBefore.id, { attrs: { 'data-ds-name': '页面日期', 'data-ds-bind': 'page.staleDate' } });
  f.html = patchElement(f.html, 'event', { attrs: { 'data-ds-name': '页面活动行' } });
  f.html = patchElement(f.html, heartBefore.id, { attrs: { 'data-ds-name': '页面收藏', 'data-ds-if': 'page.staleHeart' } });

  editInstance(p, 'page', 'ticket', { ...defaults(), values: { dateBind: 'order.newDate', qty: '3' } }, '');
  editInstance(p, 'page', 'event', { ...defaults(), values: { onIf: 'fav.event' } }, '');
  const ticketRoot = element(f.html, 'ticket');
  const date = element(f.html, dateBefore.id);
  const heart = element(f.html, heartBefore.id);
  assert.equal(ticketRoot.attrs['data-ds-name'], '页面票根');
  assert.equal(ticketRoot.attrs['data-ds-if'], 'ticket.show');
  assert.equal(date.attrs['data-ds-bind'], 'order.newDate', '主组件模板的新绑定优先于实例原值');
  assert.equal(date.attrs['data-ds-name'], '页面日期');
  assert.equal(heart.attrs['data-ds-if'], 'fav.event', '主组件模板的新条件优先于实例原值');
  assert.equal(heart.attrs['data-ds-name'], '页面收藏');

  // saveMain：模板新声明的语义覆盖原实例，模板未声明的原语义继续沿用。
  const currentTicket = p.components.find(c => c.id === ticket.id)!;
  const updatedHtml = currentTicket.html!
    .replace('data-ds-id="mb-cticket"', 'data-ds-id="mb-cticket" data-ds-name="主组件票根"')
    .replace('data-ds-bind="{{dateBind}}"', 'data-ds-bind="component.date"');
  saveMain(p, { ...currentTicket, version: currentTicket.version, html: updatedHtml });
  const afterRoot = element(f.html, 'ticket');
  const afterDate = element(f.html, dateBefore.id);
  assert.equal(afterRoot.attrs['data-ds-id'], 'ticket');
  assert.equal(afterRoot.attrs['data-ds-name'], '主组件票根', '主组件新声明的名称优先');
  assert.equal(afterRoot.attrs['data-ds-if'], 'ticket.show', '主组件未声明的原条件沿用');
  assert.equal(afterDate.attrs['data-ds-id'], dateBefore.id);
  assert.equal(afterDate.attrs['data-ds-bind'], 'component.date', '主组件新声明的绑定优先');
  assert.equal(afterDate.attrs['data-ds-name'], '页面日期', '主组件未声明的名称沿用');
  assert.match(afterDate.text, /周六 19:30/);
});

test('saveMain 更新主组件结构时保留页面附加在 Bootstrap 后代 input 的绑定与原 ID', () => {
  const p = design();
  insertInstance(p, 'page', control('input'), defaults(), sheet, 'bs-field');
  const f = frame(p);
  const innerBefore = listElements(f.html).find(e => e.parentId === 'bs-field' && e.tag === 'input')!;
  f.html = patchElement(f.html, 'bs-field', { attrs: { 'data-ds-name': '字段', 'data-ds-if': 'form.show' } });
  f.html = patchElement(f.html, innerBefore.id, { attrs: { 'data-ds-bind': 'form.value', 'data-ds-name': '输入' } });
  const def = p.components.find(c => c.id === 'kit-bootstrap-input')!;
  saveMain(p, { ...def, version: def.version, html: def.html.replace('class="form-control"', 'class="form-control shadow-sm"') });
  const root = element(f.html, 'bs-field');
  const inner = element(f.html, innerBefore.id);
  assert.match(inner.attrs.class, /\bshadow-sm\b/);
  assert.equal(root.attrs['data-ds-name'], '字段');
  assert.equal(root.attrs['data-ds-if'], 'form.show');
  assert.equal(inner.attrs['data-ds-bind'], 'form.value');
  assert.equal(inner.attrs['data-ds-name'], '输入');
  assert.equal(inner.id, innerBefore.id);
});

test('继承仅限 data-ds-bind/data-ds-if/data-ds-name，不复制任意属性、事件或样式', () => {
  const p = design();
  insertInstance(p, 'page', control('input'), defaults(), sheet, 'bs-clean');
  const f = frame(p);
  const innerBefore = listElements(f.html).find(e => e.parentId === 'bs-clean' && e.tag === 'input')!;
  f.html = patchElement(f.html, 'bs-clean', {
    attrs: { 'data-ds-name': '保留字段名', 'data-custom': 'outer', onclick: 'void 0', style: 'margin:99px' },
  });
  f.html = patchElement(f.html, innerBefore.id, {
    attrs: { 'data-ds-bind': 'form.clean', 'data-ds-name': '保留输入名', 'data-custom': 'inner', onclick: 'void 0', style: 'color:red' },
  });
  editInstance(p, 'page', 'bs-clean', { ...defaults(), values: { text: '新提示' } }, sheet);
  const root = element(f.html, 'bs-clean');
  const inner = element(f.html, innerBefore.id);
  assert.equal(root.attrs['data-ds-name'], '保留字段名');
  assert.equal(root.attrs['data-custom'], undefined);
  assert.equal(root.attrs.onclick, undefined);
  assert.equal(root.attrs.style, undefined);
  assert.equal(inner.attrs['data-ds-bind'], 'form.clean');
  assert.equal(inner.attrs['data-ds-name'], '保留输入名');
  assert.equal(inner.attrs['data-custom'], undefined);
  assert.equal(inner.attrs.onclick, undefined);
  assert.equal(inner.attrs.style, undefined);
});

test('嵌套实例按同位置同 tag 继承后代绑定，并在 editInstance 与 saveMain 后保持', () => {
  const p = design();
  const child = control('input');
  saveMain(p, child);
  const parent: ComponentDef = {
    id: 'wrap-field', name: '封装字段', library: '项目组件', version: 1,
    props: { title: '联系方式' },
    html: '<section data-ds-id="wrap"><b>{{title}}</b><ds-use component="kit-bootstrap-input"></ds-use></section>',
  };
  saveMain(p, parent);
  insertInstance(p, 'page', parent, defaults(), sheet, 'wrap');
  const f = frame(p);
  const nestedBefore = listElements(f.html).find(e => e.attrs['data-ds-component'] === child.id)!;
  const innerBefore = listElements(f.html).find(e => e.tag === 'input')!;
  f.html = patchElement(f.html, 'wrap', { attrs: { 'data-ds-name': '封装实例' } });
  f.html = patchElement(f.html, nestedBefore.id, { attrs: { 'data-ds-name': '内嵌输入', 'data-ds-if': 'contact.show' } });
  f.html = patchElement(f.html, innerBefore.id, { attrs: { 'data-ds-bind': 'contact.value', 'data-ds-name': '联系方式' } });

  editInstance(p, 'page', 'wrap', { ...defaults(), values: { title: '联系人' } }, sheet);
  assert.equal(element(f.html, 'wrap').attrs['data-ds-name'], '封装实例');
  assert.equal(element(f.html, nestedBefore.id).attrs['data-ds-component'], child.id);
  assert.equal(element(f.html, nestedBefore.id).attrs['data-ds-name'], '内嵌输入');
  assert.equal(element(f.html, nestedBefore.id).attrs['data-ds-if'], 'contact.show');
  assert.equal(element(f.html, innerBefore.id).attrs['data-ds-bind'], 'contact.value');
  assert.equal(element(f.html, innerBefore.id).attrs['data-ds-name'], '联系方式');
  assert.match(element(f.html, 'wrap').text, /联系人/);

  const current = p.components.find(c => c.id === parent.id)!;
  saveMain(p, { ...current, version: current.version, html: current.html!.replace('data-ds-id="wrap"', 'data-ds-id="wrap" data-version="2"') });
  assert.match(f.html, /data-version="2"/);
  assert.equal(element(f.html, 'wrap').attrs['data-ds-name'], '封装实例');
  assert.equal(element(f.html, nestedBefore.id).attrs['data-ds-name'], '内嵌输入');
  assert.equal(element(f.html, nestedBefore.id).attrs['data-ds-if'], 'contact.show');
  assert.equal(element(f.html, innerBefore.id).attrs['data-ds-bind'], 'contact.value');
  assert.equal(element(f.html, innerBefore.id).attrs['data-ds-name'], '联系方式');
});

test('全局组件库实例与 linkedTo 画布继续按原约定更新并保留运行时语义', () => {
  const source = makeProject('源工程');
  const builtin = structuredClone(control('input'));
  source.components.push(builtin);
  const target = design();
  unpack(target, pack(source, builtin.id));
  const globalDef = target.components.find(c => c.id === builtin.id)!;
  assert.equal(globalDef.library, globalLibrary);
  insertInstance(target, 'page', globalDef, defaults(), sheet, 'global-input');
  const f = frame(target);
  const innerBefore = listElements(f.html).find(e => e.parentId === 'global-input' && e.tag === 'input')!;
  f.html = patchElement(f.html, 'global-input', { attrs: { 'data-ds-name': '全局字段', 'data-ds-if': 'global.show' } });
  f.html = patchElement(f.html, innerBefore.id, { attrs: { 'data-ds-bind': 'global.value' } });
  const sourceHtml = f.html;
  target.boards[0].frames.push({ ...f, id: 'mirror', name: '联动视口', linkedTo: 'page' });
  const mirrorBefore = target.boards[0].frames[1].html;
  assert.equal(mirrorBefore, sourceHtml);
  editInstance(target, 'page', 'global-input', { ...defaults(), values: { text: '全局提示' } }, sheet);
  assert.equal(element(f.html, 'global-input').attrs['data-ds-name'], '全局字段');
  assert.equal(element(f.html, innerBefore.id).attrs['data-ds-bind'], 'global.value');
  const current = target.components.find(c => c.id === builtin.id)!;
  assert.equal(current.library, globalLibrary);
  saveMain(target, { ...current, version: current.version, html: current.html.replace('class="form-control"', 'class="form-control is-valid"') });
  const updated = target.components.find(c => c.id === builtin.id)!;
  assert.equal(updated.library, globalLibrary);
  assert.equal(element(f.html, 'global-input').attrs['data-ds-name'], '全局字段');
  assert.equal(element(f.html, 'global-input').attrs['data-ds-if'], 'global.show');
  assert.equal(element(f.html, innerBefore.id).attrs['data-ds-bind'], 'global.value');
  assert.match(element(f.html, innerBefore.id).attrs.class, /\bis-valid\b/);
  const mirror = target.boards[0].frames[1];
  assert.equal(mirror.linkedTo, 'page');
  assert.equal(mirror.html, mirrorBefore, 'linkedTo 副本仍由控制器同步，saveMain 不重写');
});
