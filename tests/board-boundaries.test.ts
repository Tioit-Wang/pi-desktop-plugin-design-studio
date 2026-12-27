import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange } from '../src/core';
import { framesOf, makeBoard, makeFrame, makeProject, type Frame, type Item } from '../src/model';
import {
  align, arrange, bounds, center, contains, curve, groupSection, intersects, members,
  moveObjects, removeSection, sectionOf, snapRect, visibleObjects, wheelView, world,
} from '../src/board/geometry';
import { adoptVariant, connect, dependencies, schedule, type Level } from '../src/board/schedule';
import { removeSelection } from '../src/workspace/operations';

const frame = (id: string, x = 0, y = 0, width = 100, height = 100): Frame =>
  ({ ...makeFrame(id, '<main data-ds-id="root">内容</main>', width, height, x, y), id });
const item = (kind: Item['kind'], id: string, x = 0, y = 0, size = 100): Item =>
  ({ kind, id, text: id, x, y, width: size, height: size });
const ids = (objects: { id: string }[]) => objects.map(o => o.id);
const area = { x: 0, y: 0, width: 1000, height: 500 };

test('DS-12 分区命中包含右下边界，框选只接触边缘不算相交', () => {
  const a = frame('a', -100, -100), b = frame('b');
  assert.equal(contains(a, { x: 0, y: 0 }), true);
  assert.equal(intersects(a, b), false);
  assert.equal(intersects(a, b, .001), true);
  assert.deepEqual(bounds([a, b], 4.5), { x: -104.5, y: -104.5, width: 209, height: 209 });
});

test('DS-12 重叠分区优先最上层，折叠后空出命中区域且不改变层序', () => {
  const board = makeBoard(), front = item('section', 'front', 25, 25);
  board.items.push(item('section', 'back'), front);
  const target = frame('target', 50, 50);
  assert.equal(sectionOf(board, target)?.id, 'front');
  front.collapsed = true;
  assert.equal(sectionOf(board, target)?.id, 'back');
  moveObjects(board, ['back'], { x: -1, y: 0 });
  assert.equal(sectionOf(board, target), undefined);
  assert.deepEqual(ids(board.items), ['back', 'front']);
});

test('DS-12 显式框组只绑定指定画布，不吸入重合的便签与未选画布', () => {
  const board = makeBoard(), s = item('section', 'selected');
  board.frames.push(frame('in'), frame('other'), frame('out', 400));
  board.items.push(item('note', 'note'));
  groupSection(board, s, ['out', 'in']);
  assert.deepEqual(ids(members(board, s)), ['in', 'out']);
  s.collapsed = true;
  assert.deepEqual(ids(visibleObjects(board).frames), ['other']);
  assert.deepEqual(ids(visibleObjects(board).items), ['note', 'selected']);
});

test('DS-12 跨区箭头按目标画布归属；折叠隐藏跟随目标，解散保留锚点', () => {
  const board = makeBoard(), a = item('section', 'a'), b = item('section', 'b', 300);
  const arrow = item('arrow', 'pointer', 300);
  board.frames.push(frame('target'));
  arrow.targetId = 'target';
  board.items.push(arrow);
  groupSection(board, a);
  groupSection(board, b);
  b.collapsed = true;
  assert.ok(visibleObjects(board).items.includes(arrow));
  a.collapsed = true;
  assert.ok(!visibleObjects(board).items.includes(arrow));
  removeSection(board, 'a');
  assert.equal(arrow.targetId, 'target');
  assert.ok(visibleObjects(board).items.includes(arrow));
});

test('DS-12 便签拖出边界会脱组，绑定画布的评论自由拖动不改目标', () => {
  const board = makeBoard(), s = item('section', 's');
  const note = item('note', 'n'), comment = item('comment', 'c');
  board.frames.push(frame('page'));
  comment.targetId = 'page';
  board.items.push(note, comment);
  groupSection(board, s);
  moveObjects(board, ['n', 'c'], { x: 50, y: 0 });
  assert.equal(note.targetId, 's');
  moveObjects(board, ['n', 'c'], { x: .25, y: 0 });
  assert.equal(note.targetId, undefined);
  assert.equal(comment.targetId, 'page');
  assert.deepEqual(ids(members(board, s)), ['page', 'c']);
});

test('DS-12 锁定分区拒绝整体移动和内部重排，不影响同一次移动的独立对象', () => {
  const board = makeBoard(), s = item('section', 's', 0, 0, 300);
  board.frames.push(frame('child', 80, 30), frame('free', 500));
  groupSection(board, s);
  s.locked = true;
  const before = structuredClone(board);
  moveObjects(board, ['s', 'free'], { x: -25, y: 8 });
  arrange(board, 's');
  assert.deepEqual(board.items, before.items);
  assert.deepEqual(board.frames[0], before.frames[0]);
  assert.deepEqual(center(board.frames[1]), { x: 525, y: 58 });
});

test('DS-12 局部排列跨两个分区时按各自父级留白，独立画布和非选中成员不动', () => {
  const board = makeBoard(), left = item('section', 'left', -600, 0, 500), right = item('section', 'right', 200, 0, 500);
  const a = frame('a', -500, 100), b = frame('b', 300, 100), fixed = frame('fixed', -250, 340), free = frame('free', 900);
  board.frames.push(a, b, fixed, free);
  groupSection(board, left);
  groupSection(board, right);
  const unchanged = structuredClone([fixed, free]);
  arrange(board, undefined, ['a', 'b']);
  assert.deepEqual([a.x, a.y, b.x, b.y], [-564, 52, 236, 52]);
  assert.deepEqual([fixed, free], unchanged);
  assert.deepEqual([left.x, left.width, left.height], [-600, 486, 460]);
  assert.deepEqual([right.x, right.width, right.height], [200, 172, 172]);
});

test('DS-12 全局排列把折叠分区当整体，隐藏成员和辅助图仍保持相对位移', () => {
  const board = makeBoard(), s = item('section', 's', 700, 200, 400);
  const child = frame('child', 725, 245), photo = item('image', 'picture', 870, 370);
  board.frames.push(frame('first'), child);
  board.items.push(photo);
  groupSection(board, s);
  s.collapsed = true;
  arrange(board);
  assert.deepEqual([s.x, s.y], [188, 0]);
  assert.deepEqual([child.x - s.x, child.y - s.y, photo.x - s.x, photo.y - s.y], [25, 45, 170, 170]);
  assert.deepEqual(ids(visibleObjects(board).frames), ['first']);
});

test('DS-12 空间不足的垂直分布从最上方开始消除重叠，保留不同宽度与横坐标', () => {
  const row = [frame('last', 17, 10), frame('top', 24, -30, 22, 60), frame('mid', 70, -2, 70, 80)];
  align(row, 'spaceY');
  assert.deepEqual(row.map(f => [f.id, f.x, f.y, f.width]), [['last', 17, 110, 100], ['top', 24, -30, 22], ['mid', 70, 30, 70]]);
});

test('DS-12 辅助线与边沿等距时保留辅助线，另一轴仍可独立吸附更近的中心', () => {
  const result = snapRect(frame('drag'), [frame('target', -3, 48)], [{ axis: 'x', value: 3 }, { axis: 'y', value: 5 }], 1, true);
  assert.deepEqual(result, { delta: { x: 3, y: -2 }, lines: [{ axis: 'x', value: 3 }, { axis: 'y', value: 48 }] });
});

test('DS-12 负坐标网格吸附严格小于六屏幕像素，缩放变更会改变世界步长', () => {
  const r = frame('drag', -29, -22);
  assert.deepEqual(snapRect(r, [], [], 1, true), { delta: { x: -3, y: 0 }, lines: [{ axis: 'x', value: -32 }] });
  assert.deepEqual(snapRect(r, [], [], 2, true), { delta: { x: 0, y: -2 }, lines: [{ axis: 'y', value: -24 }] });
});

test('DS-12 大幅滚轮缩放在上下限仍锚定光标，带横向增量的 Shift 平移不丢纵轴', () => {
  const v = { x: 31, y: -19, zoom: .5 }, point = { x: 73, y: 65 };
  const input = { deltaMode: 0, deltaX: -20, deltaY: -5000, ctrlKey: false, metaKey: true, shiftKey: true };
  const large = wheelView(v, point, input, 500), small = wheelView(large, point, { ...input, deltaY: 5000 }, 500);
  assert.deepEqual([large.zoom, small.zoom], [8, .005]);
  for (const next of [large, small]) {
    assert.ok(Math.abs(world(next, point).x - 84) < 1e-9);
    assert.ok(Math.abs(world(next, point).y - 168) < 1e-9);
  }
  assert.deepEqual(wheelView(v, point, { ...input, metaKey: false, deltaY: 12 }, 500), { x: 51, y: -31, zoom: .5 });
});

test('DS-15 成为 Live 取短边 68px，保留挂载只需 48px，Preview 无保留特权', () => {
  const frames = [frame('exact', 0, 0, 300, 68), frame('below', 100, 0, 67.99), frame('keep', 200, 0, 48), frame('drop', 300, 0, 47.99)];
  const old = new Map<string, Level>([['below', 'Preview'], ['keep', 'Warm'], ['drop', 'Live']]);
  assert.deepEqual([...schedule(frames, area, 1, undefined, old).values()], ['Live', 'Preview', 'Live', 'Preview']);
});

test('DS-15 离屏缓冲使用 360 屏幕像素严格边界，冷对象和仅有协作标记的不预热', () => {
  const frames = [frame('warm', 1179.99), frame('edge', 1180), frame('cold', 1001), frame('agent', 1500)];
  const old = new Map<string, Level>([['warm', 'Live'], ['edge', 'Active'], ['agent', 'Live']]);
  assert.deepEqual([...schedule(frames, area, 2, undefined, old, ['agent']).values()], ['Warm', 'Suspended', 'Suspended', 'Suspended']);
});

test('DS-15 Warm 配额按最近编辑顺序挤出邻近旧帧，不能复活已卸载的远端帧', () => {
  const frames = [frame('near', -103), frame('a', 2000), frame('b', 3500), frame('c', 4000), frame('d', 5000), frame('dead', 6000)];
  const old = new Map<string, Level>(frames.slice(0, -1).map(f => [f.id, 'Live']));
  const levels = schedule(frames, area, 1, undefined, old, [], ['dead', 'd', 'b', 'c', 'a']);
  assert.deepEqual([...levels].filter(([, level]) => level === 'Warm').map(([id]) => id), ['b', 'c', 'd']);
  assert.equal(levels.get('dead'), 'Suspended');
});

test('DS-15 同屏超额优先协作和最近编辑的微型画布，Active 不挤占八个 Live 槽', () => {
  const frames = Array.from({ length: 8 }, (_, i) => frame(`f${i}`, 450 + i * 20, 200));
  frames.push(frame('agent', 0, 0, 18, 18), frame('recent', 970, 450, 25, 25), frame('active', 5000));
  const levels = schedule(frames, area, 1, 'active', undefined, ['agent'], ['recent']);
  assert.equal(levels.get('active'), 'Active');
  assert.deepEqual([...levels].filter(([, value]) => value === 'Preview').map(([key]) => key), ['f6', 'f7']);
  assert.equal(levels.get('agent'), 'Live');
  assert.equal(levels.get('recent'), 'Live');
});

test('DS-15 轻微平移时已加载帧优先于稍近的新帧，越过距离优势后释放槽位', () => {
  const frames = Array.from({ length: 7 }, (_, i) => frame(`anchor${i}`, 450, 200));
  const older = frame('old', 600, 200);
  frames.push(older, frame('new', 460, 200));
  const previous = new Map<string, Level>([['old', 'Live']]);
  assert.equal(schedule(frames, area, 1, undefined, previous).get('new'), 'Preview');
  older.x = 630;
  const next = schedule(frames, area, 1, undefined, previous);
  assert.equal(next.get('old'), 'Preview');
  assert.equal(next.get('new'), 'Live');
});

test('DS-15 折叠与显式隐藏优先于 Active、最近编辑和协作保活，旧缓存不得泄回', () => {
  const board = makeBoard(), s = item('section', 'group');
  board.frames.push(frame('inside'), { ...frame('hidden', 140), hidden: true }, frame('free', 280));
  groupSection(board, s);
  const old = schedule(board.frames, area, 1, 'inside');
  s.collapsed = true;
  const next = schedule(visibleObjects(board).frames, area, 1, 'inside', old, ['hidden'], ['inside']);
  assert.deepEqual([...next], [['free', 'Live']]);
});

test('DS-15 缺失变量的嵌套回退可追踪，新增主变量和移除回退仅改变实际引用集', () => {
  const p = makeProject('颜色');
  const f = makeFrame('A', '<p style="color:var( --ink, var(--muted-1))">A</p>');
  p.tokens = { 'muted-1': 'var(--base)', base: '#aaa', 'muted-10': 'black' };
  assert.deepEqual({ ...dependencies(f, p) }, { 'muted-1': 'var(--base)', base: '#aaa' });
  p.tokens.ink = 'navy';
  delete p.tokens['muted-1'];
  assert.deepEqual({ ...dependencies(f, p) }, { ink: 'navy' });
});

test('DS-15 对共享变量分叉去重，切断一支后仍保留另一支的传递依赖', () => {
  const p = makeProject('色阶'), f = makeFrame('A', '<style>p{color:var(--fg);background:var(--bg)}</style>');
  p.tokens = { fg: 'var(--shared)', bg: 'var(--shared)', shared: 'var(--source)', source: 'red' };
  p.tokens.fg = 'black';
  assert.deepEqual({ ...dependencies(f, p) }, { fg: 'black', bg: 'var(--shared)', shared: 'var(--source)', source: 'red' });
  p.tokens.bg = 'white';
  assert.deepEqual({ ...dependencies(f, p) }, { fg: 'black', bg: 'white' });
});

function linkedProject() {
  const p = makeProject('跨画板');
  p.boards[0].frames.push(frame('source'), frame('independent', 150));
  const other = makeBoard('桌面');
  other.frames.push({ ...frame('tablet', 20, 40, 768), linkedTo: 'source' }, { ...frame('desktop', 900, 40, 1440), linkedTo: 'tablet' });
  p.boards.push(other);
  return p;
}

test('DS-15 从跨画板链尾改字只同步同源三帧，恰好相同的独立源和视口尺寸不变', () => {
  const p = linkedProject();
  const next = applyChange(p, draft => { draft.boards[1].frames[1].html = '<p>远山</p>'; });
  const [root, other, tablet, desktop] = framesOf(next);
  assert.match(root.html, /远山/);
  assert.equal(root.html, tablet.html);
  assert.equal(root.html, desktop.html);
  assert.equal(other.html, framesOf(p)[1].html);
  assert.deepEqual(framesOf(next).map(f => [f.x, f.width]), framesOf(p).map(f => [f.x, f.width]));
});

test('DS-15 解绑中间节点的同次编辑只传播到下游，不反写原始分支', () => {
  const next = applyChange(linkedProject(), draft => {
    const middle = draft.boards[1].frames[0];
    delete middle.linkedTo;
    middle.html = '<main>仅宽屏</main>';
  });
  const [root, , tablet, desktop] = framesOf(next);
  assert.doesNotMatch(root.html, /仅宽屏/);
  assert.match(tablet.html, /仅宽屏/);
  assert.equal(desktop.html, tablet.html);
  assert.equal(desktop.linkedTo, 'tablet');
});

test('DS-15 同一事务对两个共享视口写入不同内容时整体回滚，独立画布也不部分提交', () => {
  const p = linkedProject(), before = structuredClone(p);
  assert.throws(() => applyChange(p, draft => {
    draft.boards[0].frames[1].width = 2048;
    draft.boards[0].frames[0].html = '<main>窄屏</main>';
    draft.boards[1].frames[1].html = '<main>宽屏</main>';
  }), /关联画布冲突/);
  assert.deepEqual(p, before);
});

test('DS-15 共享源下游被锁定时拒绝同步写入，但不阻止上游独立调整视口尺寸', () => {
  const p = linkedProject();
  p.boards[1].frames[1].locked = true;
  assert.throws(() => applyChange(p, draft => { draft.boards[0].frames[0].html = '<p>更新</p>'; }), /对象已锁定: desktop/);
  const next = applyChange(p, draft => { draft.boards[0].frames[0].width = 390; });
  assert.deepEqual(framesOf(next).map(f => f.width), [390, 100, 768, 1440]);
});

test('DS-12 删除源画布只清除相关连线、流程和批注锚点，保留跨板下游的有效关联', () => {
  const p = linkedProject(), board = p.boards[0];
  const comment = { ...item('comment', 'review'), targetId: 'source' };
  p.boards[1].items.push(comment);
  p.flows.push({ id: 'f1', name: '发现', start: 'source' }, { id: 'f2', name: '路线', start: 'tablet' });
  connect(p, 'source', 'desktop', undefined, 'out');
  connect(p, 'independent', 'source', undefined, 'in');
  connect(p, 'tablet', 'desktop', undefined, 'local');
  removeSelection(p, { boardId: board.id, frameId: 'source' });
  assert.deepEqual(ids(p.links), ['local']);
  assert.deepEqual(ids(p.flows), ['f2']);
  assert.equal(comment.targetId, undefined);
  assert.deepEqual(p.boards[1].frames.map(f => f.linkedTo), [undefined, 'tablet']);
});

test('DS-41 重连跨板边拒绝冒用来源与隐藏目标，成功后清理旧目标元素而保留触发条件', () => {
  const p = linkedProject();
  connect(p, 'source', 'tablet', 'cta', 'edge');
  Object.assign(p.links[0], { targetElement: 'old', trigger: 'delay', delay: 700 });
  const saved = structuredClone(p.links);
  assert.equal(connect(p, 'independent', 'desktop', undefined, 'new', 'edge'), false);
  p.boards[1].frames[1].hidden = true;
  assert.equal(connect(p, 'source', 'desktop', undefined, 'new', 'edge'), false);
  assert.deepEqual(p.links, saved);
  delete p.boards[1].frames[1].hidden;
  assert.equal(connect(p, 'source', 'desktop', undefined, 'new', 'edge'), true);
  const { targetElement, ...rest } = saved[0];
  assert.equal(targetElement, 'old');
  assert.deepEqual(p.links, [{ ...rest, to: 'desktop' }]);
});

test('DS-41 反向竖直连线落到目标底边，悬空拖线仍终止于指针而非假想矩形', () => {
  const source = frame('from', 20, 300, 80, 120), target = frame('to', 20, -80, 100, 75);
  const linked = curve(source, target), dragging = curve(source, { x: 70, y: -80 });
  assert.match(linked.path, /^M60,300 C.*70,-5$/);
  assert.match(dragging.path, /^M60,300 C.*70,-80$/);
  assert.ok(linked.y > dragging.y);
});

test('DS-13 跨画板采用方案仅替换同组胜者，无组画布不能撤销已有采用状态', () => {
  const p = linkedProject(), [a, b, c, d] = framesOf(p);
  a.variantGroup = c.variantGroup = 'v1';
  b.variantGroup = 'v2';
  a.adopted = b.adopted = true;
  adoptVariant(p, c);
  adoptVariant(p, d);
  assert.deepEqual(framesOf(p).map(f => f.adopted), [false, true, true, undefined]);
});
