import { expect, test } from '@playwright/test';
// @ts-expect-error Shared Playwright driver runs directly under Node; the project excludes JS from tsc.
import { authorLogin, checkNarrow, checkSandbox, closeLogin, createBlank, reopenLogin, verifyLogin, verifyRestored } from '../../scripts/electron/manual-ui.mjs';

test('DS-21/26/51 无库双画板登录页：图层、渐变、源码局部互改、窄屏与跨窗口重开', async ({ page, context }) => {
  test.setTimeout(100_000);
  await page.goto('/');
  await createBlank(page);
  const saved = await authorLogin(page);
  await page.setViewportSize({ width: 540, height: 860 });
  await checkNarrow(page, saved);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await expect(page.getByTestId('editor-inspector')).toBeInViewport();
  await verifyLogin(page, saved);
  await page.getByRole('button', { name: '收起属性' }).click();
  await closeLogin(page);
  // A second tab in the same isolated profile has no live controller from the first.
  const next = await context.newPage();
  await next.bringToFront();
  await page.close();
  await next.goto('/');
  await reopenLogin(next, saved);
  await expect(next.locator('.ws-root')).toHaveAttribute('data-theme', 'light');
  await expect(next.getByTestId('editor-inspector')).toHaveCount(0);
  await next.getByRole('button', { name: '属性面板' }).click();
  await verifyRestored(next, saved);
});

test('DS-18 导入脚本在设计态及拒绝时不运行，单次授权后仍隔离父窗口和宿主', async ({ page }) => {
  await page.goto('/');
  await checkSandbox(page);
});
