import { expect, test, type Locator, type Page } from '@playwright/test';

async function noRootOverflow(page: Page) {
  const widths = await page.locator('html, body, #root, .ws-root').evaluateAll(nodes =>
    nodes.map(node => ({ name: node.tagName + '.' + node.className, excess: node.scrollWidth - node.clientWidth })));
  expect.soft(widths.filter(item => item.excess > 0), '根级横向溢出').toEqual([]);
}

async function blank(page: Page) {
  await page.getByTestId('new-project').click();
  await page.getByTestId('project-name').fill('滚轮验收');
  await page.getByTestId('create-project').click();
  await expect(page.getByTestId('board-zoom')).toHaveText(/%$/);
  await noRootOverflow(page);
}

async function wheel(page: Page, panel: Locator, delta: number) {
  const rect = await panel.boundingBox();
  if (!rect) throw new Error('面板不可见');
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.wheel(0, delta);
  // Wheel dispatch returns before Chrome composites the scroll.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function roundTrip(page: Page, panel: Locator, last: Locator, action: Locator, mayFit = false) {
  await expect(last).toBeVisible();
  await noRootOverflow(page);
  const zoom = page.getByTestId('board-zoom');
  const initial = await zoom.count() ? await zoom.innerText() : undefined;
  const range = () => panel.evaluate(el => el.scrollHeight - el.clientHeight);
  if (mayFit && await range() === 0) {
    await expect(last).toBeInViewport({ ratio: 0.98 });
    await expect(panel).not.toHaveCSS('overflow-y', 'scroll');
  } else {
    await expect.poll(range).toBeGreaterThan(0);
  }
  const distance = (await range()) + 1000;
  const bottom = async () => {
    await wheel(page, panel, distance);
    await expect.poll(() => panel.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
    await expect(last).toBeInViewport({ ratio: 0.98 });
    if (initial) await expect(zoom).toHaveText(initial);
  };
  await bottom();
  await wheel(page, panel, -distance);
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBe(0);
  if (initial) await expect(zoom).toHaveText(initial);
  await bottom();
  await noRootOverflow(page);
  // No locator.click auto-scrolling: the wheel must actually expose the target.
  await expect(action).toBeInViewport({ ratio: 0.98 });
  const box = (await action.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

for (const viewport of [{ width: 360, height: 650 }, { width: 1400, height: 760 }]) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });
    test.beforeEach(async ({ page }) => { await page.goto('/'); });

    test('首页模板中心：滚至末卡并打开新建对话框', async ({ page }) => {
      await page.getByRole('button', { name: '模板中心' }).click();
      const last = page.locator('.dsh-template').last();
      await roundTrip(page, page.locator('.dsh-home main'), last, last, viewport.width === 1400);
      await expect(page.getByTestId('create-project')).toBeVisible();
      await noRootOverflow(page);
    });

    test('组件抽屉：滚至末段并插入实例', async ({ page }) => {
      await blank(page);
      await page.getByTestId('resources').click();
      const panel = page.getByTestId('components-panel');
      await panel.locator('summary').filter({ hasText: '管理库' }).click();
      await expect(page.getByTestId('undo')).toBeDisabled();
      await roundTrip(page, panel, panel.locator(':scope > section:last-child small').last(), panel.getByRole('button', { name: '插入实例' }));
      await expect(page.getByTestId('undo')).toBeEnabled();
    });

    test('组件抽屉：空库无多余滚动', async ({ page }) => {
      await blank(page);
      await page.getByTestId('resources').click();
      const panel = page.getByTestId('components-panel');
      await panel.getByLabel('浏览组件库').selectOption({ index: 0 });
      await expect(panel.getByText(/此库还没有组件/)).toBeInViewport();
      await noRootOverflow(page);
      const zoom = page.getByTestId('board-zoom');
      const initial = await zoom.innerText();
      await wheel(page, panel, 800);
      expect(await panel.evaluate(el => [el.scrollHeight - el.clientHeight, el.scrollTop, getComputedStyle(el).overflowY])).toEqual([0, 0, expect.stringMatching(/^(auto|visible|hidden|clip)$/)]);
      await expect(zoom).toHaveText(initial);
    });

    test('长属性：滚至末项并展开 HTML 属性', async ({ page }) => {
      await blank(page);
      await page.getByTestId('add-element').click();
      await page.getByTestId('insert-heading').click();
      const panel = page.getByTestId('editor-inspector');
      if (!await panel.isVisible()) await page.getByRole('button', { name: '属性面板' }).click();
      const last = panel.getByText('HTML 属性', { exact: true });
      await roundTrip(page, panel, last, last);
      await expect(panel.getByLabel('类名', { exact: true })).toBeVisible();
    });
  });
}
