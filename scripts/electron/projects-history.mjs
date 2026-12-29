import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { board, copyProject, dataRoot, frameFile, index, json, screenshot, text, tree, verifyFiles, workbench } from './projects-ui.mjs';

const logo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="45" height="30"><rect width="45" height="30" fill="teal"/></svg>');
const login = `<meta charset="utf-8"><main data-ds-id="main"><h2 data-ds-id="heading">欢迎登录</h2><p data-ds-id="intro">请使用账号</p><img data-ds-id="logo" alt="徽标" src="${logo}"></main>`;
const detail = '<meta charset="utf-8"><h2 data-ds-id="detail-title">详情</h2>';

// An old open-file document supplied by the user, not a controller or storage fixture.
export function legacy(dir, id, name, extraAssets = []) {
  mkdirSync(dir);
  const page = { x: 0, y: 0, width: 240, height: 300 };
  writeFileSync(join(dir, 'project.json'), JSON.stringify({ version: 0, id, name,
    assets: [{ id: 'logo', name: '徽标', kind: 'svg', data: logo }, ...extraAssets],
    frames: [{ ...page, id: 'login', name: '登录', html: login },
      { ...page, x: 290, id: 'detail', name: '详情', html: detail }] }));
}

async function version(run, label, delivery) {
  const { ui, studio } = workbench(run);
  await ui('history').click();
  await ui('version-name').fill('   ');
  await expect(ui('save-version')).toBeDisabled();
  await ui('version-name').fill(label);
  if (delivery) await studio.locator('.hv-root').getByRole('checkbox').check();
  await ui('save-version').click();
  const catalog = join(dataRoot(run), 'history', 'snapshots.json');
  await expect.poll(() => existsSync(catalog) && json(catalog).entries.some(e =>
    e.projectId === 'travel' && e.name === label && e.kind === (delivery ? 'delivery' : 'auto'))).toBe(true);
  await ui('history-close').click();
}

async function offline(dir) {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(frameFile(dir, 'login')).href);
    await expect(page.getByRole('heading')).toHaveText('欢迎登录');
    await expect(page.getByAltText('徽标')).toHaveJSProperty('naturalWidth', 45);
    await expect(page.getByAltText('徽标')).toHaveAttribute('src', '../../assets/logo.svg');
    await page.goto(pathToFileURL(frameFile(dir, 'detail')).href);
    await expect(page.getByRole('heading')).toHaveText('详情');
    await expect(page.locator('button')).toHaveText('登录');
  } finally { await browser.close(); }
}

// DS-06/09/10: the first real edit migrates a flat legacy file. Compare two
// persisted named versions, then check restore/undo against both independent files.
export async function history(run) {
  const w = workbench(run);
  const { studio, ui, button, select, sheet, saved, home, pick, forget, toast } = w;
  const name = '旅行服务', root = join(run.runRoot, 'legacy'), moved = join(run.runRoot, '迁移工程');
  legacy(root, 'travel', name);
  await pick(root);
  await w.opened(name);
  await expect(sheet.locator('h2')).toHaveText('欢迎登录');
  assert.equal(index(root).version, 0);
  await ui('add-text').click();
  await saved();
  assert.equal(verifyFiles(root).id, 'travel');
  const a = frameFile(root, 'login'), b = frameFile(root, 'detail');
  const original = text(a);
  const firstManifest = index(root);
  assert.match(original, /\.\.\/\.\.\/assets\/logo\.svg/);
  assert.match(original, /双击编辑文字/);
  await version(run, '登录初稿', true);
  await ui('add-element').click();
  await ui('insert-input').click();
  await saved();
  await select('detail');
  await ui('add-element').click();
  await ui('insert-button').click();
  await saved();
  const current = [text(a), text(b)];
  const secondManifest = verifyFiles(root);
  assert.match(current[0], /<input/);
  assert.match(current[1], /<button/);
  await version(run, '登录二稿', false);
  await ui('history').click();
  const panel = studio.locator('.hv-root');
  const row = label => panel.locator('aside button').filter({ hasText: label });
  await row('登录初稿').click();
  const compare = panel.getByLabel('对照版本');
  const secondVersion = await compare.locator('option').filter({ hasText: '登录二稿' }).getAttribute('value');
  assert(secondVersion);
  await compare.selectOption(secondVersion);
  await expect(compare).toHaveValue(secondVersion);
  await panel.getByLabel('对比画布').selectOption('login');
  await expect(panel.frameLocator('iframe[title="A 历史画布"]').locator('h2')).toHaveText('欢迎登录');
  await expect(panel.frameLocator('iframe[title="A 历史画布"]').locator('input')).toHaveCount(0);
  await expect(panel.frameLocator('iframe[title="B 对照画布"]').locator('input')).toHaveCount(1);
  await expect(panel.frameLocator('iframe[title="B 对照画布"]').locator('input')).toBeVisible();
  await expect(panel.frameLocator('iframe[title="A 历史画布"]').getByAltText('徽标')).toHaveJSProperty('naturalWidth', 45);
  await screenshot(studio, 'history');
  await button('结构差异', panel).click();
  for (const id of ['login', 'detail']) await expect(panel.locator('.hv-scroll')).toContainText(id);
  await button('源码对照', panel).click();
  await expect(panel.locator('pre').last().locator('mark')).toContainText('账号');
  await expect(panel.getByLabel('恢复范围')).toHaveValue('frame');
  await button('检查影响', panel).click();
  await expect(panel.locator('.hv-review')).toContainText('画布 登录');
  await expect(panel.locator('.hv-review')).not.toContainText('画布 详情');
  await button('确认恢复', panel).click();
  await saved();
  assert.deepEqual([text(a), text(b)], [original, current[1]]);
  const restored = verifyFiles(root);
  const loginPath = 'frames/login/index.html';
  assert.deepEqual(restored, { ...secondManifest, updatedAt: restored.updatedAt, revision: secondManifest.revision + 1,
    checksums: { ...secondManifest.checksums, [loginPath]: firstManifest.checksums[loginPath] } });
  await ui('history-close').click();
  await ui('undo').click();
  await saved();
  assert.deepEqual([text(a), text(b)], current);
  const undone = verifyFiles(root);
  assert.deepEqual(undone, { ...secondManifest, updatedAt: undone.updatedAt, revision: restored.revision + 1 });
  await ui('history').click();
  await button('存储分析', panel).click();
  await expect(panel.locator('.hv-scroll')).toContainText('满 30 天');
  await expect(panel.locator('.hv-scroll')).toContainText('去重素材 1 个');
  const delivered = tree(root);
  const stats = await panel.locator('.hv-scroll').innerText();
  await button('清理离屏画布缓存').click();
  await expect(toast).toContainText('当前画布和历史不变');
  assert.equal(await panel.locator('.hv-scroll').innerText(), stats);
  assert.deepEqual(tree(root), delivered, 'cache purge must not modify project assets or history');
  await button('清理过期操作').click();
  await expect(toast).toContainText('保留命名和交付版本');
  await ui('history-close').click();
  await home();
  await forget(name);
  assert.deepEqual(tree(root), delivered);
  await studio.reload();
  await ui('new-project').waitFor();
  await expect(w.card(name)).toHaveCount(0);
  copyProject(root, moved);
  assert.deepEqual(tree(moved), delivered);
  await offline(moved);
  await pick(moved);
  await w.opened(name);
  await select('login');
  await expect(sheet.getByAltText('徽标')).toHaveJSProperty('naturalWidth', 45);
  await expect(sheet.locator('input')).toHaveCount(1);
  await ui('history').click();
  await expect(row('登录初稿')).toHaveCount(1);
  await expect(row('登录二稿')).toHaveCount(1);
  await expect(compare.locator('option[value="base"]')).toHaveCount(1);
  await row('登录二稿').click();
  await compare.selectOption('base');
  await panel.getByLabel('对比画布').selectOption('detail');
  await expect(panel.frameLocator('iframe[title="A 历史画布"]').locator('button')).toHaveText('登录');
  await expect(panel.frameLocator('iframe[title="B 对照画布"]').locator('h2')).toHaveText('详情');
  await expect(panel.frameLocator('iframe[title="B 对照画布"]').locator('button')).toHaveCount(0);
  await ui('history-close').click();
  await home();
  await forget(name);
  await studio.reload();
  await ui('new-project').waitFor();
  await expect(w.card(name)).toHaveCount(0);
  assert.deepEqual(tree(root), delivered);

  // A malformed manifest and a junction must both fail before a tab is created.
  const rejected = join(run.runRoot, 'rejected');
  copyProject(moved, rejected);
  writeFileSync(join(rejected, 'project.json'), JSON.stringify({ ...index(rejected), design: '../legacy/DESIGN.md' }));
  await pick(rejected);
  await expect(toast).toContainText(/非法工程路径|unsafe path/);
  await expect(w.card(name)).toHaveCount(0);
  const linked = join(run.runRoot, 'linked');
  copyProject(moved, linked);
  rmSync(join(linked, 'frames'), { recursive: true });
  symlinkSync(join(root, 'frames'), join(linked, 'frames'), 'junction');
  await pick(linked);
  await expect(toast).toContainText(/符号链接|unsafe link/);
  await expect(w.card(name)).toHaveCount(0);
  assert.deepEqual(tree(root), delivered);

  // Even a valid board may not point a frame at a sibling outside the grant.
  const escape = join(run.runRoot, '越界画布');
  copyProject(moved, escape);
  const layout = board(escape);
  layout.frames[0].source = '../legacy/frames/login/index.html';
  writeFileSync(join(escape, index(escape).boards[0].path), JSON.stringify(layout));
  const denied = tree(escape);
  await pick(escape);
  await expect(toast).toContainText(/unsafe path: frames\/login\/index.html/);
  await expect(ui('board-stage')).toHaveCount(0);
  await expect(w.card(name)).toHaveCount(0);
  assert.deepEqual(tree(escape), denied);
  assert.deepEqual(tree(root), delivered);

  // The watcher should see deletion and re-creation without any reload or UI edit.
  const missing = frameFile(moved, 'login');
  rmSync(missing);
  await pick(moved);
  await w.opened(name);
  await expect(toast).toContainText('当前只读');
  await expect(sheet.locator('[data-ds-id="missing-source"]')).toContainText('login');
  await select('detail');
  await expect(sheet.locator('button')).toHaveText('登录');
  await select('login');
  writeFileSync(missing, current[0]);
  await expect(sheet.locator('input')).toHaveCount(1);
  rmSync(missing);
  await expect(sheet.locator('[data-ds-id="missing-source"]')).toContainText('login');
  const damaged = tree(moved);
  await ui('add-text').click();
  await expect(studio.locator('.ws-save')).toHaveText('保存失败');
  await expect(studio.locator('.ws-save')).toHaveAttribute('title', /只读/);
  assert.deepEqual(tree(moved), damaged);
  assert.deepEqual(tree(root), delivered);
  await ui('history').click();
  await row('登录二稿').click();
  await panel.getByLabel('对比画布').selectOption('detail');
  await expect(button('检查缺页修复', panel)).toHaveCount(0);
  await panel.getByLabel('对比画布').selectOption('login');
  await button('检查缺页修复', panel).click();
  await expect(panel.locator('.hv-review')).toContainText('frames/login/index.html');
  await button('取消', panel).click();
  assert.deepEqual(tree(moved), damaged);
  await button('检查缺页修复', panel).click();
  await button('确认修复缺失画布', panel).click();
  await expect(sheet.locator('input')).toHaveCount(1);
  await ui('history-close').click();
  verifyFiles(moved);
  assert.equal(text(missing), current[0]);
  assert.equal(text(frameFile(moved, 'detail')), current[1]);
  await version(run, '缺页修复完成', false);
  await home();
  await forget(name);
  await pick(moved);
  await w.opened(name);
  await select('login');
  await expect(sheet.locator('input')).toHaveCount(1);
  await ui('history').click();
  await expect(row('缺页修复完成')).toHaveCount(1);
  await ui('history-close').click();
  console.log('PASS D05: targeted repair, cancel, confirmation, named version and reopen');
  await home();
}
