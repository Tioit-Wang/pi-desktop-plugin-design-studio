import { expect, test, type Locator, type Page } from '@playwright/test';

async function create(page: Page, name: string) {
  await page.getByTestId('new-project').click();
  await page.getByTestId('project-name').fill(name);
  await page.getByTestId('create-project').click();
  await expect(page.getByTestId('board-zoom')).toHaveText(/%$/);
  await expect(page.locator('.ws-tab[aria-current=true]')).toHaveText(name);
}

async function checkRoot(page: Page) {
  const roots = page.locator('html, body, #root, .ws-root');
  await expect(roots).toHaveCount(4);
  expect(await roots.evaluateAll(nodes => nodes.map(el => el.scrollWidth - el.clientWidth))).toEqual([0, 0, 0, 0]);
}

async function board(page: Page) {
  return {
    zoom: await page.getByTestId('board-zoom').innerText(),
    frame: await page.locator('.dsb-frame').boundingBox(),
  };
}

async function center(item: Locator) {
  const box = await item.boundingBox();
  if (!box) throw new Error('目标不可见');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function clickVisible(page: Page, item: Locator) {
  // Avoid locator.click() scrolling the target into view for us.
  await expect(item).toBeInViewport({ ratio: 0.98 });
  const { x, y } = await center(item);
  expect(await item.evaluate((el, point) => el.contains(document.elementFromPoint(point.x, point.y)), { x, y })).toBe(true);
  await page.mouse.click(x, y);
}

async function scrollStrip(page: Page, strip: Locator, direction: 1 | -1) {
  const before = await board(page);
  expect(before.frame).not.toBeNull();
  await checkRoot(page);
  const [width, content] = await strip.evaluate(el => [el.clientWidth, el.scrollWidth]);
  const range = content - width;
  const narrow = page.viewportSize()!.width === 360;
  if (narrow) expect(range).toBeGreaterThan(0);
  else expect(range).toBe(0);
  const { x, y } = await center(strip);
  await page.mouse.move(x, y);
  // Avoid a large overscroll gesture triggering Chrome's history navigation.
  await page.mouse.wheel(direction * (range + 32), 0);
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  const left = () => strip.evaluate(el => el.scrollLeft);
  await expect.poll(left).toBe(direction === 1 ? range : 0);
  console.log(`${await strip.getAttribute('class')}: client=${width} scroll=${content} left=${await left()}`);
  expect(await board(page)).toEqual(before);
  await checkRoot(page);
}

for (const width of [360, 1400]) {
  test.describe(`${width}×650`, () => {
    test.use({ viewport: { width, height: 650 } });
    test.beforeEach(async ({ page }) => { await page.goto('/'); });

    test('浮动工具栏：横滚往返后点击末项打开添加元素菜单', async ({ page }) => {
      await create(page, '工具栏验收');
      const strip = page.locator('.ws-float');
      const last = strip.getByTestId('add-element');
      await expect(strip.locator('button').last()).toHaveAttribute('data-testid', 'add-element');
      if (width === 360) await expect(last).not.toBeInViewport({ ratio: 0.98 });
      await scrollStrip(page, strip, 1);
      await expect(last).toBeInViewport({ ratio: 0.98 });
      await scrollStrip(page, strip, -1);
      await expect(strip.getByTestId('tool-select')).toBeInViewport({ ratio: 0.98 });
      await scrollStrip(page, strip, 1);
      await clickVisible(page, last);
      await expect(page.getByTestId('insert-heading')).toBeInViewport();
      await checkRoot(page);
    });

    test('工程标签：横滚切到首项，再横滚点击末项切回', async ({ page }) => {
      const names = ['首页设计方案', '列表设计方案', '详情设计方案', '确认设计方案'];
      for (const name of names) {
        if (name !== names[0]) await page.getByTestId('home').click();
        await create(page, name);
      }
      const strip = page.getByRole('navigation', { name: '工程标签' });
      const tabs = strip.locator('.ws-tab');
      await expect(tabs).toHaveText(names);
      await scrollStrip(page, strip, -1);
      await clickVisible(page, tabs.first().getByRole('button', { name: names[0], exact: true }));
      await expect(tabs.first()).toHaveAttribute('aria-current', 'true');
      const last = tabs.last().getByRole('button', { name: names[3], exact: true });
      if (width === 360) await expect(last).not.toBeInViewport({ ratio: 0.98 });
      await scrollStrip(page, strip, 1);
      await expect(tabs.last()).toBeInViewport({ ratio: 0.98 });
      await clickVisible(page, last);
      await expect(tabs.last()).toHaveAttribute('aria-current', 'true');
      await checkRoot(page);
    });
  });
}
