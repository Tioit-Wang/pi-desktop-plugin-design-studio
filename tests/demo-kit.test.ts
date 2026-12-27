import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFrame, makeProject, type ComponentDef } from '../src/model';
import { listElements, normalizeHtml } from '../src/document';
import { bootstrapSheet, catalog, kits } from '../src/components/catalog';
import { kit, registerKits } from '../src/demos/kit';
import { BOOTSTRAP_SHEET } from '../src/demos/bootstrap.generated';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const all = kits.flatMap(catalog);
const byId = new Map(all.map(def => [def.id, def]));
const count = (html: string, needle: string) => html.split(needle).length - 1;
const page = (title: string, css: string, body: string) =>
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title><style>${css}</style></head><body>${body}</body></html>`;

test('demo kit 使用真实原定义与 renderInstance，固定根 ID、后代稳定且同页不重名', () => {
  const first = kit('kit-ios-segment', 'seg-a');
  const second = kit('kit-ios-segment', 'seg-a');
  assert.equal(first, second);
  assert.equal(normalizeHtml(first), first, '生成结果可直接进入画布规范化');

  const parsed = listElements(first);
  assert.equal(parsed[0].id, 'seg-a');
  assert.equal(parsed[0].attrs['data-ds-component'], 'kit-ios-segment');
  assert.ok(parsed.length > 1);
  assert.equal(new Set(parsed.map(el => el.id)).size, parsed.length);
  for (const el of parsed) assert.ok(el.id.startsWith('seg-a'), el.id);

  const other = kit('kit-ios-segment', 'seg-b');
  const otherIds = new Set(listElements(other).map(el => el.id));
  for (const el of parsed) assert.ok(!otherIds.has(el.id), `不同实例重名：${el.id}`);

  const boot = kit('kit-bootstrap-button', 'save-a', { text: '保存' }, '次要', '禁用');
  assert.match(boot, /data-ds-component="kit-bootstrap-button"/);
  assert.match(boot, /data-ds-bs=/);
  assert.match(boot, /保存/);
  assert.doesNotMatch(boot, /继续/);
  assert.match(boot, /aria-disabled="true"/);
  assert.match(boot, /inert/);
  assert.match(boot, /disabled/);

  const custom = kit('kit-shadcn-button', 'next-a', { text: '下一步' }, '', '选中');
  assert.match(custom, /下一步/);
  assert.match(custom, /aria-pressed="true"/);
  assert.match(custom, /outline:2px solid var\(--primary,#4f46e5\)/);

  const native = kit('kit-native-button', 'native-a');
  assert.equal(listElements(native).length, 1);
  assert.equal(listElements(native)[0].id, 'native-a');

  assert.throws(() => kit('kit-does-not-exist', 'x'), /未知示例组件/);
});

test('registerKits 只补齐实际使用的 kit 前缀定义并补齐项目/画板/画布显式 libraries', () => {
  const p = makeProject('示例注册');
  const board = p.boards[0];
  const bs = kit('kit-bootstrap-button', 'bs-save', { text: '保存' });
  const sh = kit('kit-shadcn-button', 'sh-next', { text: '继续' });
  const ios = kit('kit-ios-button', 'ios-go', { text: '出发' });
  const custom = '<button type="button" data-ds-id="custom-save" data-ds-component="my-custom">自定义</button>';
  const labs = [
    { ...makeFrame('A', page('A', '.a{color:red}', `<main data-ds-id="a-root">${bs}${sh}</main>`)), id: 'f-a', libraries: ['项目组件'] },
    { ...makeFrame('B', page('B', '.b{color:blue}', `<main data-ds-id="b-root">${sh}${custom}</main>`)), id: 'f-b', libraries: ['项目组件'] },
    { ...makeFrame('C', page('C', '.c{color:green}', `<main data-ds-id="c-root">${ios}</main>`)), id: 'f-c' },
  ];
  labs[0].states = {
    等宽: page('A-等宽', '.a{color:red}', `<main data-ds-id="a-wide">${kit('kit-bootstrap-input', 'bs-name', { text: '名称' })}</main>`),
    纯文字: page('A-纯文字', '.a{color:red}', '<main data-ds-id="a-plain">纯文字</main>'),
  };
  board.frames = labs;
  board.libraries = ['项目组件', '项目组件'];
  p.libraries = ['项目组件'];
  const kept = structuredClone(byId.get('kit-shadcn-button')!);
  kept.name = '项目内自定义名称';
  const customDef: ComponentDef = { id: 'my-custom', name: '自定义', library: '项目组件', html: custom };
  p.components = [kept, customDef];

  registerKits(p);

  const ids = p.components.map(def => def.id);
  assert.equal(new Set(ids).size, ids.length, '组件 ID 不得重复');
  assert.deepEqual(ids, [
    'kit-shadcn-button', 'my-custom', 'kit-bootstrap-button', 'kit-bootstrap-input', 'kit-ios-button',
  ]);
  assert.equal(p.components.find(def => def.id === 'kit-shadcn-button')!.name, '项目内自定义名称', '已有定义不被覆盖');
  assert.equal(p.components.find(def => def.id === 'my-custom'), customDef);
  for (const id of ['kit-bootstrap-button', 'kit-bootstrap-input', 'kit-ios-button']) {
    const stored = p.components.find(def => def.id === id)!;
    assert.deepEqual(stored, byId.get(id));
    assert.ok(byId.get(id) !== p.components.find(def => def.id === id), '应为拷贝而非目录引用');
  }
  assert.ok(!p.components.some(def => def.id === 'kit-antd-button'), '未使用定义不应注册');

  assert.deepEqual(p.libraries, ['Bootstrap', 'shadcn/ui', '自研 iOS', '项目组件']);
  assert.deepEqual(board.libraries, ['项目组件', 'Bootstrap', 'shadcn/ui', '自研 iOS']);
  assert.deepEqual(labs[0].libraries, ['项目组件', 'Bootstrap', 'shadcn/ui']);
  assert.deepEqual(labs[1].libraries, ['项目组件', 'shadcn/ui']);
  assert.equal(labs[2].libraries, undefined, '未显式声明画布库时保持继承');

  const snapshot = JSON.stringify({ components: p.components, libraries: p.libraries, board: board.libraries, frames: board.frames.map(f => ({ id: f.id, libraries: f.libraries, html: f.html, states: f.states })) });
  registerKits(p);
  assert.equal(JSON.stringify({ components: p.components, libraries: p.libraries, board: board.libraries, frames: board.frames.map(f => ({ id: f.id, libraries: f.libraries, html: f.html, states: f.states })) }), snapshot, '重复调用应幂等');
});

test('registerKits 仅向实际使用 Bootstrap 的页面注入一次带版本 MIT @scope 样式并保留原样式、DOM 与 linkedTo 共享', () => {
  const p = makeProject('示例注入');
  const board = p.boards[0];
  const bs = kit('kit-bootstrap-button', 'bs-go', { text: '提交' });
  const sh = kit('kit-shadcn-button', 'sh-cancel', { text: '取消' });
  const bootHtml = page('预约', '.keep{color:blue}', `<section data-ds-id="form"><span data-ds-id="label">原内容</span>${bs}</section>`);
  const plainHtml = page('普通', '.plain{padding:0}', `<section data-ds-id="plain">${sh}</section>`);
  const stateDefault = page('状态页', '.state{padding:1px}', '<section data-ds-id="state-default">默认文字</section>');
  const stateBoot = page('状态页-弹层', '.state{padding:1px}', `<section data-ds-id="state-layer">${bs}</section>`);
  const statePlain = page('状态页-空', '.state{padding:1px}', '<section data-ds-id="state-empty">空</section>');
  board.frames = [
    { ...makeFrame('Bootstrap', bootHtml), id: 'boot' },
    { ...makeFrame('Bootstrap 镜像', bootHtml), id: 'boot-mirror', linkedTo: 'boot' },
    { ...makeFrame('普通', plainHtml), id: 'plain' },
    { ...makeFrame('状态页', stateDefault), id: 'stateful', states: { 弹层: stateBoot, 空: statePlain } },
  ];

  registerKits(p);

  const boot = board.frames[0].html;
  const mirror = board.frames[1].html;
  assert.equal(boot, mirror, 'linkedTo 画布应继续共享同一份源码');
  assert.equal(board.frames[1].linkedTo, 'boot');
  assert.equal(count(boot, '<style data-ds-bootstrap='), 1);
  assert.ok(boot.includes(BOOTSTRAP_SHEET), '应使用生成的离线 Bootstrap 样式');
  assert.match(boot, /<style data-ds-bootstrap="\d+\.\d+\.\d+">/);
  assert.match(boot, /@scope \(\[data-ds-bs\]\)/);
  assert.match(boot, /The Bootstrap Authors/);
  assert.match(boot, /Permission is hereby granted/);
  assert.ok(boot.includes('<style>.keep{color:blue}</style>'), '原样式保留');
  assert.ok(boot.includes('<span data-ds-id="label">原内容</span>'), '原 DOM 保留');
  assert.ok(boot.includes('class="btn btn-primary"'));
  assert.ok(boot.includes('>提交</button>'));

  const plain = board.frames[2];
  assert.equal(plain.html, plainHtml, '无 Bootstrap 画布不应注入任何样式');
  assert.equal(count(plain.html, 'data-ds-bootstrap'), 0);

  const stateful = board.frames[3];
  assert.equal(stateful.html, stateDefault, '默认页无 Bootstrap 时不得注入');
  assert.equal(count(stateful.states!.弹层, '<style data-ds-bootstrap='), 1);
  assert.ok(stateful.states!.弹层.includes(BOOTSTRAP_SHEET));
  assert.ok(stateful.states!.弹层.includes('<style>.state{padding:1px}</style>'));
  assert.ok(stateful.states!.弹层.includes('<section data-ds-id="state-layer">'));
  assert.equal(stateful.states!.空, statePlain, '无 Bootstrap 的状态页不得注入');

  const before = JSON.stringify(board.frames);
  registerKits(p);
  assert.equal(JSON.stringify(board.frames), before, '再次注册不得重复注入或改动源码');
});

test('registerKits 只读取真实 HTML 元素属性，CSS、注释、脚本与文本中的伪标记不注册也不注入', () => {
  const p = makeProject('示例负例');
  const board = p.boards[0];
  const css = '[data-ds-component="kit-bootstrap-button"],[data-ds-bs]{color:red}.x::after{content:"<style data-ds-bootstrap=\\"1\\">"}';
  const frameHtml = page('负例', css, [
    '<!-- <div data-ds-component="kit-bootstrap-button" data-ds-bs></div> -->',
    '<pre data-ds-id="plain">[data-ds-component="kit-ios-button"] &lt;button data-ds-bs&gt;</pre>',
    '<script type="text/plain">const html = \'<div data-ds-component="kit-bootstrap-input" data-ds-bs></div>\';</script>',
    '<textarea data-ds-id="notes">&lt;div data-ds-component="kit-shadcn-button" data-ds-bs&gt;</textarea>',
  ].join(''));
  const frame = { ...makeFrame('负例', frameHtml), id: 'decoy' };
  board.frames = [frame];

  registerKits(p);

  assert.deepEqual(p.components, [], '伪标记不应注册 kit 定义');
  assert.deepEqual(p.libraries, [], '伪标记不应启用组件库');
  assert.equal(frame.html, frameHtml, '伪标记不应触发样式注入或改写源码');
  assert.ok(!frame.html.includes(BOOTSTRAP_SHEET));
});

test('registerKits 仍向真实 data-ds-bs 容器注入一次，并忽略样式文本中的伪结束标签', () => {
  const p = makeProject('真实容器');
  const board = p.boards[0];
  const decoyCss = '.real{content:"</head>"}';
  const html = page('真实容器', decoyCss, '<div data-ds-id="bs-box" data-ds-bs>真实 Bootstrap 容器</div>');
  const frame = { ...makeFrame('真实容器', html), id: 'real', libraries: ['项目组件'] };
  board.frames = [frame];

  registerKits(p);

  const result = frame.html;
  assert.equal(count(result, '<style data-ds-bootstrap='), 1);
  assert.ok(result.includes(BOOTSTRAP_SHEET));
  assert.ok(result.includes(`<style>${decoyCss}</style><style data-ds-bootstrap=`), '应注入真实 head 结束标签前，而非 CSS 文本内');
  assert.ok(result.includes('<div data-ds-id="bs-box" data-ds-bs>真实 Bootstrap 容器</div>'), '原 DOM 保留');
  assert.deepEqual(p.components, [], '仅真实容器不凭空注册 kit 定义');
  assert.deepEqual(p.libraries, [], '仅真实容器不启用组件库');
  assert.deepEqual(frame.libraries, ['项目组件'], '逐画布库声明保持不变');

  const snapshot = frame.html;
  registerKits(p);
  assert.equal(frame.html, snapshot, '再次注册不得重复注入');
});

test('bootstrap.generated.ts 与本机锁定 Bootstrap 包和 catalog.bootstrapSheet 完全一致', () => {
  const version = JSON.parse(read('node_modules/bootstrap/package.json')).version;
  const locked = JSON.parse(read('package-lock.json')).packages?.['node_modules/bootstrap'];
  assert.equal(locked?.version, version, 'package-lock.json 应锁定同一 Bootstrap 版本');
  const expected = bootstrapSheet(
    read('node_modules/bootstrap/dist/css/bootstrap.css'),
    read('node_modules/bootstrap/LICENSE'),
    version,
  );
  assert.equal(BOOTSTRAP_SHEET, expected);
  assert.match(BOOTSTRAP_SHEET, new RegExp(`data-ds-bootstrap="${version.replaceAll('.', '\\.')}"`));
  assert.match(BOOTSTRAP_SHEET, /Bootstrap v\d/);
  assert.match(BOOTSTRAP_SHEET, /Permission is hereby granted/);
  assert.match(BOOTSTRAP_SHEET, /@scope \(\[data-ds-bs\]\)/);
  assert.doesNotMatch(BOOTSTRAP_SHEET, /<link\b|<script\b|url\(\s*['"]?https?:/i);

  const output = execFileSync(process.execPath, ['--import', 'tsx', 'scripts/demo-bootstrap.mjs', '--check'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.match(output, /up to date/);
});
