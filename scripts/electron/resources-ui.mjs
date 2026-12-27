import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

export const button = (root, name) => root.getByRole('button', { name, exact: true });
export const file = (name, data, mimeType = 'application/json') => ({ name, mimeType,
  buffer: Buffer.from(typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data)) });
export const json = (files, key) => JSON.parse(strFromU8(files[key]));
export const svg = color => `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="48"><rect width="80" height="48" fill="${color}"/></svg>`;

export async function resourcesUI(run, browser) {
  const { studio, runRoot } = run;
  const ui = id => studio.getByTestId(id);
  const active = ui('board-stage').locator('.dsb-selected[data-frame-id]');
  const frame = active.frameLocator('iframe');
  const panel = ui('exchange-export');
  const format = value => ui('exchange-format').selectOption(value);
  const close = () => ui('exchange-close').click();
  const home = async () => {
    if (await ui('home').isVisible()) await ui('home').click();
    await expect(ui('new-project')).toBeVisible();
  };
  async function blank(name) {
    await home();
    await ui('new-project').click();
    await ui('project-name').fill(name);
    await ui('create-project').click();
    await expect(active).toHaveCount(1, { timeout: 15_000 });
  }
  async function resource(name) {
    if (await ui('resources').getAttribute('aria-pressed') !== 'true') await ui('resources').click();
    await button(studio.locator('.ws-drawer .ws-head'), name).click();
  }
  async function layers() {
    if (!await studio.locator('.de-layers').isVisible()) await ui('layers').click();
    await expect(studio.locator('.de-layers')).toBeVisible();
  }
  async function select(id, element) {
    await layers();
    await ui(`layer-frame-${id}`).click();
    if (element) await ui(`layer-${element}`).click();
    await expect(active).toHaveAttribute('data-frame-id', id);
    await button(studio, '收起图层').click();
  }
  async function save() {
    await ui('save').click();
    await expect(studio.locator('.ws-save')).toHaveText('已保存', { timeout: 15_000 });
  }
  async function importing() {
    await home();
    await ui('import').click();
    await expect(ui('exchange-import')).toBeVisible();
  }
  async function open(summary) {
    await expect(ui('exchange-summary')).toContainText(summary);
    await ui('exchange-open').click();
    await expect(active).toHaveCount(1, { timeout: 15_000 });
  }

  // Studio has its own Electron session partition. Set the destination on this
  // page, not the shell's default context. Never intercept Blob or anchor APIs.
  const cdp = await studio.context().newCDPSession(studio);
  async function offlineRenderer(target = studio) {
    const session = target === studio ? cdp : await target.context().newCDPSession(target);
    await session.send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
  }
  await offlineRenderer();
  async function download(trigger, filename) {
    const dir = await mkdtemp(join(runRoot, 'download-'));
    await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
    await trigger.click();
    const error = panel.getByRole('alert');
    let names;
    await expect.poll(async () => {
      names = await readdir(dir);
      return await error.isVisible() || (names.length === 1 && filename.test(names[0]));
    }, { timeout: 60_000, message: `Expected a completed Studio download ${filename} in ${dir}` }).toBe(true);
    if (await error.isVisible()) throw Error(`Studio export: ${await error.innerText()}`);
    assert.equal(names.length, 1);
    assert.match(names[0], filename);
    const path = join(dir, names[0]);
    const data = await readFile(path);
    assert(data.length > 0, `Empty download: ${names[0]}`);
    return { path, data, name: names[0] };
  }
  async function output(key, filename = /\.zip$/i) {
    await format(key);
    return download(ui('exchange-download'), filename);
  }
  const archive = async key => unzipSync((await output(key)).data);
  async function offline(path, check) {
    const context = await browser.newContext({ offline: true, viewport: { width: 1360, height: 1024 } });
    try {
      const page = await context.newPage();
      const errors = [], network = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
      await page.goto(pathToFileURL(path).href);
      assert.equal(await page.evaluate(() => navigator.onLine), false);
      await check(page);
      assert.deepEqual(errors, []);
      assert.deepEqual(network, []);
    } finally { await context.close(); }
  }
  return { ...run, browser, ui, frame, active, panel, format, close, home, blank, resource, layers,
    select, save, importing, open, download, output, archive, offline, offlineRenderer };
}
