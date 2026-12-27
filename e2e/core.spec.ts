import { test, expect } from '@playwright/test';

test('DS-07 DS-09 工具栏插入文字后切换图层，撤销与重做恢复同一元素', async ({ page }) => {
  await page.goto('/?sample=1');
  const frame = page.getByTestId('frame-home').frameLocator('iframe');
  const hero = frame.locator('[data-ds-id="hero"]');
  const elements = frame.locator('[data-ds-id]');
  await expect(hero).toHaveText('发现山野');
  const ids = () => elements.evaluateAll(nodes => nodes.map(n => n.getAttribute('data-ds-id')));
  const initial = await ids();
  await page.getByTestId('add-text').click();
  await expect.poll(async () => (await ids()).length).toBeGreaterThan(initial.length);
  const inserted = await ids();
  const added = inserted.find(id => !initial.includes(id));
  expect(added).toBeTruthy();
  const text = frame.locator(`[data-ds-id="${added}"]`);
  await expect(text).toBeVisible();
  await page.getByTestId('layer-hero').click();
  await page.getByTestId('undo').click();
  await expect.poll(ids).toEqual(initial);
  await expect(hero).toHaveText('发现山野');
  await page.getByTestId('redo').click();
  await expect.poll(ids).toEqual(inserted);
  await expect(text).toBeVisible();
  await expect(hero).toHaveText('发现山野');
});
