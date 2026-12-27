// From plugin root after bundling: node scripts/electron/resources.mjs
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { bootStudio } from './boot.mjs';
import { collaborationProvider } from './collaboration-provider.mjs';
import { resourcesUI } from './resources-ui.mjs';
import { libraries, themesAndKits, assets } from './resources-components.mjs';
import { templates, distribution } from './resources-templates.mjs';
import { imports, media } from './resources-exchange.mjs';
import { delivery, expertRead } from './resources-delivery.mjs';

const provider = await collaborationProvider();
let run, browser;
try {
  run = await bootStudio({ configure: provider.configure });
  await writeFile(join(run.projectPath, 'application.ts'), 'export const unchanged = true;\n', { flag: 'wx' });
  browser = await chromium.launch({ channel: 'chrome' }); // independent reader, never the editor
  console.log('Reader Chrome', browser.version(), 'Electron', await run.app.evaluate(() => process.versions.electron));
  await run.app.context().setOffline(true);
  // Re-created CDP targets can reset navigator.onLine. Keep the Electron
  // partition offline too, including all sandboxed iframe navigations.
  await run.app.evaluate(({ webContents }, url) => {
    const contents = webContents.getAllWebContents().find(c => c.getURL() === url);
    if (!contents) throw Error('Studio renderer not found');
    contents.session.enableNetworkEmulation({ offline: true });
  }, run.studio.url());
  const network = [], errors = [];
  async function monitor(studio) {
    studio.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()); });
    studio.on('pageerror', error => errors.push(error.message));
    await studio.route(/^https?:/, route => route.abort('internetdisconnected'));
  }
  await monitor(run.studio);
  assert.equal(await run.studio.evaluate(() => navigator.onLine), false);
  const t = await resourcesUI(run, browser);
  await libraries(t);
  await themesAndKits(t);
  await assets(t);
  await imports(t);
  await media(t);
  const copy = await templates(t);
  const mobile = await distribution(t, copy);
  assert.deepEqual(network, [], 'Studio tried to fetch external dependencies');
  assert.equal(await run.studio.evaluate(() => navigator.onLine), false);
  // The host's model endpoint is the isolated loopback fixture. Native tool
  // calls, draft insertion, selection and project persistence are not mocked.
  await delivery(t, provider, mobile);
  await expertRead(t, provider, monitor);
  assert.deepEqual(network, [], 'Studio tried to fetch external dependencies during delivery');
  assert.deepEqual(errors, [], 'Unhandled Studio renderer errors');
} catch (error) {
  console.error(error);
  provider.finishPending();
  if (run?.logs()) console.error(run.logs());
  throw error;
} finally {
  try { await browser?.close(); } finally {
    try { await run?.close(); } finally { await provider.close(); }
  }
}
