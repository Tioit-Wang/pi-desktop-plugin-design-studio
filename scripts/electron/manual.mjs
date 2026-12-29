// node scripts/electron/manual.mjs — bundled plugin, isolated host; never send a chat turn.
import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';
import { authorLogin, checkNarrow, checkSandbox, closeLogin, createBlank, linkedViews, reopenLogin, verifyLogin, verifyRestored } from './manual-ui.mjs';

const run = await bootStudio();
const { app, page, studio } = run;
const command = name => studio.getByRole('button', { name, exact: true });
// Look up the actual container of this WebContentsView, not the focused window
// (there can be a launcher or a standby page in the same process).
const owner = () => app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows()
  .find(win => win.contentView.children.some(child => child.webContents?.getURL() === url))?.id ?? -1, studio.url());

async function resize(id, width, height = 860) {
  await app.evaluate(({ BrowserWindow }, { id, width, height }) => {
    const win = BrowserWindow.fromId(id);
    win.setContentSize(width, height);
    win.focus();
  }, { id, width, height });
  // Native sizes are in DIP; PI's independent type scale can change CSS pixels.
  await expect.poll(() => studio.evaluate(() => innerWidth >= 1000)).toBe(width >= 1000);
  await studio.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function detach(dock, inspectorVisible = true) {
  await command('移出为独立窗口').click();
  await expect(command('停靠回工作面板')).toBeVisible();
  await expect.poll(owner).toBeGreaterThan(0);
  const id = await owner();
  expect(id).not.toBe(dock);
  await resize(id, 1400);
  await expect(studio.getByLabel('当前画板')).toBeInViewport();
  await expect(studio.getByTestId('editor-inspector')).toHaveCount(inspectorVisible ? 1 : 0);
  return id;
}

async function returnToDock(dock) {
  await command('停靠回工作面板').click();
  await expect.poll(owner).toBe(dock);
  await expect(command('移出为独立窗口')).toBeVisible();
}

try {
  const shell = await app.browserWindow(page);
  const dock = await shell.evaluate(win => win.id);
  await shell.dispose();
  await expect.poll(owner).toBe(dock);
  await createBlank(studio);
  const detached = await detach(dock);
  const saved = await authorLogin(studio);
  await command('收起属性').click();
  await expect(studio.getByTestId('editor-inspector')).toHaveCount(0);
  await resize(detached, 540);
  await checkNarrow(studio, saved);
  await returnToDock(dock);
  await verifyLogin(studio, saved);

  const input = page.locator('.composer-input[contenteditable="true"]:visible');
  await expect(input).toHaveText('');
  await input.click();
  await expect(input).toBeFocused();
  await page.keyboard.type('tfh');
  await expect(input).toHaveText('tfh');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await expect(input).toHaveText('');
  await expect(studio.getByTestId('tool-select')).toHaveAttribute('aria-pressed', 'true');
  await verifyLogin(studio, saved);
  await closeLogin(studio);
  // Discard the controller and its in-memory documents before reading the saved project.
  await studio.reload({ waitUntil: 'domcontentloaded' });
  await reopenLogin(studio, saved);
  const restored = await detach(dock, false);
  await expect(studio.locator('.ws-root')).toHaveAttribute('data-theme', 'light');
  await command('属性面板').click();
  await verifyRestored(studio, saved);
  await resize(restored, 1920, 1160);
  await linkedViews(studio, async name => {
    await studio.mouse.move(1, 1);
    await studio.screenshot({ path: `docs/reports/screens/${name}.png`, animations: 'disabled' });
  });
  console.log('PASS DS-13/22/24/25: linked responsive frames, atomic mixed edit, lock inheritance, source selection');
  await returnToDock(dock);
  console.log('PASS DS-21/26/51: blank login, layers, source, keyboard, native chat focus, resize, dock and disk reopen');
  await studio.getByTestId('home').click();
  await checkSandbox(studio);
  console.log('PASS DS-18: imported script disabled, denied, explicitly allowed in isolated preview, then reset');
} catch (error) {
  if (run.logs()) console.error(run.logs());
  throw error;
} finally {
  await run.close();
}
