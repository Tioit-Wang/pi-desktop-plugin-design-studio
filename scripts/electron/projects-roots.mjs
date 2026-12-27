import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { board, copyProject, dataRoot, frameFile, index, json, local, text, tree, verifyFiles, workbench } from './projects-ui.mjs';

async function dragOnce(w, root) {
  const { studio, active, saved, ui } = w;
  await expect(active).toHaveAttribute('data-editing', 'false');
  await expect(ui('undo')).toBeDisabled();
  const start = board(root).frames[0];
  const box = await active.boundingBox();
  assert(box);
  const x = box.x + box.width / 2, y = box.y + box.height / 3;
  await studio.mouse.move(x, y);
  await studio.mouse.down();
  await studio.mouse.move(x + 36, y + 28, { steps: 18 });
  await studio.mouse.up();
  await expect(ui('undo')).toBeEnabled();
  await saved();
  const moved = board(root).frames[0];
  assert(moved.x > start.x && moved.y > start.y);
  assert.equal(index(root).revision, 1, 'one pointer gesture, not one revision per movement');
  await ui('undo').click();
  await expect(ui('undo')).toBeDisabled();
  await saved();
  assert.deepEqual(board(root).frames[0], start);
  await ui('redo').click();
  await saved();
  assert.deepEqual(board(root).frames[0], moved);
}

async function externalEdits(w, dir) {
  const { studio, ui, sheet, saved, button, select } = w;
  await ui('add-element').click();
  await ui('insert-heading').click();
  await ui('add-text').click();
  await saved();
  const { id } = board(dir).frames[0];
  const file = frameFile(dir, id);
  const heading = await sheet.locator('h2').getAttribute('data-ds-id');
  assert(heading);
  await select(id, heading);
  if (!await ui('editor-inspector').isVisible()) await button('属性面板').click();
  const field = ui('editor-inspector').getByLabel('文本内容', { exact: true });
  await field.fill('本地标题');
  // Commit while another writer edits a different element on the same baseline.
  // Neither the repository nor its watcher is paused or invoked by this test.
  const other = text(file).replace('双击编辑文字', '外部正文');
  assert.match(other, /外部正文/);
  await field.press('Control+Enter');
  writeFileSync(file, other);
  await studio.keyboard.press('Control+s');
  await expect(w.toast).toHaveText('工程已保存');
  await expect(sheet.locator('h2')).toHaveText('本地标题');
  await expect(sheet.locator('p')).toHaveText('外部正文');
  await saved();
  await expect.poll(() => text(file)).toMatch(/本地标题.*外部正文/s);
  verifyFiles(dir);
  if (await ui('editor-inspector').isVisible()) await button('属性面板').click();

  // Keep an invalid source draft open across a real external replacement. Ctrl+S
  // may not publish a partial page, and the conflict must retain both versions.
  await ui('mode-source').click();
  const editor = ui('source-editor'), code = editor.locator('.cm-content');
  const previous = text(file);
  await code.click();
  await code.press('Control+a');
  await studio.keyboard.insertText(previous.replace('本地标题', '本地未完成').replace('</main>', ''));
  await expect(editor.getByRole('alert')).toContainText('未闭合');
  await code.press('Control+s');
  assert.equal(text(file), previous);
  const remote = previous.replace('本地标题', '磁盘标题');
  const temp = join(dir, 'external.html');
  writeFileSync(temp, remote);
  renameSync(temp, file);
  await expect(editor.getByRole('alert')).toContainText('草稿未覆盖新版本');
  await expect(code).toContainText('本地未完成');
  await expect(sheet.locator('h2')).toHaveText('磁盘标题');
  await expect(button('应用', editor)).toBeDisabled();
  await button('还原到有效版本', editor).click();
  await expect(code).toContainText('磁盘标题');
  assert.equal(text(file), remote);
  await ui('mode-design').click();
  await select(id, heading);
  if (!await ui('editor-inspector').isVisible()) await button('属性面板').click();
  await field.fill('本地并发修改');
  const concurrent = remote.replace('磁盘标题', '外部并发修改');
  await field.press('Control+Enter');
  writeFileSync(file, concurrent);
  await studio.keyboard.press('Control+s');
  await expect(studio.locator('.ws-save')).toHaveText('保存失败');
  await expect(studio.locator('.ws-save')).toHaveAttribute('title', /冲突|conflict/);
  await expect(sheet.locator('h2')).toHaveText('本地并发修改');
  await expect(w.toast).toBeHidden({ timeout: 10_000 });
  await ui('save').click();
  await expect(w.toast).toContainText(/冲突|conflict/);
  assert.equal(text(file), concurrent, 'retry must not overwrite conflicting disk edits');
}

// DS-03/07/08/50: workspace and a second, user-selected root coexist. Replacing
// the granted directory invalidates its identity; a new folder at the same path
// must not inherit the authorization. An independent live project must still save.
export async function roots(run) {
  const w = workbench(run);
  const { ui, pick, create, home, card, toast, switchTo, sheet, saved } = w;
  const a = '工作区稿', b = '外部稿';
  const parent = join(run.runRoot, '授权目录'), old = join(run.runRoot, '原授权目录');
  const first = join(run.projectPath, 'design-studio', a), second = join(parent, 'design-studio', b);
  mkdirSync(parent);
  const cardsBeforeCancel = await ui('project-card').count();
  await pick(null);
  await pick(parent);
  await expect(toast).toContainText('请选择完整工程目录');
  assert.deepEqual(readdirSync(parent), []);
  await expect(ui('project-card')).toHaveCount(cardsBeforeCancel);
  await expect(ui('board-stage')).toHaveCount(0);
  await create(a, 'workspace');
  assert.equal(verifyFiles(first).name, a);
  await dragOnce(w, first);
  await home();
  await create(b, 'folder', parent);
  assert.equal(verifyFiles(second).name, b);
  const pristine = tree(second);
  await switchTo(a);
  await ui('add-text').click();
  await saved();
  assert.match(text(frameFile(first, board(first).frames[0].id)), /双击编辑文字/);
  assert.deepEqual(tree(second), pristine);
  await home();
  await w.forget(b);
  assert.deepEqual(tree(second), pristine);
  const fileB = frameFile(second, board(second).frames[0].id);
  writeFileSync(fileB, text(fileB).replace('</main>', '<h2 data-ds-id="outside">撤权后修改</h2></main>'));
  const fileA = frameFile(first, board(first).frames[0].id);
  writeFileSync(fileA, text(fileA).replace('双击编辑文字', '监听仍生效'));
  await w.open(a);
  await expect(sheet.locator('p')).toHaveText('监听仍生效');
  await expect(w.tab(b)).toHaveCount(0);
  await home();
  await expect(card(b)).toHaveCount(0);
  await pick(second);
  await w.opened(b);
  await expect(sheet.locator('h2')).toHaveText('撤权后修改');
  const authorized = tree(second);
  // Windows disallows renaming an ancestor of watched directories. Revoke
  // through the UI first there; root identity changes are also host unit-tested.
  if (process.platform === 'win32') {
    await home();
    await w.forget(b);
    await w.open(a);
  }
  renameSync(parent, old);
  copyProject(join(old, 'design-studio', b), second);
  writeFileSync(join(parent, 'untouched.txt'), 'not authorized');
  const replacement = tree(parent);
  // If the directory watcher already noticed the replacement, it may drop B
  // before the gesture. Otherwise a write must trigger the same access check.
  if (await w.tab(b).isVisible()) {
    const editor = w.studio.locator('.ws-editor').filter({ has: w.studio.locator(`.ws-tab[aria-current="true"] button[title="${b}"]`) });
    await editor.getByTestId('add-text').click();
  }
  await expect(w.tab(b)).toHaveCount(0);
  if (process.platform !== 'win32') await expect(toast).toContainText(/授权已撤销|目录无法访问|目录已替换/);
  else await expect(w.tab(b)).toHaveCount(0);
  assert.deepEqual(tree(parent), replacement);
  assert.deepEqual(tree(join(old, 'design-studio', b)), authorized);
  await w.opened(a);
  const beforeUndo = index(first).revision;
  // Establish a durable checkpoint of the external edit. A named version must
  // not consume an undo step; it also gives subsequent saves a distinct label.
  const checkpoint = '工作区外改检查点';
  const catalog = join(dataRoot(run), 'history', 'snapshots.json');
  await ui('history').click();
  await ui('version-name').fill(checkpoint);
  await ui('save-version').click();
  await expect.poll(() => existsSync(catalog) && json(catalog).entries.some(entry =>
    entry.name === checkpoint && entry.projectId === index(first).id && entry.revision === beforeUndo)).toBe(true);
  await ui('history-close').click();
  await ui('undo').click();
  await saved();
  await expect(sheet.locator('p')).toHaveText('双击编辑文字');
  await expect.poll(() => index(first).revision).toBe(beforeUndo + 1);
  assert.match(text(fileA), /双击编辑文字/);
  await ui('undo').click();
  await saved();
  await expect.poll(() => index(first).revision).toBe(beforeUndo + 2);
  assert.doesNotMatch(text(fileA), /双击编辑文字|监听仍生效/);
  await expect(sheet.locator('main')).toBeEmpty();
  await externalEdits(w, first);
  await home();
  await expect(card(b)).toHaveCount(0);
  const unchanged = tree(first);
  return async restarted => {
    const next = workbench(restarted);
    for (const name of [a, b]) await expect(next.card(name)).toHaveCount(0);
    assert.deepEqual(tree(first), unchanged);
    assert.deepEqual(tree(parent), replacement);
    assert.deepEqual(tree(join(old, 'design-studio', b)), authorized);
    await next.pick(first);
    await next.opened(a);
    await expect(next.sheet.locator('h2')).toHaveText('外部并发修改');
    await next.ui('history').click();
    const panel = next.studio.locator('.hv-root');
    await panel.locator('aside button').filter({ hasText: checkpoint }).click();
    await expect(panel.frameLocator('iframe[title="A 历史画布"]').locator('p')).toHaveText('监听仍生效');
    await expect(panel.frameLocator('iframe[title="B 对照画布"]').locator('h2')).toHaveText('外部并发修改');
    await next.ui('history-close').click();
    await next.home();
    await next.forget(a);
    assert.deepEqual(tree(first), unchanged);
    // Grant only the replacement, not its sibling at the original location.
    await next.pick(second);
    await next.opened(b);
    await expect(next.sheet.locator('h2')).toHaveText('撤权后修改');
    await next.ui('add-text').click();
    await next.saved();
    assert.equal(verifyFiles(second).revision, 1);
    assert.match(text(fileB), /撤权后修改.*双击编辑文字/s);
    assert.equal(text(join(parent, 'untouched.txt')), 'not authorized');
    assert.deepEqual(tree(join(old, 'design-studio', b)), authorized);
    assert.deepEqual(tree(first), unchanged);
    await next.home();
    await next.forget(b);
  };
}

export async function untrusted(run) {
  const { ui, studio, sheet, active, saved, home } = workbench(run);
  const input = join(run.runRoot, '陌生页面');
  mkdirSync(input);
  const bad = join(input, '越界.html');
  writeFileSync(bad, '<img src="../private.png">');
  const file = join(input, '离线卡片.html');
  const url = 'http://127.0.0.1:49371/ds-private-marker';
  writeFileSync(file, `<main><h1>可见标题</h1><img alt="禁止外连" src="${url}" onerror="document.body.textContent='事件运行'">
    <script>document.body.textContent='脚本运行'</script><iframe src="${url}"></iframe></main>`);
  const original = tree(input), requests = [];
  const observe = request => { if (request.url().startsWith(url)) requests.push(request.url()); };
  studio.on('request', observe);
  try {
    await ui('import').click();
    await ui('exchange-files').setInputFiles(bad);
    await expect(ui('exchange-import').getByRole('alert')).toContainText('依赖越出目录');
    await expect(ui('exchange-open')).toBeDisabled();
    await ui('exchange-files').setInputFiles(file);
    await expect(ui('exchange-summary')).toContainText('脚本或事件属性');
    await expect(ui('exchange-summary')).toContainText('未请求');
    await ui('exchange-open').click();
    await expect(active.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    await expect(sheet.locator('h1')).toHaveText('可见标题');
    await expect(sheet.locator('iframe, img[src], [onerror]')).toHaveCount(0);
    await expect(sheet.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /connect-src 'none'/);
    await ui('add-text').click();
    await saved();
    const dir = local(run, '离线卡片');
    const source = text(frameFile(dir, board(dir).frames[0].id));
    assert.match(source, /脚本运行/);
    assert.match(source, /双击编辑文字/);
    await home();
    assert.deepEqual(requests, []);
    assert.deepEqual(tree(input), original);
  } finally { studio.off('request', observe); }
  return () => assert.deepEqual(tree(input), original);
}
