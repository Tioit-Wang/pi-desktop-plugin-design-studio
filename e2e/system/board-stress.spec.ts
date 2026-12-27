import { expect, test, type Locator, type Page } from '@playwright/test';

const stage = (page: Page) => page.getByTestId('board-stage');
const home = (page: Page) => page.getByTestId('frame-home');
const detail = (page: Page) => page.getByTestId('frame-detail');
const item = (page: Page, kind: string) => stage(page).locator(`[data-testid^="item-${kind}-"]`);
const command = (page: Page, title: string) => stage(page).getByTitle(title, { exact: true });
const heading = (frame: Locator) => frame.frameLocator('iframe').locator('h1');
const zoom = async (page: Page) => Number(await stage(page).getAttribute('data-zoom'));

async function rect(node: Locator) {
  const bounds = await node.boundingBox();
  if (!bounds) throw Error(`无法测量 ${node}`);
  return bounds;
}
async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 7 });
  await page.mouse.up();
}
async function draw(page: Page, kind: string, x: number, y: number, dx: number, dy: number) {
  await page.getByTestId(`tool-${kind}`).click();
  await drag(page, x, y, dx, dy);
}
async function editItem(page: Page, kind: string, text: string) {
  await item(page, kind).dblclick();
  const editor = stage(page).getByLabel('编辑辅助对象');
  await expect(editor).toBeFocused();
  await page.keyboard.insertText(text);
  await editor.press('Enter');
  await expect(editor).toHaveCount(0);
}
async function shrink(page: Page) {
  const old = await zoom(page);
  await command(page, '缩小').click();
  await expect.poll(() => zoom(page)).toBeCloseTo(old * .8, 5);
}
async function replaceSource(page: Page, html: string) {
  await page.getByTestId('mode-source').click();
  const editor = page.getByTestId('source-editor');
  const content = editor.locator('.cm-content');
  await content.click();
  await content.press('Control+a');
  await page.keyboard.insertText(html);
  await content.press('Control+s');
  await expect(editor.locator('footer [role="status"]')).toHaveText('已同步');
  await page.getByTestId('mode-design').click();
}

// Track actual sandbox navigations, not just iframe identity: a srcdoc update can
// replace the inner document without replacing the iframe element or its Window.
async function watchDocuments(page: Page, nodes: Record<string, Locator>) {
  const entries = await Promise.all(Object.entries(nodes).map(async ([name, node]) => {
    await expect(heading(node)).toBeVisible();
    const handle = await node.locator('iframe').elementHandle();
    const frame = await handle?.contentFrame();
    if (!frame) throw Error(`画布未加载：${name}`);
    await frame.waitForLoadState('load');
    return { name, frame };
  }));
  const navigations: string[] = [];
  page.on('framenavigated', frame => {
    const entry = entries.find(entry => entry.frame === frame);
    if (entry) navigations.push(entry.name);
  });
  return async (...expected: string[]) => {
    await expect.poll(() => [...navigations].sort()).toEqual(expected.sort());
    expect(entries.filter(entry => entry.frame.isDetached()).map(entry => entry.name)).toEqual([]);
    navigations.length = 0;
  };
}

test.beforeEach(async ({ page }) => {
  await page.goto('/?sample=1');
  await expect(heading(home(page))).toHaveText('发现山野');
  await expect(heading(detail(page))).toHaveText('溪谷环线');
});

test('DS-12 六类辅助对象：排版、换行、色块、反向箭头和参考图都留在画板层', async ({ page }) => {
  await shrink(page);
  await shrink(page);
  const view = await rect(stage(page)), before = await rect(home(page));
  await page.mouse.move(view.x + 22, view.y + 160);
  await page.mouse.wheel(130, 0);
  await expect.poll(async () => (await rect(home(page))).x).toBeCloseTo(before.x - 130, 0);
  const b = await rect(detail(page));
  const x = Math.round(b.x + b.width + 72), y = Math.round(b.y);
  await draw(page, 'text', x, y, 196, 32);
  await editItem(page, 'text', '路线详情 · 视觉标注');
  await expect(item(page, 'text')).toHaveText('路线详情 · 视觉标注');
  await draw(page, 'palette', x, y + 43, 192, 34);
  await editItem(page, 'palette', '#1a372c, #315d4d #68977a; #bbd7cd #ffedb7');
  const chips = item(page, 'palette').locator('span');
  await expect(chips).toHaveCount(5);
  await expect(chips.first()).toHaveCSS('background-color', 'rgb(26, 55, 44)');
  await expect(chips.last()).toHaveCSS('background-color', 'rgb(255, 237, 183)');
  const swatch = await chips.nth(2).screenshot();
  const pixel = await page.evaluate(async bytes => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    return Array.from(ctx.getImageData(image.width >> 1, image.height >> 1, 1, 1).data);
  }, [...swatch]);
  expect(pixel).toEqual([104, 151, 122, 255]);
  await draw(page, 'note', x, y + 96, 192, 82);
  await item(page, 'note').dblclick();
  await expect(stage(page).getByLabel('编辑辅助对象')).toBeFocused();
  await page.keyboard.insertText('01  /  插画方向');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.insertText('保留暖黄日光与远山层次');
  await page.keyboard.press('Enter');
  await expect(item(page, 'note')).toHaveText(/插画方向\n保留暖黄日光与远山层次/, { useInnerText: true });
  await draw(page, 'arrow', x - 9, y + 153, -73, -35);
  const arrow = item(page, 'arrow').locator('svg');
  await expect(arrow).toHaveCSS('transform', 'matrix(-1, 0, 0, -1, 0, 0)');
  await expect(arrow.locator('path')).toHaveCount(2);
  const file = page.waitForEvent('filechooser');
  await draw(page, 'image', x, y + 196, 192, 96);
  await (await file).setFiles({ name: 'ridge.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="192"><rect width="384" height="192" rx="12" fill="#bbd7cd"/><circle cx="268" cy="55" r="31" fill="#ffedb7"/><path fill="#68977a" d="M0 147L105 45L271 192H0Z"/><path fill="#315d4d" d="M50 192L384 72V192Z"/></svg>') });
  const image = item(page, 'image').getByRole('img', { name: '画板图片' });
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(384);
  await draw(page, 'comment', x, y + 310, 192, 55);
  await editItem(page, 'comment', '可否补充沿途的补给点？');
  await expect(item(page, 'comment')).toHaveText('可否补充沿途的补给点？');
  await page.mouse.click(view.x + 35, view.y + 100);
  await expect(stage(page).locator('.dsb-item')).toHaveCount(6);
  await expect(image).toBeInViewport({ ratio: .99 });
  await expect(detail(page).frameLocator('iframe').locator('body')).not.toContainText('补给点');
  await page.screenshot({ path: 'docs/reports/screens/board.png' });
  await item(page, 'image').click();
  await page.keyboard.press('Delete');
  await expect(image).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalHeight)).toBe(192);
});

test('DS-12 混合分区按中心归组，折叠平移、撤销重做、解散再恢复不吞邻居', async ({ page }) => {
  await shrink(page);
  const a = await rect(home(page)), b = await rect(detail(page));
  await draw(page, 'note', a.x - 92, a.y + 130, 75, 56);
  await editItem(page, 'note', '保留入口');
  await draw(page, 'comment', b.x + 30, b.y + 160, 122, 52);
  const note = item(page, 'note'), outside = item(page, 'comment');
  const n = await rect(note), c = await rect(outside);
  await draw(page, 'section', a.x - 110, a.y - 40, a.width + 134, a.height + 70);
  const group = item(page, 'section');
  await expect(group.locator('.dsb-section-label span')).toHaveText('2');
  await command(page, '折叠分区').click();
  await expect(home(page)).toHaveCount(0);
  await expect(note).toHaveCount(0);
  await expect(heading(detail(page))).toHaveText('溪谷环线');
  const folded = await rect(group);
  await page.keyboard.down('Alt');
  await drag(page, folded.x + 60, folded.y + 100, 31, 37);
  await page.keyboard.up('Alt');
  await expect.poll(async () => (await rect(group)).x).toBeCloseTo(folded.x + 31, 0);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await rect(group)).x).toBeCloseTo(folded.x, 0);
  await expect(home(page)).toHaveCount(0);
  await page.keyboard.press('Control+Shift+z');
  await command(page, '展开分区').click();
  await expect(heading(home(page))).toHaveText('发现山野');
  for (const [node, initial] of [[home(page), a], [note, n]] as const) {
    const next = await rect(node);
    expect(next.x).toBeCloseTo(initial.x + 31, 0);
    expect(next.y).toBeCloseTo(initial.y + 37, 0);
  }
  expect(await rect(outside)).toEqual(c);
  expect(await rect(detail(page))).toEqual(b);
  await command(page, '解散分区').click();
  await expect(group).toHaveCount(0);
  await expect(note).toHaveText('保留入口');
  await page.getByTestId('undo').click();
  await expect(group.locator('.dsb-section-label span')).toHaveText('2');
  await command(page, '折叠分区').click();
  await expect(note).toHaveCount(0);
  await expect(outside).toBeVisible();
});

test('DS-12 非整数倍率下调整尺寸、键盘微调与取消编辑，撤销不回退镜头', async ({ page }) => {
  await shrink(page);
  const a = await rect(home(page));
  await draw(page, 'note', a.x + 140, a.y + 290, -115, -82);
  const note = item(page, 'note'), initial = await rect(note);
  expect(initial.width).toBeCloseTo(115, 0);
  expect(initial.height).toBeCloseTo(82, 0);
  await note.dblclick();
  await expect(stage(page).getByLabel('编辑辅助对象')).toBeFocused();
  await page.keyboard.insertText('不保存的草稿');
  await page.keyboard.press('Escape');
  await expect(note).toHaveText('便签');
  const handle = await rect(note.getByTitle('调整对象尺寸'));
  await drag(page, handle.x + handle.width / 2, handle.y + handle.height / 2, 49, 23);
  const resized = await rect(note);
  expect(resized.width).toBeCloseTo(initial.width + 49, 0);
  expect(resized.height).toBeCloseTo(initial.height + 23, 0);
  await shrink(page);
  const smaller = await rect(note), scale = await zoom(page);
  expect(smaller.width).toBeCloseTo(resized.width * .8, 1);
  await note.click();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowUp');
  expect((await rect(note)).x).toBeCloseTo(smaller.x + scale * 10, 1);
  expect((await rect(note)).y).toBeCloseTo(smaller.y - scale, 1);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z');
  const restored = await rect(note);
  expect(restored.x).toBeCloseTo(smaller.x, 1);
  expect(restored.y).toBeCloseTo(smaller.y, 1);
  expect(restored.width).toBeCloseTo(initial.width * .8, 1);
  expect(await zoom(page)).toBe(scale);
  await page.keyboard.press('Control+z');
  await expect(note).toHaveCount(0);
});

test('DS-15 远离视口时编辑过的长页保留滚动和 DOM，冷画布卸载，返回后重建', async ({ page }) => {
  await replaceSource(page, '<main style="height:2600px"><h1 data-ds-id="hero">远行手册</h1><p style="margin-top:800px">第二站</p></main>');
  await command(page, '适应全部').click();
  const view = await rect(stage(page));
  await draw(page, 'frame', view.x + 40, view.y + 190, 94, 100);
  const cold = stage(page).locator('.dsb-frame:not([data-frame-id="home"]):not([data-frame-id="detail"])');
  const coldHandle = await cold.locator('iframe').elementHandle();
  await home(page).dblclick();
  await expect(home(page)).toHaveAttribute('data-editing', 'true');
  const title = heading(home(page));
  await expect(title).toHaveText('远行手册');
  const inside = await title.elementHandle();
  const a = await rect(home(page));
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.wheel(0, 660);
  const scroll = () => title.evaluate(el => el.ownerDocument.scrollingElement!.scrollTop);
  await expect.poll(scroll).toBeGreaterThan(400);
  const position = await scroll();
  await detail(page).click();
  await expect(home(page)).toHaveAttribute('data-level', 'Live');
  await page.mouse.move(view.x + 15, view.y + 130);
  await page.mouse.wheel(3200, 0);
  await expect(home(page)).toHaveAttribute('data-level', 'Warm');
  await expect(detail(page)).toHaveAttribute('data-level', 'Active');
  await expect(home(page)).not.toBeInViewport();
  await expect(detail(page)).not.toBeInViewport();
  await expect(cold).toHaveCount(0);
  await expect(stage(page)).toHaveAttribute('data-resident', '2');
  expect(await coldHandle!.evaluate(el => el.isConnected)).toBe(false);
  await command(page, '返回上一视野').click();
  await expect(home(page)).toHaveAttribute('data-level', 'Live');
  await expect(cold.frameLocator('iframe').locator('main')).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-resident', '3');
  expect(await inside!.evaluate(el => el.isConnected)).toBe(true);
  expect(await scroll()).toBe(position);
  await expect.poll(async () => (await rect(home(page))).x).toBeCloseTo(a.x, 0);
  // Only an explicit purge should evict the recently used off-screen sheet.
  const activeDocument = await detail(page).locator('iframe').elementHandle();
  await page.mouse.move(view.x + 15, view.y + 130);
  await page.mouse.wheel(3200, 0);
  await expect(home(page)).toHaveAttribute('data-level', 'Warm');
  await page.getByTestId('history').click();
  await page.getByRole('button', {name:'清理离屏画布缓存'}).click();
  await expect(home(page)).toHaveCount(0);
  await expect(stage(page)).toHaveAttribute('data-resident','1');
  expect(await activeDocument!.evaluate(el=>el.isConnected)).toBe(true);
  await page.getByTestId('history-close').click();
  await command(page, '返回上一视野').click();
  await expect(heading(home(page))).toHaveText('远行手册');
});

test('DS-15 关联源编辑与撤销只重载两份文档，解除关联后只更新原稿', async ({ page }) => {
  await page.getByTestId('linked-frame').click();
  const linked = stage(page).locator('.dsb-frame').filter({ hasText: '关联视口' });
  await expect(heading(linked)).toHaveText('发现山野');
  await command(page, '适应全部').click();
  await expect(home(page)).toBeInViewport({ ratio: .99 });
  const check = await watchDocuments(page, { home: home(page), detail: detail(page), linked });
  const stable = await heading(detail(page)).elementHandle();
  async function typeTitle(text: string) {
    await home(page).dblclick();
    await expect(home(page)).toHaveAttribute('data-editing', 'true');
    const title = heading(home(page));
    // The fitted desktop + mobile row scales the iframe itself. Map the local
    // heading centre into the page instead of using unscaled iframe coordinates.
    const sheet = await rect(home(page).locator('iframe'));
    const point = await title.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x: (r.x + r.width / 2) / innerWidth, y: (r.y + r.height / 2) / innerHeight };
    });
    await page.mouse.dblclick(sheet.x + point.x * sheet.width, sheet.y + point.y * sheet.height);
    await expect(title).toHaveAttribute('contenteditable', 'plaintext-only');
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(text);
    await page.keyboard.press('Enter');
    await expect(title).toHaveText(text);
    await expect(title).not.toHaveAttribute('contenteditable', 'plaintext-only');
  }
  await typeTitle('露营清单');
  await expect(heading(linked)).toHaveText('露营清单');
  await check('home', 'linked');
  await page.getByTestId('undo').click();
  await expect(heading(linked)).toHaveText('发现山野');
  await expect(heading(home(page))).toHaveText('发现山野');
  await check('home', 'linked');
  await linked.click();
  await stage(page).getByRole('button', { name: '解除视口关联' }).click();
  await expect(stage(page).getByRole('button', { name: '解除视口关联' })).toHaveCount(0);
  await typeTitle('仅移动端');
  await expect(heading(linked)).toHaveText('发现山野');
  await expect(heading(detail(page))).toHaveText('溪谷环线');
  expect(await stable!.evaluate(el => el.isConnected)).toBe(true);
  await check('home');
});

test('DS-15 主题切换只刷新实际引用品牌变量的画布，不相关变量提交不重载', async ({ page }) => {
  await replaceSource(page, '<main><h1 data-ds-id="hero" style="color:var(--button-bg,#123456)">品牌路线</h1></main>');
  await expect(heading(home(page))).toHaveCSS('color', 'rgb(18, 52, 86)');
  await page.getByTestId('resources').click();
  await page.getByRole('button', { name: '设计系统', exact: true }).click();
  const system = page.getByTestId('system-panel');
  const check = await watchDocuments(page, { home: home(page), detail: detail(page) });
  await system.getByRole('button', { name: '松绿' }).click();
  await expect(heading(home(page))).toHaveCSS('color', 'rgb(8, 119, 93)');
  await check('home');
  await system.getByRole('button', { name: '新增基础变量' }).click();
  await system.getByLabel('变量值 token-4').fill('#77aa99');
  await system.getByRole('button', { name: '保存变量' }).click();
  await expect(system.getByLabel('变量值 token-4')).toHaveValue('#77aa99');
  await page.getByRole('button', { name: '关闭抽屉' }).click();
  await page.getByTestId('resources').click();
  await expect(system.getByLabel('变量值 token-4')).toHaveValue('#77aa99');
  await check();
  await system.getByRole('button', { name: '朱红' }).click();
  await expect(heading(home(page))).toHaveCSS('color', 'rgb(198, 62, 42)');
  await expect(heading(detail(page))).toHaveText('溪谷环线');
  await check('home');
});

test('DS-15 连续缩放跨越预览阈值，点击预览晋升活动页，另一页回到可交互级', async ({ page }) => {
  const a = await rect(home(page)), b = await rect(detail(page));
  await page.mouse.move(b.x + 20, b.y + 90);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 480);
  await page.keyboard.up('Control');
  await expect(detail(page)).toHaveAttribute('data-level', 'Preview');
  await expect(detail(page).locator('iframe')).toHaveCount(0);
  await expect(detail(page).locator('.dsb-placeholder')).toHaveText('路线详情');
  await expect(heading(home(page))).toHaveText('发现山野');
  expect((await rect(home(page))).width).toBeLessThan(a.width * .15);
  await detail(page).click();
  await expect(detail(page)).toHaveAttribute('data-level', 'Active');
  await expect(heading(detail(page))).toHaveText('溪谷环线');
  await expect(home(page)).toHaveAttribute('data-level', 'Preview');
  await command(page, '返回上一视野').click();
  await expect(home(page)).toHaveAttribute('data-level', 'Live');
  await expect(heading(home(page))).toHaveText('发现山野');
  expect((await rect(home(page))).width).toBeCloseTo(a.width, 0);
  await home(page).dblclick();
  await expect(home(page).locator('iframe')).toHaveCSS('pointer-events', 'auto');
});
