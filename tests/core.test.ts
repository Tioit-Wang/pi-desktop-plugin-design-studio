import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange, diffProjects, mergeProjects, validateProject } from '../src/core/index';
import { redoEntry, undoEntry, type HistoryEntry } from '../src/core/history';
import { listElements, patchElement } from '../src/document';
import { makeProject, makeFrame, type Project } from '../src/model';

function sample() {
  const p = makeProject('山野');
  p.boards[0].id = 'mobile';
  p.boards[0].frames.push({ ...makeFrame('发现', '<main data-ds-id="root"><h1 data-ds-id="hero" style="color:red">山野</h1><!--keep--><button data-ds-id="cta">探索</button></main>'), id: 'home' });
  return p;
}
const home = (p: Project) => p.boards[0].frames[0];
const hero = (p: Project) => listElements(home(p).html).find(n => n.id === 'hero')!;
function edit(p: Project, id: string, patch: Parameters<typeof patchElement>[2]) {
  return applyChange(p, q => { home(q).html = patchElement(home(q).html, id, patch); });
}

test('DS-06 迁移保留稳定身份、原件与扩展数据，拒绝损坏和未来版本', () => {
  const p = sample();
  const old = { version: 0, id: p.id, name: p.name, frames: [home(p)], data: { extra: [true, null] } };
  const migrated = validateProject(old);
  assert.equal(migrated.version, 1);
  assert.equal(old.version, 0);
  assert.deepEqual(home(migrated), home(p));
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(migrated))), migrated);
  for (const invalid of [{ version: 2 }, { boards: [] }, { id: '../bad' }, { tokens: { x: 2 } }, { revision: -1 }, { data: { n: NaN } }]) {
    assert.throws(() => validateProject({ ...p, ...invalid }));
  }
  p.boards[0].frames.push({ ...home(p) });
  assert.throws(() => validateProject(p), /id/);
});

test('DS-07 原子事务、修改后隔离、关联视口双向同步、锁定', () => {
  const p = sample();
  const linked = applyChange(p, q => { q.boards[0].frames.push({ ...home(q), id: 'tablet', width: 768, linkedTo: 'home' }); });
  const q = applyChange(linked, draft => { draft.boards[0].frames[1].html = '<p>平板</p>'; });
  assert.equal(home(q).html, q.boards[0].frames[1].html);
  assert.match(home(q).html, /data-ds-id/);
  assert.equal(home(q).width, 390);
  assert.equal(q.revision, 2);
  assert.ok(q.updatedAt > linked.updatedAt);
  assert.throws(() => applyChange(q, d => { home(d).linkedTo = 'tablet'; }), /linkedTo/);
  assert.throws(() => applyChange(q, d => { home(d).width = 0; }), /width/);
  assert.throws(() => applyChange(q, async () => {}), /同步/);
  const locked = applyChange(q, d => { home(d).locked = true; });
  assert.throws(() => applyChange(locked, d => { home(d).x++; }), /锁定/);
  assert.equal(home(q).locked, undefined);
  assert.equal(p.boards[0].frames.length, 1);
});

test('DS-07 DS-31 同画布按元素、属性和样式声明合并，保留原始注释', () => {
  const p = sample();
  const l = edit(edit(p, 'hero', { attrs: { title: '标题' }, style: { color: 'blue' } }), 'cta', { text: '出发' });
  const r = edit(p, 'hero', { text: '发现', attrs: { class: 'new' }, style: { 'font-size': '20px' } });
  for (const [a, b] of [[l, r], [r, l]]) {
    const { project, conflicts } = mergeProjects(p, a, b);
    assert.deepEqual(conflicts, []);
    assert.equal(hero(project).text, '发现');
    assert.equal(hero(project).attrs.title, '标题');
    assert.equal(hero(project).attrs.class, 'new');
    assert.equal(hero(project).style.color, 'blue');
    assert.equal(hero(project).style['font-size'], '20px');
    assert.match(home(project).html, /<!--keep-->.*出发/);
  }
});

test('DS-31 同字段或删除与编辑冲突不覆盖，跨项目拒绝', () => {
  const p = sample();
  const local = edit(p, 'hero', { style: { color: 'green' } });
  for (const remote of [edit(p, 'hero', { style: { color: 'blue' } }), edit(p, 'hero', { remove: true })]) {
    const merged = mergeProjects(p, local, remote);
    assert.match(merged.conflicts.join(), /hero/);
    assert.equal(hero(merged.project).style.color, 'green');
  }
  assert.throws(() => mergeProjects(p, local, sample()), /跨工程/);
});

test('DS-09 结构差异按身份定位，顺序确定，忽略时间和版本', () => {
  const p = sample();
  const q = edit(p, 'hero', { style: { color: 'blue' } });
  q.tokens.brand = '#222';
  q.boards[0].frames.unshift({ ...makeFrame(), id: 'detail' });
  assert.deepEqual(diffProjects(p, q), ['+ boards[mobile].frames[detail]', '+ tokens.brand', 'boards[mobile].frames[home].html[hero].style.color']);
  assert.deepEqual(diffProjects(p, { ...p, revision: 10, updatedAt: 20 }), []);
  const reordered = applyChange(q, d => { d.boards[0].frames.reverse(); });
  assert.deepEqual(diffProjects(q, reordered), ['boards[mobile].frames.order']);
});

test('DS-09 DS-31 序列化历史按意图撤销与重做，保留后续同元素编辑，冲突拒绝', () => {
  const before = sample();
  const after = edit(before, 'hero', { style: { color: 'blue' } });
  const entry: HistoryEntry = JSON.parse(JSON.stringify({ before, after, label: '改色', actor: 'AI', at: Date.now(), named: true }));
  const current = edit(after, 'hero', { attrs: { title: '用户' }, style: { margin: '5px' } });
  current.tokens.accent = '#999';
  const undone = undoEntry(current, entry);
  assert.equal(hero(undone).style.color, 'red');
  assert.equal(hero(undone).attrs.title, '用户');
  assert.equal(hero(undone).style.margin, '5px');
  assert.equal(undone.tokens.accent, '#999');
  assert.equal(hero(redoEntry(undone, entry)).style.color, 'blue');
  assert.throws(() => undoEntry(edit(current, 'hero', { style: { color: 'green' } }), entry), /冲突.*color/);
  assert.equal(hero(current).style.color, 'blue');
});

test('DS-07 DS-31 撤销插入不删除后续兄弟节点，修改过的目标不能回滚', () => {
  const before = sample();
  home(before).html = '<main data-ds-id="root"></main>';
  const add = (p: Project, id: string) => applyChange(p, q => {
    home(q).html = home(q).html.replace('</main>', `<p data-ds-id="${id}">${id}</p></main>`);
  });
  const after = add(before, 'ai');
  const entry = { before, after, at: 0, label: '插入' };
  const current = add(after, 'manual');
  assert.equal(home(undoEntry(current, entry)).html, home(add(before, 'manual')).html);
  assert.throws(() => undoEntry(edit(current, 'ai', { text: '保留' }), entry), /冲突/);
});
