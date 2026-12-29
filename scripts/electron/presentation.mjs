import { expect } from '@playwright/test';
import { bootStudio } from './boot.mjs';
import { trailPage } from './manual-ui.mjs';

const run = await bootStudio();
try {
  const { app, page, studio } = run;
  const ui = id => studio.getByTestId(id);
  const button = (surface, name) => surface.getByRole('button', { name, exact: true });
  const source = ui('source-editor');
  const code = source.locator('.cm-content');
  const heading = ui('board-stage').locator('.dsb-frame[data-level="Active"]').frameLocator('iframe').locator('h1');
  async function typeSource(html) {
    await code.click();
    await code.press('ControlOrMeta+a');
    await studio.keyboard.insertText(html);
  }
  async function edit(text) {
    await typeSource(trailPage(text, true));
    await expect(source.getByRole('status')).toHaveText('已同步');
    await expect(heading).toHaveText(text);
    await expect(studio.locator('.ws-save')).toHaveText('已保存', { timeout: 15000 });
  }

  // Identify the actual attached child, not a prewarmed renderer with the same entry path.
  const shell = await app.browserWindow(page);
  const { shellId, childId } = await shell.evaluate((win, url) => ({
    shellId: win.id,
    childId: win.contentView.children.find(v => v.webContents?.getURL() === url && v.getVisible())?.webContents.id,
  }), studio.url());
  await shell.dispose();
  expect(childId).toBeGreaterThan(0);
  const owner = () => app.evaluate(({ BrowserWindow }, id) => BrowserWindow.getAllWindows().find(win =>
    win.isVisible() && win.contentView.children.some(v => v.webContents?.id === id && v.getVisible()))?.id, childId);

  await ui('new-project').click();
  await ui('project-name').fill('独立演示联动');
  await ui('create-project').click();
  await ui('mode-source').click();
  await edit('山野初稿');
  await ui('mode-prototype').click();
  const panel = ui('prototype-panel');
  if (!await panel.isVisible()) await button(studio, '属性面板').click();
  for (const [name, device] of [['浏览路线', 'desktop'], ['路线搜索', 'phone']]) {
    await button(panel, '新建流程').click();
    const field = panel.getByLabel('流程名称');
    await field.fill(name);
    await field.press('Enter');
    await panel.getByLabel('默认设备').selectOption(device);
    const data = panel.getByLabel('流程覆盖');
    await data.fill(JSON.stringify({ route: name }));
    await data.blur();
    await expect(panel.getByLabel('当前流程').locator('option:checked')).toHaveText(name);
  }
  await button(panel, '添加交互').click();
  const link = panel.getByTestId('prototype-link');
  await link.getByLabel('触发元素').selectOption('plan');
  await link.getByLabel('执行动作').selectOption('toggle');
  for (const [label, value] of [['数据操作', 'page.saved'], ['生效条件', 'page.query']]) {
    await link.getByLabel(label).fill(value);
    await link.getByLabel(label).press('Enter');
    await expect(link.getByLabel(label)).toHaveValue(value);
  }
  await expect(studio.locator('.ws-save')).toHaveText('已保存', { timeout: 15000 });
  await button(panel, '播放流程').click();
  await button(studio, '独立演示').click();
  const presentations = () => app.windows().filter(candidate =>
    candidate.url().split(/[?#]/)[0].endsWith('/views/presentation.html'));
  await expect.poll(() => presentations().length, { timeout: 20000 }).toBe(1);
  const [demo] = presentations();
  await expect(demo.getByTestId('presentation-sync')).toBeVisible();
  const player = demo.getByTestId('prototype-player');
  const iframe = player.locator('iframe');
  const content = iframe.contentFrame();
  const sync = demo.getByTestId('presentation-sync');
  const flow = player.getByLabel('预览流程');
  const device = player.getByLabel('预览设备');
  const chosen = flow.locator('option:checked');
  await expect(chosen).toHaveText('路线搜索', { timeout: 15000 });
  await expect(device).toHaveValue('phone');
  await expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(content.getByText('入口：路线搜索')).toBeVisible();
  await expect(sync).toHaveAttribute('data-state', 'live');
  const revision = async () => Number((await sync.innerText()).match(/版本 (\d+)/)[1]);
  const originalRevision = await revision();
  const inline = ui('prototype-player').frameLocator('iframe');
  await inline.getByPlaceholder('目的地').fill('仅编辑器预览');
  await expect(inline.getByText('查询：仅编辑器预览')).toBeVisible();
  await expect(content.getByPlaceholder('目的地')).toHaveValue('');
  await expect(ui('prototype-player')).toBeVisible();
  await expect.poll(owner).toBe(shellId);
  await flow.selectOption({ label: '浏览路线' });
  await expect(device).toHaveValue('desktop');
  await expect(content.getByText('入口：浏览路线')).toBeVisible();
  await device.selectOption('phone');
  await button(player, '设备外框').click();
  await expect(player.locator('.dsp-device')).toHaveClass(/framed/);
  await button(player, '安全区').click();
  await expect(iframe).toHaveCSS('height', '763px');
  await button(player, '旋转').click();
  await expect(player.getByTestId('prototype-status')).toContainText('844 × 390');
  await button(player, '沉浸').click();
  await expect(device).toBeHidden();
  await button(player, '退出沉浸').click();
  await device.selectOption('tablet');
  const input = content.getByPlaceholder('目的地');
  const plan = button(content, '加入计划');
  const confirmation = content.getByText('已加入周末计划');
  await plan.press('Enter');
  await input.fill('溪谷');
  await expect(content.getByText('查询：溪谷')).toBeVisible();
  await expect(confirmation).toBeHidden();
  await plan.press('Enter');
  await expect(confirmation).toBeVisible();
  await expect(inline.getByText('已加入周末计划')).toBeHidden();
  await expect(inline.getByText('入口：路线搜索')).toBeVisible();
  await expect(inline.getByText('查询：仅编辑器预览')).toBeVisible();
  await button(player, '重新开始').click();
  await expect(input).toHaveValue('');
  await expect(confirmation).toBeHidden();
  await input.fill('保留本次输入');
  await expect(content.getByText('查询：保留本次输入')).toBeVisible();
  await button(player, '暂停同步').click();
  await expect(sync).toContainText('已暂停同步');

  await button(studio, '返回设计').click();
  await ui('mode-source').click();
  await edit('山野二稿');
  // Wait for receipt, not a sleep or a negative assertion before the first poll.
  await expect(sync).toContainText('有更新待同步', { timeout: 15000 });
  expect(await revision()).toBe(originalRevision);
  await expect(sync).toHaveAttribute('data-state', 'paused');
  await expect(content.getByText('查询：保留本次输入')).toBeVisible();
  await expect(content.locator('h1')).toHaveText('山野初稿');
  await expect(input).toHaveValue('保留本次输入');
  await button(player, '恢复同步').click();
  await expect(content.locator('h1')).toHaveText('山野二稿');
  await expect(chosen).toHaveText('浏览路线');
  await expect(device).toHaveValue('tablet');
  await expect(sync).toHaveAttribute('data-state', 'live');
  const nextRevision = await revision();
  expect(nextRevision).toBeGreaterThan(originalRevision);
  await expect(input).toHaveValue('');
  await expect(content.getByText('入口：浏览路线')).toBeVisible();
  await expect(player.locator('.dsp-device')).toHaveClass(/framed/);
  await expect(player.getByTestId('prototype-status')).toContainText('1180 × 820');
  await edit('山野定稿');
  await expect(content.locator('h1')).toHaveText('山野定稿', { timeout: 15000 });
  const finalRevision = await revision();
  expect(finalRevision).toBeGreaterThan(nextRevision);
  const win = await app.browserWindow(demo);
  await win.evaluate(w => { w.setContentSize(1600, 1060); w.focus(); });
  await button(player, '旋转').click();
  await device.selectOption('desktop');
  await expect(player.getByTestId('prototype-status')).toContainText('1440 × 900');
  await input.fill('青湖环线');
  await expect(content.getByText('查询：青湖环线')).toBeVisible();
  await plan.press('Enter');
  await expect(confirmation).toBeVisible();
  await expect(content.getByText('查询：青湖环线')).toBeInViewport();
  await expect(content.locator('article b')).toHaveText(['青湖环线', '松林步道']);
  await expect(content.locator('footer')).toBeInViewport();
  await expect(iframe).toBeInViewport({ ratio: .99 });
  await demo.mouse.move(1, 1);
  await demo.screenshot({ path: 'docs/reports/screens/presentation.png', animations: 'disabled' });
  console.log(`PASS DS-42/44: isolated input and conditional toggle; rendered revisions ${originalRevision} → ${nextRevision} → ${finalRevision}`);

  // Keep an invalid draft and an explicit element selection across both native transfers.
  await typeSource('<h1 data-ds-id="title">待补全的草稿');
  await expect(source.getByRole('alert')).toBeVisible();
  if (!await ui('layer-title').isVisible()) await ui('layers').click();
  await ui('layer-title').click();
  await expect(ui('layer-title')).toHaveAttribute('aria-pressed', 'true');
  await ui('layers').click();
  async function checkDraft() {
    await expect(studio.locator('.ws-source')).toHaveAttribute('data-element', 'title');
    await expect(code).toContainText('待补全的草稿');
    await expect(source.getByRole('status')).toHaveText('已保留草稿 · 预览未更新');
    await expect(heading).toHaveText('山野定稿');
    await expect(heading).toHaveCSS('color', 'rgb(33, 115, 90)');
    await expect(content.locator('h1')).toHaveText('山野定稿');
    expect(await revision()).toBe(finalRevision);
    await expect(input).toHaveValue('青湖环线');
    await expect(confirmation).toBeVisible();
  }
  await checkDraft();
  await button(studio, '移出为独立窗口').click();
  await expect(button(studio, '停靠回工作面板')).toBeVisible();
  const detached = await owner();
  expect(detached).toBeGreaterThan(0);
  expect(detached).not.toBe(shellId);
  const resize = width => app.evaluate(({ BrowserWindow }, { id, width }) => {
    BrowserWindow.fromId(id).setContentSize(width, 720);
  }, { id: detached, width });
  await resize(1100);
  await expect.poll(() => studio.evaluate(() => innerWidth)).toBeGreaterThanOrEqual(1000);
  await checkDraft();
  if (!await ui('layer-title').isVisible()) await ui('layers').click();
  await expect(ui('layer-title')).toHaveAttribute('aria-pressed', 'true');
  await expect(ui('editor-inspector')).toBeInViewport();
  await button(studio, '切换工作台主题').click();
  await expect(studio.locator('.ws-root')).toHaveAttribute('data-theme', 'dark');
  await checkDraft();
  await resize(480);
  await expect.poll(() => studio.evaluate(() => innerWidth)).toBeLessThan(720);
  await expect(ui('editor-inspector')).toHaveCount(0);
  await ui('resources').click();
  await expect(ui('components-panel')).toBeInViewport();
  await button(studio, '属性面板').click();
  await expect(ui('components-panel')).toHaveCount(0);
  await expect(ui('editor-inspector')).toBeInViewport();
  await button(studio, '属性面板').click();
  await button(studio, '切换工作台主题').click();
  await expect(studio.locator('.ws-root')).toHaveAttribute('data-theme', 'light');
  await checkDraft();
  await button(studio, '停靠回工作面板').click();
  await expect.poll(owner).toBe(shellId);
  await expect(button(studio, '移出为独立窗口')).toBeInViewport();
  await checkDraft();
  await button(source, '还原到有效版本').click();
  await expect(source.getByRole('status')).toHaveText('已同步');

  // Same project/revision, new command: reuse the window but honor the editor's selected flow.
  await ui('mode-preview').click();
  await expect(studio.getByLabel('预览流程').locator('option:checked')).toHaveText('路线搜索');
  await button(studio, '独立演示').click();
  await expect(chosen).toHaveText('路线搜索', { timeout: 15000 });
  await expect(device).toHaveValue('phone');
  expect(presentations()).toHaveLength(1);
  expect(await revision()).toBe(finalRevision);
  await expect(input).toHaveValue('');
  await expect(confirmation).toBeHidden();
  await expect(content.getByText('入口：路线搜索')).toBeVisible();
  const closed = demo.waitForEvent('close');
  await win.evaluate(w => w.close());
  await closed;
  await win.dispose();
  await expect.poll(() => presentations().length).toBe(0);
  await expect.poll(owner).toBe(shellId);
  await button(studio, '返回设计').click();
  await ui('mode-source').click();
  await edit('关闭演示后仍可编辑');
} catch (error) {
  if (run.logs()) console.error(run.logs());
  for (const popup of run.app.windows().filter(w => w.url().split(/[?#]/)[0].endsWith('/views/presentation.html'))) {
    await popup.close().catch(() => {});
  }
  throw error;
} finally {
  await run.close();
}
console.log('PASS DS-02/44/21: native docking, retained draft and selection, responsive themes, concurrent presentation and sync');
