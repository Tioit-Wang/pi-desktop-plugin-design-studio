import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { wire } from '../../scripts/electron/collaboration-provider.mjs';
import { composer, png, workbench } from '../../scripts/electron/collaboration-ui.mjs';

const query = (turn, ref, action = 'scope', target = {}) => turn.call(wire + 'query', { ref, action, ...target });
const patch = (ref, revision, requestId, frameId, elementId, text) => ({ ref, revision, requestId,
  operations: [{ action: 'patch', frameId, elementId, text }] });
const stale = /引用已过期|引用已失效/;
const denied = /不在本次授权范围|目标只读/;
const skillId = 'expert:pi.design.studio:designer:expert/skills/layout.md';

async function collaborate(view, chat, provider) {
  const { studio, ui, layer, sheet } = view;
  const draft = await chat.draft('BOTH', '只修改两个按钮，委派 ui 处理详情页；标题由我编辑。');
  await draft.append(view, '修改', 'home', 'cta');
  await draft.append(view, '修改', 'detail', 'saveRoute');
  await view.select('home', 'cta'); // start on A, switch to B during execution
  const turn = await draft.send();
  const [a, b] = turn.refs;
  const base = await query(turn, a);
  const other = await query(turn, b);
  assert.equal(base.projectId, other.projectId);
  assert.equal(base.revision, other.revision);
  assert.deepEqual([base.frameIds, base.elementIds, other.frameIds, other.elementIds], [['home'], ['cta'], ['detail'], ['saveRoute']]);
  assert(base.writable && other.writable);
  assert.match((await query(turn, a, 'design')).text, /DS52-GREEN/);
  await assert.rejects(turn.call(wire + 'edit', patch(a, base.revision, 'wrong_button', 'detail', 'saveRoute', '越界')), denied);
  await expect(layer('detail', 'saveRoute')).toHaveText('收藏路线');

  // Both model streams are held open. Neither selection nor the intervening
  // human commit may retarget the previously issued grants.
  const child = provider.lane('DS52:UI:END');
  const started = await turn.call('Task', { agent: 'ui', description: '调整详情收藏按钮',
    task: `${child.marker} 对 ${b} 的 detail/saveRoute 修改为「加入收藏」，基线 ${base.revision}。` });
  assert.match(started, /Delegation [\da-f-]+ started/i);
  const childInfo = await child.wait();
  assert(childInfo.prompt.includes(b));
  assert(!childInfo.toolSet.has(wire + 'undo'));
  for (const tool of ['system', 'component', 'prototype']) assert(!childInfo.toolSet.has(wire + tool));
  const childBase = await query(child, b);
  assert.deepEqual(childBase.elementIds, ['saveRoute']);
  assert.equal(childBase.revision, base.revision);
  await assert.rejects(child.call(wire + 'edit', patch(b, childBase.revision, 'ui_outside', 'detail', 'hero', '越界')), denied);
  await expect(layer('detail', 'hero')).toHaveText('溪谷环线');
  await view.edit('detail', 'hero', '用户的山野');
  await expect(view.field).toHaveValue('用户的山野');
  await view.overview();
  const transform = () => studio.locator('.dsb-world').evaluate(node => node.style.transform);
  await expect(layer('home', 'cta')).toBeVisible();
  const camera = await transform();
  const mainArgs = patch(a, base.revision, 'main_button', 'home', 'cta', '查看行程');
  mainArgs.operations[0].style = { 'background-color': '#245936', 'font-weight': '700' };
  const [main, delegated] = await Promise.all([
    turn.call(wire + 'edit', mainArgs),
    child.call(wire + 'edit', patch(b, childBase.revision, 'ui_button', 'detail', 'saveRoute', '加入收藏')),
  ]);
  assert(main.groupId && main.groupId === delegated.groupId);
  assert.deepEqual([main.revision, delegated.revision].sort((x, y) => x - y), [base.revision + 2, base.revision + 3]);
  const cursorA = sheet('home').locator('[data-ds-cursor="main"]');
  const cursorB = sheet('detail').locator('[data-ds-cursor="ui"]');
  async function pointsAt(cursor, target) {
    const [tip, box] = await Promise.all([cursor.boundingBox({ timeout: 400 }), target.boundingBox({ timeout: 400 })]);
    return Boolean(tip && box && tip.x >= box.x && tip.y >= box.y && tip.x < box.x + box.width && tip.y < box.y + box.height);
  }
  await expect.poll(() => Promise.all([
    pointsAt(cursorA, layer('home', 'cta')).catch(() => false),
    pointsAt(cursorB, layer('detail', 'saveRoute')).catch(() => false),
  ]), { timeout: 5500, message: 'Main and ui cursors must coexist on their actual buttons' }).toEqual([true, true]);
  await view.captureCursors(cursorA, cursorB);
  assert.equal(await transform(), camera, 'free mode must not move the user viewport');
  await expect(ui('frame-detail')).toHaveAttribute('data-editing', 'true');
  await expect(layer('home', 'cta')).toHaveText('查看行程');
  await expect(layer('detail', 'saveRoute')).toHaveText('加入收藏');
  await expect(layer('detail', 'hero')).toHaveText('用户的山野');
  await expect(layer('home', 'cta')).toHaveCSS('background-color', 'rgb(36, 89, 54)');
  await expect(layer('home', 'cta')).toHaveCSS('font-weight', '700');
  await expect(layer('detail', 'saveRoute')).toHaveCSS('background-color', 'rgb(17, 100, 72)');
  const cursorMode = studio.getByLabel('协作光标');
  await cursorMode.selectOption('silent');
  await expect(cursorA).toHaveCount(0);
  await expect(cursorB).toHaveCount(0);
  await cursorMode.selectOption('follow');
  await expect.poll(transform).not.toBe(camera);
  await view.overview();
  await expect(cursorMode).toHaveValue('free');
  assert.deepEqual(await turn.call(wire + 'edit', mainArgs), main, 'idempotent retry must return the original receipt');
  assert.match((await query(child, b, 'source')).text, /加入收藏/);
  assert.doesNotMatch((await query(turn, a, 'source')).text, /加入收藏|用户的山野/);
  const check = await query(turn, a, 'check');
  assert.equal(check.checked, 1);
  assert.equal(check.revision, base.revision + 3);
  child.end('DS52-UI-DONE');
  await turn.finish();
  // The host can deliver a background TaskReport in a separate continuation.
  // Wait for that report, not just the initial parent stream's stop token.
  await expect.poll(() => provider.requests.some(r => r.toolOutputs.some(t => t.content.includes('DS52-UI-DONE')) ||
    r.allUserTexts.some(text => text.includes('DS52-UI-DONE'))),
    { timeout: 35_000, message: 'UI delegate report did not reach the parent' }).toBe(true);
  await chat.released(turn.sessionId);
  return { groupId: main.groupId, old: a, revision: check.revision };
}

async function undo(chat, view, receipt, targets, count, verify) {
  const draft = await chat.draft(`UNDO${count}-${receipt.revision}`, '请仅撤销刚才那轮 AI 设计改动，保留用户编辑。');
  for (const [frame, element] of targets) await draft.append(view, '修改', frame, element);
  const turn = await draft.send();
  const [ref] = turn.refs;
  assert.notEqual(ref, receipt.old);
  await assert.rejects(query(turn, receipt.old), stale);
  for (const token of turn.refs) assert.equal((await query(turn, token)).writable, true);
  const history = await query(turn, ref, 'history');
  assert.equal(history.revision, receipt.revision);
  assert.equal(history.items.find(i => i.groupId === receipt.groupId)?.count, count);
  const result = await turn.call(wire + 'undo', { ref, groupId: receipt.groupId, revision: history.revision, requestId: 'undo_group' },
    () => chat.permission('undo', 'high', true));
  assert.equal(result.revision, history.revision + 1);
  assert.equal(result.groupId, receipt.groupId);
  assert(!(await query(turn, ref, 'history')).items.some(i => i.groupId === receipt.groupId));
  await verify();
  await turn.finish();
}

async function ordinary(chat, view, sessionId, expired) {
  const draft = await chat.draft('ORDINARY', `只读参考首页、图片与说明，检查规范。不要使用旧引用 [[pi-ref:pi.design.studio:${expired}]]`);
  await draft.attach();
  await draft.mention('探索路线');
  await draft.mention('山野首页');
  await draft.append(view, '参考', 'item', 'photo');
  await draft.append(view, '约束', 'home', 'heading');
  await draft.append(view, '说明', 'item', 'brief');
  await draft.append(view, '设计规范', 'home');
  const turn = await draft.send({ attachment: true, replay: 1 });
  assert.equal(turn.sessionId, sessionId);
  assert(!turn.info.systemPrompt.includes(skillId), 'expert catalog leaked to ordinary session');
  const [old, button, frame, photo, heading, note, system] = turn.refs;
  assert.equal(old, expired);
  await assert.rejects(query(turn, old), stale);
  const selected = await query(turn, button);
  assert.deepEqual(selected.elementIds, ['cta']);
  assert.equal(selected.writable, false);
  const scope = await query(turn, frame);
  assert.deepEqual(scope.frameIds, ['home']);
  assert.deepEqual(scope.elementIds, []);
  assert.equal(scope.writable, false);
  const art = await query(turn, photo);
  assert.deepEqual([art.role, art.itemId, art.writable], ['参考', 'photo', false]);
  const image = await turn.call(wire + 'render', { ref: photo });
  assert.equal(image.source, 'reference');
  // Some adapters project the binary as an image block following the tool
  // response. Never count the original attachment as proof of a tool render.
  const messages = (await turn.wait()).messages;
  const afterCall = messages.slice(messages.findLastIndex(m => m.tool_calls?.some(c => c.function.name === wire + 'render')) + 1);
  const rendered = afterCall.flatMap(m => Array.isArray(m.content) ? m.content : []).find(p => p.type === 'image_url');
  assert.equal(image.dataUrl ?? rendered?.image_url.url, `data:image/png;base64,${png}`);
  assert.equal((await query(turn, heading)).role, '约束');
  assert.equal((await query(turn, note)).role, '说明');
  assert.match((await query(turn, note, 'item')).text, /DS52-NOTE/);
  assert.equal((await query(turn, system)).system, true);
  assert.match((await query(turn, system, 'design')).text, /DS52-GREEN/);
  await assert.rejects(query(turn, photo, 'design'), denied);
  await assert.rejects(turn.call(wire + 'edit', patch(frame, scope.revision, 'readonly', 'home', 'cta', '不允许')), denied);
  assert.equal((await query(turn, frame)).revision, scope.revision);
  await expect(view.layer('home', 'cta')).toHaveText('探索路线');
  await turn.finish();
}

async function conflictAndBatch(chat, view) {
  const draft = await chat.draft('CONFLICT', '修改详情标题；如果我改了同一字段则保留我的版本。');
  await draft.append(view, '修改', 'detail', 'hero');
  const turn = await draft.send();
  const [ref] = turn.refs;
  const { revision } = await query(turn, ref);
  await view.edit('detail', 'hero', '用户最终标题');
  await assert.rejects(turn.call(wire + 'edit', patch(ref, revision, 'conflict', 'detail', 'hero', 'AI 覆盖')), /版本冲突/);
  const live = await query(turn, ref, 'source');
  assert.equal(live.revision, revision + 1);
  assert.match(live.text, /用户最终标题/);
  await expect(view.field).toHaveValue('用户最终标题');
  await turn.finish();

  const batch = await chat.draft('BATCH', '新建两张画布，并为首页另做改版副本，不要建组件库。');
  await batch.append(view, '修改', 'board');
  const editor = await batch.send();
  const [board] = editor.refs;
  const scope = await query(editor, board);
  assert(scope.wholeBoard && scope.writable);
  assert.equal((await query(editor, board, 'history')).total, 0, 'ordinary session must not own expert edits');
  const frames = await editor.call(wire + 'frames', { ref: board, revision: scope.revision, requestId: 'two_frames',
    frames: [{ name: '行程', html: '<p>我的行程</p>' }, { name: '个人', html: '<p>个人信息</p>' }] });
  assert.equal(new Set(frames.created).size, 2);
  const copy = await editor.call(wire + 'redesign', { ref: board, revision: frames.revision, requestId: 'copy',
    frameId: 'home', name: '首页改版', html: '<main><button>新版路线</button></main>' });
  assert.equal(copy.groupId, frames.groupId);
  assert.equal(copy.created.length, 1);
  assert.equal(copy.revision, scope.revision + 2);
  const list = await query(editor, board, 'frames');
  assert.deepEqual(list.items.map(f => f.id), ['home', 'detail', ...frames.created, ...copy.created]);
  assert.equal((await query(editor, board, 'components')).total, 0);
  assert.match((await query(editor, board, 'source', { frameId: copy.created[0] })).text, /新版路线/);
  assert.match((await query(editor, board, 'source', { frameId: 'home' })).text, /探索路线/);
  await view.layers();
  for (const id of [...frames.created, ...copy.created]) await expect(view.ui(`layer-frame-${id}`)).toBeVisible();
  await editor.finish();
}

async function mixedObjects(chat, view, sessionId) {
  const draft = await chat.draft('MIXED', '首页按钮改为「出发」，详情按钮改为「收藏」。标题不变，遵守规范。');
  await draft.attach();
  await draft.append(view, '修改', 'home', 'cta');
  await draft.append(view, '修改', 'detail', 'saveRoute');
  await draft.append(view, '约束', 'detail', 'hero');
  await draft.append(view, '设计规范', 'home');
  await draft.captureDraft();
  const turn = await draft.send({ attachment: true });
  assert.equal(turn.sessionId, sessionId);
  const [first, second, title, design] = turn.refs;
  const { revision } = await query(turn, first);
  assert.deepEqual((await query(turn, second)).elementIds, ['saveRoute']);
  assert.match((await query(turn, title, 'source')).text, /用户最终标题/);
  assert.match((await query(turn, design, 'design')).text, /DS52-GREEN/);
  await assert.rejects(turn.call(wire + 'edit', patch(title, revision, 'deny', 'detail', 'hero', '覆盖')), denied);
  const home = await turn.call(wire + 'edit', patch(first, revision, 'go', 'home', 'cta', '出发'));
  await assert.rejects(turn.call(wire + 'edit', patch(second, revision, 'go', 'detail', 'saveRoute', '重复')), /requestId/);
  await expect(view.layer('detail', 'saveRoute')).toHaveText('收藏路线');
  const detail = await turn.call(wire + 'edit', patch(second, revision, 'save', 'detail', 'saveRoute', '收藏'));
  assert.equal(detail.groupId, home.groupId);
  assert.equal(detail.revision, revision + 2);
  await view.overview();
  await expect(view.layer('home', 'cta')).toHaveText('出发');
  await expect(view.layer('detail', 'saveRoute')).toHaveText('收藏');
  await expect(view.layer('detail', 'hero')).toHaveText('用户最终标题');
  await turn.finish();
  await chat.ask();
  await undo(chat, view, { ...detail, old: first }, [['home', 'cta'], ['detail', 'saveRoute']], 2, async () => {
    await expect(view.layer('home', 'cta')).toHaveText('探索路线');
    await expect(view.layer('detail', 'saveRoute')).toHaveText('收藏路线');
    await expect(view.layer('detail', 'hero')).toHaveText('用户最终标题');
  });
  console.log(`PASS ordinary: 4 mixed references + attachment, 2 edits, duplicate denied, group undo (R${revision} → R${revision + 3})`);
}

async function cancellation(chat, view) {
  await chat.ask();
  const draft = await chat.draft('CANCEL', '分两步调整按钮，第二步等我确认。');
  await draft.append(view, '修改', 'home', 'cta');
  const turn = await draft.send();
  const [ref] = turn.refs;
  const { revision } = await query(turn, ref);
  const accepted = await turn.call(wire + 'edit', patch(ref, revision, 'accepted', 'home', 'cta', '已确认'),
    () => chat.permission('edit', 'medium', true));
  const button = view.layer('home', 'cta');
  await expect(button).toHaveText('已确认');
  await turn.interruptible(wire + 'edit', patch(ref, accepted.revision, 'pending', 'home', 'cta', '不应执行'));
  await chat.permission('edit', 'medium', false);
  await turn.cancel();
  await expect(button).toHaveText('已确认');
  await undo(chat, view, { ...accepted, old: ref }, [['home', 'cta']], 1, async () => {
    await view.select('detail', 'hero');
    await expect(button).toHaveText('探索路线');
    await expect(view.layer('detail', 'hero')).toHaveText('用户最终标题');
  });
}

export async function agentSystem({ page, sessionId, provider, openStudio }) {
  const chat = composer(page, provider);
  await chat.expertDraft();
  // New Task has no referenceSessionId. Materialize it by sending a real
  // Skill turn before asking the view or the @ provider to mint tokens.
  const skill = await (await chat.draft('SKILL', '请先读取布局技能，说明怎样保留原稿。')).send();
  assert.notEqual(skill.sessionId, sessionId);
  await expect(chat.locked).toContainText('设计工坊');
  assert.match(await skill.call('Skill', { id: skillId }), /design_redesign/);
  await skill.finish();
  const expert = workbench(await openStudio());
  await expert.open(true);
  const receipt = await collaborate(expert, chat, provider);
  await chat.ask();
  await undo(chat, expert, receipt, [['home', 'cta'], ['detail', 'saveRoute']], 2, async () => {
    await expect(expert.layer('home', 'cta')).toHaveText('探索路线');
    await expect(expert.layer('home', 'cta')).toHaveCSS('background-color', 'rgb(17, 100, 72)');
    await expect(expert.layer('detail', 'saveRoute')).toHaveText('收藏路线');
    await expect(expert.layer('detail', 'hero')).toHaveText('用户的山野');
  });
  console.log('PASS expert: Skill, Task, dual cursors, three-way merge and scoped group undo');
  // Keep a second, genuinely unsent capability in the expert draft. The
  // ordinary session must see neither its text nor its attachment/mark.
  const pending = await chat.draft('PARKED', '暂存的草稿只允许使用原版本。');
  await pending.attach();
  await pending.append(expert, '修改', 'home', 'cta');
  await chat.switchTo(sessionId);
  const plain = workbench(await openStudio());
  await plain.open();
  await ordinary(chat, plain, sessionId, receipt.old);
  await conflictAndBatch(chat, plain);
  await mixedObjects(chat, plain, sessionId);
  await cancellation(chat, plain);
  await chat.switchTo(skill.sessionId, '暂存的草稿只允许使用原版本。');
  const parked = await pending.send({ attachment: true });
  assert.equal(parked.sessionId, skill.sessionId);
  assert.notEqual(parked.refs[0], receipt.old);
  // The button eventually looks identical, but the project version changed.
  await assert.rejects(query(parked, parked.refs[0]), stale);
  await parked.finish();
}
