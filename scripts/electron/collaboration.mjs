// From the plugin root: node scripts/electron/collaboration.mjs
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';
import { collaborationProvider } from './collaboration-provider.mjs';
import { agentSystem } from '../../e2e/system/agent.mjs';

const provider = await collaborationProvider();
let run;
try {
  run = await bootStudio({ configure: provider.configure });
  const { page, app, sessionId } = run;
  const versions = await app.evaluate(() => ({ electron: process.versions.electron, chromium: process.versions.chrome }));
  console.log('Isolated collaboration:', new Date().toISOString(), versions);
  const window = await app.browserWindow(page);
  try {
    await window.evaluate(w => { if (w.isMaximized()) w.unmaximize(); w.setContentSize(1860, 980); });
  } finally { await window.dispose(); }
  const entry = run.studio.url().split(/[?#]/)[0];
  const resource = 'pi.design.studio/studio';

  // The work panel is session scoped. A draft has no session and a tab can
  // disappear when the first message materializes it. Reopen from the native
  // launcher, never navigate a standby renderer to the plugin ourselves.
  async function openStudio() {
    const toggle = page.locator('.app-work-panel-toggle');
    if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
    await page.locator('.work-panel-launcher:visible, [data-work-panel-tab-id]:visible').first().waitFor();
    const tab = page.locator(`[data-work-panel-tab-id="plugin:${resource}"] [role="tab"]`);
    if (await tab.isVisible()) await tab.click();
    else {
      if (!await page.locator('.work-panel-launcher').isVisible()) await page.locator('.work-panel-new-tab').click();
      await page.locator(`[data-work-panel-launcher-item="${resource}"]`).click();
    }
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    // The selected tab can precede the dock's animated expansion. A native
    // child can still resize between pointerdown and click during that time.
    const dock = page.getByTestId('work-panel');
    await expect.poll(() => dock.evaluate(el => el.getAnimations().some(a => a.playState === 'running')),
      { message: 'Work panel expansion must finish before sizing the child' }).toBe(false);
    const handle = page.locator('.work-panel-resize');
    const current = Number(await handle.getAttribute('aria-valuenow'));
    if (current < 900) {
      const box = await handle.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + current - 930, box.y + box.height / 2, { steps: 8 });
      await page.mouse.up();
    }
    const win = await app.browserWindow(page);
    try {
      let studio;
      await expect.poll(async () => {
        const views = await win.evaluate(w => w.contentView.children.filter(c => c.getVisible()).map(c => ({
          url: c.webContents?.getURL(), width: c.getBounds().width,
        })));
        const view = views.find(v => v.url?.split(/[?#]/)[0] === entry);
        studio = app.context().pages().find(p => p.url() === view?.url);
        if (!studio || view.width < 900) return false;
        const width = await dock.evaluate(el => el.getBoundingClientRect().width);
        return Math.abs(width - view.width) < 2 && await studio.evaluate(() => innerWidth) === view.width;
      }, { timeout: 20_000, message: 'Studio must be attached to this isolated shell' }).toBe(true);
      studio.setDefaultTimeout(20_000);
      return studio;
    } finally { await win.dispose(); }
  }

  await agentSystem({ page, sessionId, provider, openStudio });
  console.log('Loopback requests:', provider.requests.length, 'completed at', new Date().toISOString());
  console.log('PASS DS-04/27–31/52: native composer, expert/UI delegate, ordinary Agent, references, merge, rejection, Stop and turn undo');
} catch (error) {
  console.error('Loopback requests:', provider.requests.map(r => `${r.seq}: ${r.calledNames.at(-1) ?? 'prompt'}`).join(', '));
  console.error(error);
  if (run?.logs()) console.error(run.logs());
  // Release pending loopback responses before shutting down an active turn.
  provider.finishPending();
  throw error;
} finally {
  try { await run?.close(); } finally { await provider.close(); }
}
