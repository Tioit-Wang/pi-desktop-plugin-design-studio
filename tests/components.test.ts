import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeProject, makeFrame, type ComponentDef } from '../src/model';
import { applyChange } from '../src/core';
import { listElements, normalizeHtml } from '../src/document';
import { safeDocument } from '../src/runtime/html';
import { bootstrapSheet, catalog, kits } from '../src/components/catalog';
import { changeLibraries, componentBoard, enabled, globalBundles, indexPublished, local, pack, publish, unpack } from '../src/components/libraries';
import { closure, defaults, editInstance, extractComponent, insertInstance, instanceAt, renderInstance, saveMain } from '../src/components/instances';
import { applyTheme, brandVariables, readSystem, resolveVariables } from '../src/design-system/tokens';

function sample() {
  const p = makeProject('测试');
  p.boards[0].frames.push({ ...makeFrame('首页',normalizeHtml('<main><h1 data-ds-id="hero">发现山野</h1></main>')),id:'home' });
  return p;
}
const def: ComponentDef = { id:'c', name:'按钮', library:local, html:'<button><span>{{text}}</span></button>',props:{ text:'接受' }, variants:{ 反向:'<button class="alt">{{text}}</button>' } };
const parent: ComponentDef = { id:'parent',name:'容器',library:local,html:'<article style="color:var(--ink)"><img src="data:image/png;base64,aA=="><ds-use component="c"></ds-use></article>' };
const copy = (text:string) => ({...defaults(),values:{ text }});

test('DS-32 无库提取与原位关联、同名冲突、继承/优先、停用不删除源码、生成组件画板', () => {
  const p = sample(), board = p.boards[0], f = board.frames[0];
  const c = extractComponent(f,'hero','标题',local);
  assert.equal(c.props!.text,'发现山野');
  assert.doesNotMatch(c.html,/data-ds-id/);
  saveMain(p,c);
  insertInstance(p,'home',c,defaults(),'','hero','hero');
  const html = f.html;
  assert.equal(instanceAt(html,'hero')?.componentId,c.id);
  assert.throws(() => saveMain(p,{...c,id:'different'}),/同名/);
  saveMain(p,{...c,id:'different',library:'另一个'});
  changeLibraries(p,board.id,f.id,'项目',[local,'另一个',local]);
  assert.deepEqual(enabled(p,board,f),[local,'另一个']);
  changeLibraries(p,board.id,f.id,'画板',['另一个']);
  changeLibraries(p,board.id,f.id,'画布',[]);
  assert.deepEqual(enabled(p,board,f),[]);
  changeLibraries(p,board.id,f.id,'画布');
  assert.deepEqual(enabled(p,board,f),['另一个']);
  assert.equal(f.html,html);
  assert.equal(componentBoard(p,[c.id],'').frames.length,1);
});

test('DS-32 发布快照跨项目使用，复制嵌套、素材、变量闭包且不覆盖已有变量', () => {
  const p = sample();
  p.tokens = { ink:'#123', unused:'#222' };
  p.assets.push({id:'pic',kind:'image',name:'素材',data:'data:image/png;base64,aA=='},{id:'other',kind:'image',name:'无关',data:'data:image/png;base64,Yg=='});
  saveMain(p,def); saveMain(p,parent);
  publish(p,parent.id); indexPublished(p);
  const next = sample();
  next.tokens.ink = '#abc';
  const bundle = globalBundles(next).find(b => b.root === parent.id)!;
  assert.deepEqual(bundle,pack(p,parent.id));
  unpack(next,bundle); unpack(next,bundle);
  assert.deepEqual(next.components.map(c => c.id),['c','parent']);
  assert.deepEqual(next.tokens,{ink:'#abc'});
  assert.deepEqual(next.assets.map(a => a.id),['pic']);
  insertInstance(next,'home',parent,defaults(),'');
  assert.match(next.boards[0].frames[0].html,/接受/);
  saveMain(next,{...next.components[0],props:{text:'下一步'}});
  assert.match(next.boards[0].frames[0].html,/下一步/);
  assert.equal(p.components[0].props!.text,'接受');
});

test('DS-33 真实 commit 同步各画布及关联视口，保留覆盖、元素 ID，断开只影响指定实例', () => {
  const p = sample(), f = p.boards[0].frames[0];
  p.boards[0].frames.push({...f,id:'mirror',linkedTo:'home'},{...f,id:'other'});
  const initial = applyChange(p,d => {
    saveMain(d,def);
    insertInstance(d,'home',def,copy('甲'),'','first');
    insertInstance(d,'home',def,copy('乙'),'','second');
    insertInstance(d,'other',def,defaults(),'','third');
  });
  const before = listElements(initial.boards[0].frames[0].html);
  const updated = applyChange(initial,d => saveMain(d,{...d.components[0],html:'<button class="accent"><span>{{text}}</span></button>',props:{text:'新默认'}}));
  const [home,mirror,other] = updated.boards[0].frames;
  assert.equal(home.html,mirror.html);
  assert.deepEqual(listElements(home.html).map(el => el.id),before.map(el => el.id));
  assert.equal((home.html.match(/class="accent"/g) ?? []).length,2);
  assert.match(home.html,/>甲</); assert.match(home.html,/>乙</); assert.match(other.html,/>新默认</);
  editInstance(updated,'home','first',null,'');
  editInstance(updated,'home','second',{...copy('更改'),variant:'反向',state:'禁用'},'');
  assert.match(home.html,/class="alt"[^>]*disabled/);
  assert.equal(instanceAt(home.html,'first'),undefined);
  saveMain(updated,{...updated.components[0],variants:{反向:'<button class="v3">{{text}}</button>'}});
  assert.match(home.html,/accent.*甲.*v3.*更改/);
  assert.throws(() => saveMain(updated,initial.components[0]),/已更新/);
});

test('DS-33 插槽转义、数值校验、防循环及缺失组件', () => {
  assert.doesNotMatch(renderInstance(def,copy('<img onerror="x">')),/<img/);
  assert.match(renderInstance({...def,html:'<a title="{{slot}}">{{slot}}</a>'},{...defaults(), values:{slot:'" onclick="bad'}}),/title="&quot; onclick=&quot;bad"/);
  assert.throws(() => renderInstance({...def,html:'<progress value="{{number}}"></progress>'},{...defaults(),values:{number:'NaN'}}),/数字/);
  assert.throws(() => closure([parent],parent.id),/缺少/);
  assert.throws(() => closure([parent,{...def,html:'<main><ds-use component="parent"></ds-use></main>'}],parent.id),/循环/);
});

test('DS-34 三层别名与回退、循环/非法反向、品牌切换保留原稿和其它变量、规范写入', () => {
  const p = sample(), original = p.boards[0].frames[0].html;
  p.tokens.space='8px';
  const base = readSystem(p).themes[0];
  const red = {name:'红色',variables:brandVariables(base.variables,'#f00')};
  const next = applyChange(p,d => { applyTheme(d,red); d.design='# 品牌'; });
  assert.equal(next.tokens['button-bg'],'#f00'); assert.equal(next.tokens.primary,'#f00');
  assert.equal(next.tokens.space,'8px'); assert.equal(next.design,'# 品牌');
  assert.equal(next.boards[0].frames[0].html,original);
  const sys = readSystem(next);
  assert.deepEqual(sys.themes[0].variables.find(v => v.key === 'primary')?.value,'{brand-500}');
  applyTheme(next,sys.themes.find(t => t.name === base.name)!);
  assert.deepEqual(next.tokens,{space:'8px'});
  assert.deepEqual(resolveVariables([{key:'x',layer:'组件',value:'var(--missing, 4px)'}]),{x:'4px'});
  assert.throws(() => resolveVariables([{key:'x',layer:'语义',value:'{x}'}]),/循环/);
  assert.throws(() => resolveVariables([...red.variables,{key:'x',layer:'基础',value:'{primary}'}]),/反向/);
  assert.throws(() => resolveVariables([{key:'x',layer:'语义',value:'{absent}'}]),/缺少/);
  assert.throws(() => resolveVariables([{key:'x',layer:'语义',value:'red;}' }]),/无效/);
});

test('DS-35 所有框架的真实可编辑控件、官方离线 CSS 版本、MIT、样式隔离和可交付 HTML', () => {
  const file = (path:string) => readFileSync(new URL(`../node_modules/bootstrap/${path}`,import.meta.url),'utf8');
  const version = JSON.parse(file('package.json')).version;
  const sheet = bootstrapSheet(file('dist/css/bootstrap.css'),file('LICENSE'),version);
  assert.throws(() => bootstrapSheet('',file('LICENSE'),version),/缺少/);
  assert.ok(sheet.includes(`Bootstrap v${version}`)); assert.match(sheet,/Permission is hereby granted/);
  assert.match(sheet,/@scope \(\[data-ds-bs\]\)/); assert.match(sheet,/--bs-btn-bg: #0d6efd/);
  const p = sample();
  const controls = kits.flatMap(catalog);
  assert.equal(new Set(controls.map(c => c.id)).size,82);
  for (const c of controls) {
    const rendered = renderInstance(c);
    assert.doesNotMatch(rendered,/\{\{|<script|https?:/);
    assert.ok(listElements(rendered).length);
    if (c.library === 'Bootstrap') insertInstance(p,'home',c,defaults(),sheet);
  }
  const source = safeDocument(p.boards[0].frames[0].html,p.tokens);
  assert.equal(source.match(/<style data-ds-bootstrap=/g)?.length,1);
  assert.match(source,/class="form-check-input"/); assert.match(source,/class="btn btn-primary"/);
  assert.match(source,/--bs-btn-bg: #0d6efd/); assert.doesNotMatch(source,/<link|<script/);
});

test('DS-32/33 按需提取页面静态规则，保留内部链接 ID，不复制不相关款式', () => {
  const p = sample(), f = p.boards[0].frames[0];
  f.html = '<style>.tag{color:var(--ink)}.unrelated{margin:15px}</style><section data-ds-id="block"><b class="tag" data-ds-id="label">标签</b></section>';
  const c = extractComponent(f,'block','标签',local);
  assert.match(c.html,/color:var\(--ink\)/);
  assert.doesNotMatch(c.html,/15px/);
  saveMain(p,c);
  insertInstance(p,'home',c,defaults(),'','block','block');
  assert.equal(instanceAt(f.html,'label')?.element.id,'block');
});
