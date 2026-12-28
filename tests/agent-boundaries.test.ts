import assert from 'node:assert/strict';
import test from 'node:test';
import { createTools } from '../plugin/agent';
import type { Context } from '../plugin/agent/scope';
import { applyChange } from '../src/core';
import { normalizeHtml } from '../src/document';
import { makeFrame, makeProject, type Activity, type Selection } from '../src/model';

const first = { sessionId: 'session', turnId: 'first' };
const second = { ...first, turnId: 'second' };
const board = { boardId: 'mobile' };
const home = { ...board, frameId: 'home' };
const button = { ...home, elementId: 'go' };
const title = { ...home, elementId: 'title' };
const denied = /授权范围/;
const stale = /引用已过期/;
const patch = (text: string, elementId = 'go') => ({ action: 'patch', frameId: 'home', elementId, text });

function fixture() {
  const p = makeProject('山野');
  p.boards[0].id = board.boardId;
  p.boards[0].frames = [
    { ...makeFrame('首页', normalizeHtml('<main><h1 data-ds-id="title">山野</h1><button data-ds-id="go">出发</button></main>')), id: 'home' },
    { ...makeFrame('详情', normalizeHtml('<p data-ds-id="detailText">详情</p>')), id: 'detail' },
  ];
  const state = { p, saves: [] as Activity[], beforeSave: async () => {}, beforeRender: async () => {} };
  const tools = createTools({
    list: () => [state.p], selection: () => undefined,
    async save(next, _label, activity) {
      await state.beforeSave();
      assert.equal(next.revision, state.p.revision + 1);
      state.saves.push(activity);
      state.p = next;
    },
    async render(request) {
      await state.beforeRender();
      return { ...request, source: 'live', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' };
    },
  });
  const ref = (selection: Selection = button, role = '修改') => tools.reference(state.p, selection, role, first);
  const start = (references: string[], context = first) => tools.started({ ...context, references });
  const run = (name: string, args: Record<string, unknown>, context: Context = first) =>
    tools.execute(`design_${name}`, args, context) as Promise<Record<string, unknown>>;
  const query = (token: string, action = 'scope', context: Context = first) => run('query', { ref: token, action }, context);
  const write = (token: string, op: ReturnType<typeof patch>, context: Context = first, requestId = 'change', revision = 0) =>
    run('edit', { ref: token, operations: [op], requestId, revision }, context);
  return { state, tools, ref, start, run, query, write };
}

test('同轮 main 与 ui 可以独立使用相同请求号，不串回执且共用撤销组', async () => {
  const { ref, start, write, state } = fixture();
  const a = ref(), b = ref(title);
  start([a, b]);
  const main = await write(a, patch('开始'));
  const child = await write(b, patch('山间', 'title'), { ...first, agentId: 'ui-instance', agentRole: 'ui' });
  assert.deepEqual([main.revision, child.revision], [1, 2]);
  assert.equal(child.groupId, main.groupId);
  assert.deepEqual(state.saves.map(s => [s.agent, s.elementId]), [['main', 'go'], ['ui', 'title']]);
});

test('ui 不可代替 ux 添加跳转；失败不消耗本角色请求号', async () => {
  const { ref, start, run, state } = fixture();
  const token = ref(board), ui = { ...first, agentId: 'ui-instance', agentRole: 'ui' };
  start([token]);
  const args = { ref: token, revision: 0, requestId: 'ui1' };
  await assert.rejects(run('prototype', { ...args, action: 'link', frameId: 'home', to: 'detail' }, ui), denied);
  await run('frames', { ...args, frames: [{ name: '个人资料' }] }, ui);
  assert.equal(state.p.links.length, 0);
  assert.equal(state.p.boards[0].frames.length, 3);
});

test('同一角色的请求号跨工具唯一，调用者篡改 created 不污染原回执', async () => {
  const { ref, start, run, state } = fixture();
  const token = ref(board);
  start([token]);
  const args = { ref: token, revision: 0, requestId: 'batch', frames: [{ name: '个人' }] };
  const receipt = await run('frames', args);
  (receipt.created as string[]).splice(0, 1, 'fake');
  await assert.rejects(run('redesign', { ref: token, revision: 1, requestId: 'batch', frameId: 'home', name: '副本' }), /requestId/);
  assert.deepEqual((await run('frames', args)).created, [state.p.boards[0].frames.at(-1)!.id]);
  assert.equal(state.saves.length, 1);
});

test('重复的 started 事件不能把未发送的引用补入当轮授权', async () => {
  const { ref, start, query } = fixture();
  const sent = ref(), draft = ref(title);
  start([sent]);
  start([draft]);
  await assert.rejects(query(draft), stale);
  assert.deepEqual((await query(sent)).elementIds, ['go']);
});

test('同会话两轮重叠时引用归首轮，结束另一轮不吊销首轮授权', async () => {
  const { tools, ref, start, query } = fixture();
  const shared = ref(), own = ref(title);
  start([shared]);
  start([shared, own], second);
  await assert.rejects(query(shared, 'scope', second), stale);
  assert.deepEqual((await query(own, 'scope', second)).elementIds, ['title']);
  tools.ended(second);
  assert.equal(tools.target(own), undefined);
  assert.equal((await query(shared)).writable, true);
});

test('同会话交叉轮次复用请求号，各自成组且未结束的组不可撤销', async () => {
  const { tools, ref, start, query, write } = fixture();
  const a = ref(home), b = ref(home);
  start([a]);
  start([b], second);
  const one = await write(a, patch('开始'));
  const two = await write(b, patch('山间', 'title'), second);
  assert.notEqual(one.groupId, two.groupId);
  assert.equal((await query(b, 'history', second)).total, 0);
  tools.ended(first);
  const history = await query(b, 'history', second);
  assert.deepEqual((history.items as { groupId: string }[]).map(i => i.groupId), [one.groupId]);
});

test('30 分钟有效期精确到边界：读操作和已有幂等回执均不续期', async t => {
  const { ref, start, query, write, state } = fixture();
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const token = ref();
  start([token]);
  await write(token, patch('开始'));
  now += 30 * 60 * 1000 - 1;
  assert.equal((await query(token)).revision, 1);
  now++;
  await assert.rejects(write(token, patch('开始')), stale);
  await assert.rejects(query(token), stale);
  assert.equal(state.saves.length, 1);
});

test('草稿版本号相同但更新时间已变化，发送时也须作废', async () => {
  const { state, ref, start, query, tools } = fixture();
  const token = ref();
  state.p.updatedAt++;
  start([token]);
  await assert.rejects(query(token), stale);
  assert.equal(tools.target(token), undefined);
});

test('开发交付固定草稿快照，普通引用读取新版且交付引用禁止出图', async () => {
  const { state, ref, start, query, run } = fixture();
  const pinned = ref(button, '开发交付');
  state.p = applyChange(state.p, p => {
    const frame = p.boards[0].frames[0];
    frame.html = frame.html.replace('出发', '归来');
  });
  const live = ref(button, '参考');
  start([pinned, live]);
  const snapshot = await query(pinned, 'source');
  assert.equal(snapshot.revision, 0);
  assert.match(String(snapshot.text), /出发/);
  assert.match(String((await query(live, 'source')).text), /归来/);
  await assert.rejects(run('render', { ref: pinned }), denied);
});

test('渲染期间项目变更，拒绝旧像素而非将其标成新版本', async () => {
  const { state, ref, start, run } = fixture();
  const token = ref();
  start([token]);
  state.beforeRender = async () => { state.p = applyChange(state.p, p => { p.name = '新稿'; }); };
  await assert.rejects(run('render', { ref: token }), /版本冲突/);
});

test('只取消队列中一项，不关闭整个轮次，不消耗请求号', async () => {
  const { state, ref, start, write } = fixture();
  const token = ref(home);
  start([token]);
  let release!: () => void, entered!: () => void;
  const saving = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  state.beforeSave = () => { entered(); return gate; };
  const accepted = write(token, patch('开始'));
  await saving;
  const abort = new AbortController();
  const queued = write(token, patch('已取消', 'title'), { ...first, signal: abort.signal }, 'later');
  abort.abort();
  release();
  await accepted;
  await assert.rejects(queued, /已停止/);
  await write(token, patch('重新确认', 'title'), first, 'later', 1);
  assert.equal(state.saves.length, 2);
  assert.match(state.p.boards[0].frames[0].html, /重新确认/);
});

test('失效通知同时清理已绑定和未发送的引用，排队写入也要复查', async () => {
  const { tools, ref, start, write, state } = fixture();
  const sent = ref(), draft = ref(title);
  start([sent]);
  const pending = write(sent, patch('太晚'));
  tools.invalidate(state.p.id);
  await assert.rejects(pending, stale);
  assert.deepEqual([tools.target(sent), tools.target(draft)], [undefined, undefined]);
  assert.equal(state.saves.length, 0);
});

test('整轮撤销需要覆盖每个写入范围；另一目标只有只读引用时隐藏并拒绝组', async () => {
  const { tools, ref, start, write, query, run, state } = fixture();
  const a = ref(), b = ref(title);
  start([a, b]);
  const { groupId } = await write(a, patch('开始'));
  await write(b, patch('山间', 'title'), first, 'title', 1);
  tools.ended(first);
  const grant = ref();
  start([grant, ref(title, '说明')], second);
  assert.equal((await query(grant, 'history', second)).total, 0);
  await assert.rejects(run('undo', { ref: grant, groupId, revision: 2, requestId: 'partial' }, second), denied);
  assert.equal(state.p.revision, 2);
});

test('撤销成功后原请求可重放但不能换请求号二次撤销；ui 也不能代撤', async () => {
  const { tools, ref, start, write, run, state } = fixture();
  const a = ref();
  start([a]);
  const { groupId } = await write(a, patch('开始'));
  tools.ended(first);
  const grant = ref();
  start([grant], second);
  const args = { ref: grant, groupId, revision: 1, requestId: 'undo' };
  await assert.rejects(run('undo', args, { ...second, agentId: 'ui-instance', agentRole: 'ui' }), denied);
  const receipt = await run('undo', args, second);
  assert.deepEqual(await run('undo', args, second), receipt);
  await assert.rejects(run('undo', { ...args, requestId: 'again', revision: 2 }, second), denied);
  assert.equal(state.saves.length, 2);
});

test('同轮只读按钮也禁止由宽授权新增该按钮的原型点击行为', async () => {
  const { ref, start, run, state } = fixture();
  const all = ref(board);
  start([all, ref(button, '约束')]);
  const link = { ref: all, action: 'link', revision: 0, requestId: 'link', frameId: 'home', to: 'detail' };
  await assert.rejects(run('prototype', { ...link, elementId: 'go' }), denied);
  await run('prototype', { ...link, elementId: 'title' });
  assert.deepEqual(state.p.links.map(l => l.elementId), ['title']);
});

test('同一画布的两个引用不会共享改版后扩展的画布访问范围', async () => {
  const { ref, start, run, query } = fixture();
  const owner = ref(home), other = ref(home);
  start([owner, other]);
  const { frameId } = await run('redesign', { ref: owner, frameId: 'home', name: '新版', revision: 0, requestId: 'copy' });
  assert.deepEqual((await query(owner)).frameIds, ['home', frameId]);
  assert.deepEqual((await query(other)).frameIds, ['home']);
  await assert.rejects(run('query', { ref: other, action: 'source', frameId }), denied);
});

test('有实例 ID 无角色的委派不按主代理授权，只读仍可用', async () => {
  const { ref, start, write, run, state, query } = fixture();
  const token = ref(board);
  start([token]);
  const worker = { ...first, agentId: 'worker-1' };
  for (const context of [worker, { ...first, agentId: 'main' }, { ...first, agentId: 'worker-2', agentRole: '' },
    { ...worker, agentRole: 'main' }, { ...first, agentRole: 'ui' }]) {
    await assert.rejects(write(token, patch('越权'), context), denied);
    await assert.rejects(run('frames', { ref: token, revision: 0, requestId: 'batch', frames: [{ name: '越权' }] }, context), denied);
  }
  assert.equal(state.saves.length, 0);
  assert.equal((await query(token, 'scope', worker)).revision, 0);
});

test('角色授权使用可信 agentRole 而不是实例 ID', async () => {
  const { ref, start, write, run, state } = fixture();
  const token = ref(board);
  start([token]);
  const ux = { ...first, agentId: 'ui', agentRole: 'ux' };
  await assert.rejects(write(token, patch('越权'), ux), denied);
  assert.equal(state.saves.length, 0);
  await run('prototype', { ref: token, revision: 0, requestId: 'flow', action: 'flow', frameId: 'home', name: '路径' }, ux);
  assert.equal(state.p.flows.length, 1);
});

test('同角色不同实例按实例 ID 去重，同一实例重放仍幂等', async () => {
  const { ref, start, write, state } = fixture();
  const token = ref(board);
  start([token]);
  const firstUi = { ...first, agentId: 'ui-a', agentRole: 'ui' };
  const secondUi = { ...first, agentId: 'ui-b', agentRole: 'ui' };
  const one = await write(token, patch('甲'), firstUi, 'shared', 0);
  const two = await write(token, patch('乙', 'title'), secondUi, 'shared', 1);
  assert.deepEqual(state.saves.map(s => [s.agent, s.elementId]), [['ui', 'go'], ['ui', 'title']]);
  assert.equal(state.saves.length, 2);
  assert.equal(two.revision, (one.revision as number) + 1);
  assert.deepEqual(await write(token, patch('甲'), firstUi, 'shared', 0), one);
  assert.equal(state.saves.length, 2);
  await assert.rejects(write(token, patch('丙'), firstUi, 'shared', 2), /requestId/);
});
