import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

// Node 22.19 on Windows can reinterpret UTF-8 directory names in recursive cpSync.
export function copyProject(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name), target = join(to, entry.name);
    if (entry.isDirectory()) copyProject(source, target);
    else if (entry.isFile()) copyFileSync(source, target);
    else throw Error('Unexpected link in fixture');
  }
}

export async function screenshot(studio, name) {
  await studio.evaluate(() => document.fonts.ready.then(() => true));
  const path = fileURLToPath(new URL(`../../docs/reports/screens/${name}.png`, import.meta.url));
  await studio.screenshot({ path, animations: 'disabled' });
}

export const text = file => readFileSync(file, 'utf8');
export const json = file => JSON.parse(text(file));
export const index = dir => json(join(dir, 'project.json'));
export const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
export const frameFile = (dir, id) => join(dir, 'frames', id, 'index.html');
export const board = dir => json(join(dir, index(dir).boards[0].path));
export const dataRoot = run => join(run.env.PI_DESKTOP_DATA_DIR, 'plugins', 'data', 'pi.design.studio');
export const local = (run, name) => {
  const projects = join(dataRoot(run), 'projects');
  const matches = readdirSync(projects).map(id => join(projects, id)).filter(dir => index(dir).name === name);
  assert.equal(matches.length, 1, `Expected one persisted local project: ${name}`);
  return matches[0];
};

// Compare all delivered files, not just project.json. A watcher may briefly own a read lock.
export function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && e.name !== '.ds-lock').map(e => {
      const path = join(e.parentPath, e.name);
      return [relative(dir, path), digest(path)];
    }));
}
export function verifyFiles(dir) {
  const manifest = index(dir);
  assert.equal(manifest.format, 'design-studio/1');
  assert.equal(manifest.version, 1);
  assert(!existsSync(join(dir, '.ds-pending.json')));
  for (const [file, hash] of Object.entries(manifest.checksums)) assert.equal(digest(join(dir, file)), hash, file);
  return manifest;
}

// Only substitute the next native chooser response. Require the actual host picker
// to consume it; a mocked grant or a short-circuited cancellation must not count.
async function choose(app, path, click) {
  const handle = await app.evaluateHandle(({ dialog }, path) => {
    const original = dialog.showOpenDialog;
    const response = async (...args) => {
      dialog.showOpenDialog = original;
      if (!args.at(-1)?.properties?.includes('openDirectory')) throw Error('Expected an openDirectory chooser');
      result.used = true;
      return { canceled: path === null, filePaths: path === null ? [] : [path] };
    };
    const result = { used: false, restore() { if (dialog.showOpenDialog === response) dialog.showOpenDialog = original; } };
    dialog.showOpenDialog = response;
    return result;
  }, path);
  try {
    await click();
    await expect.poll(() => handle.evaluate(result => result.used), { message: 'Native directory chooser', timeout: 15_000 }).toBe(true);
  } finally {
    await handle.evaluate(result => result.restore());
    await handle.dispose();
  }
}

export function workbench({ app, studio }) {
  const ui = id => studio.getByTestId(id);
  const button = (name, scope = studio) => scope.getByRole('button', { name, exact: true });
  const card = name => ui('project-card').filter({ has: studio.getByText(name, { exact: true }) });
  const tab = name => button(name, studio.locator('.ws-tabs'));
  const active = studio.locator('.dsb-frame[data-level="Active"]');
  const sheet = active.frameLocator('iframe');
  const stage = ui('board-stage');
  const toast = studio.locator('.ws-toast');
  const saved = () => expect(studio.locator('.ws-save')).toHaveText('已保存', { timeout: 15_000 });
  const home = async () => { await ui('home').click(); await ui('new-project').waitFor(); };
  const opened = async name => {
    await expect(studio.locator('.ws-tab[aria-current="true"] button[title]').first()).toHaveText(name);
    await expect(stage).toBeVisible();
  };
  const open = async name => { await button(`打开 ${name}`).click(); await opened(name); };
  const switchTo = async name => { await tab(name).click(); await opened(name); };
  const action = async (name, label) => {
    await button('项目操作', card(name)).click();
    await button(label, studio.getByRole('dialog')).click();
  };
  const forget = async name => {
    await action(name, '从列表移除');
    await button('确认移除').click();
    await expect(card(name)).toHaveCount(0);
    await expect(ui('new-project')).toBeVisible();
  };
  const pick = path => choose(app, path, () => ui('open-directory').click());
  const create = async (name, destination = 'local', path) => {
    await ui('new-project').click();
    await ui('project-name').fill(name);
    if (destination !== 'local') await studio.getByLabel('保存位置').selectOption(destination);
    const submit = () => ui('create-project').click();
    if (destination === 'folder') await choose(app, path, submit);
    else await submit();
    await opened(name);
  };
  const select = async (frame, element) => {
    if (!await studio.locator('.de-layers').isVisible()) await ui('layers').click();
    await ui(`layer-frame-${frame}`).click();
    if (element) await ui(`layer-${element}`).click();
    await expect(active).toHaveAttribute('data-frame-id', frame);
    if (await studio.locator('.de-layers').isVisible()) await ui('layers').click();
  };
  return { studio, ui, button, card, tab, active, sheet, stage, toast, saved, home, opened, open, switchTo, action, forget, pick, create, select };
}
