import { test, expect, type Locator, type Page } from '@playwright/test';
import { sampleStats } from '../src/board/schedule';

const stage = (p: Page) => p.getByTestId('board-stage');
const frame = (p: Page, id = 'home') => p.getByTestId(`frame-${id}`);
const button = (p: Page, label: string) => stage(p).getByTitle(label, { exact:true });
async function rect(l: Locator) {
  await expect(l).toBeVisible();
  const r = await l.boundingBox(); if (!r) throw Error('无法测量画板对象'); return r;
}
async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x+dx,y+dy,{steps:8}); await page.mouse.up();
}
test.beforeEach(async ({page}) => {
  await page.goto('/?sample=1');
  await expect(frame(page).locator('iframe')).toBeVisible();
});

test('DS-12 DS-14 缩放后框选、对齐、包围分区，折叠移动后再展开', async ({page}) => {
  const home = frame(page), detail = frame(page,'detail');
  const before = await rect(home);
  await button(page,'缩小').click();
  await expect.poll(async () => (await rect(home)).width).toBeLessThan(before.width);
  const a = await rect(home), b = await rect(detail);
  await drag(page,b.x+30,b.y+90,0,54);
  await drag(page,a.x-15,a.y+25,b.x-a.x+85,130);
  await button(page,'顶部对齐').click();
  await expect.poll(async () => Math.abs((await rect(home)).y-(await rect(detail)).y)).toBeLessThan(1);
  await button(page,'创建分区').click();
  const grouped = await rect(home);
  await button(page,'折叠分区').click(); await expect(home).toHaveCount(0);
  const section = await rect(stage(page).locator('.dsb-section'));
  await drag(page,section.x+120,section.y+130,45,30);
  await button(page,'展开分区').click();
  expect((await rect(home)).x).toBeGreaterThan(grouped.x+25);
  await button(page,'解散分区').click(); await expect(detail).toBeVisible();
});

test('DS-13 设备预设改变真实 iframe 排版，观看倍率不改变文档视口', async ({page}) => {
  await frame(page).click();
  const width = () => frame(page).locator('iframe').evaluate(el => el.clientWidth);
  expect(await width()).toBe(390);
  await page.getByLabel('设备预设',{exact:true}).selectOption('1440x900');
  await expect.poll(width).toBe(1440);
  await button(page,'适应全部').click(); await button(page,'缩小').click();
  expect(await width()).toBe(1440);
  await page.getByLabel('设备预设',{exact:true}).selectOption('390x844');
  await expect.poll(width).toBe(390);
});

test('DS-14 DS-15 单击选择、双击进入、画布内手工编辑，图层选择自动进入', async ({page}) => {
  const home = frame(page), detail = frame(page,'detail');
  await detail.click(); await expect(detail).toHaveAttribute('data-editing','false');
  await home.dblclick(); await expect(home).toHaveAttribute('data-editing','true');
  const hero = home.frameLocator('iframe').locator('[data-ds-id="hero"]');
  await hero.dblclick(); await page.keyboard.press('Control+a'); await page.keyboard.insertText('新的山野'); await page.keyboard.press('Enter');
  await expect(hero).toHaveText('新的山野');
  await detail.click(); await expect(home).toHaveAttribute('data-editing','false');
  await home.click(); await page.getByTestId('layer-hero').click();
  await expect(home).toHaveAttribute('data-editing','true');
  await expect(home.locator('iframe')).toHaveCSS('pointer-events','auto');
  await expect(detail.locator('iframe')).toHaveCSS('pointer-events','none');
});

test('DS-14 小地图定位、视野回退和跨模式倍率', async ({page}) => {
  const home = frame(page), before = await rect(home);
  await button(page,'小地图').click();
  await page.getByTestId('board-minimap').click({position:{x:48,y:55}});
  await expect.poll(async () => Math.abs((await rect(home)).x-before.x)).toBeGreaterThan(15);
  await button(page,'返回上一视野').click();
  await expect.poll(async () => Math.abs((await rect(home)).x-before.x)).toBeLessThan(1);
  await button(page,'缩小').click();
  await expect.poll(async () => (await rect(home)).width).toBeLessThan(before.width);
  const zoom = await stage(page).getAttribute('data-zoom');
  await page.getByTestId('mode-prototype').click(); await expect(stage(page)).toHaveAttribute('data-zoom',zoom!);
  await page.getByTestId('mode-design').click(); await expect(stage(page)).toHaveAttribute('data-zoom',zoom!);
});

test('DS-14 Alt 显示间距、从标尺拉出辅助线，关闭标尺不影响选区', async ({page}) => {
  const detail = await rect(frame(page,'detail'));
  await page.keyboard.down('Alt'); await page.mouse.move(detail.x+40,detail.y+100);
  await expect(stage(page).locator('.dsb-overlay text')).toContainText('90 px');
  await page.keyboard.up('Alt');
  await page.getByTestId('board-zoom').click(); await stage(page).getByText('标尺和辅助线',{exact:true}).click();
  const ruler = await rect(stage(page).locator('.dsb-ruler.dsb-x'));
  await drag(page,ruler.x+160,ruler.y+8,0,160);
  await expect(stage(page).locator('.dsb-line.dsb-y')).toHaveCount(1);
  await page.getByTestId('board-zoom').click(); await stage(page).getByText('标尺和辅助线',{exact:true}).click();
  await expect(stage(page).locator('.dsb-line')).toHaveCount(0);
  await expect(frame(page)).toHaveAttribute('data-level','Active');
});

test('DS-41 图层元素拖线到另一画布，再从画板删除，不影响已有连线', async ({page}) => {
  await page.getByTestId('layer-hero').click(); await page.getByTestId('mode-prototype').click();
  await expect(frame(page).locator('.dsb-element-port')).toBeVisible();
  const edges = stage(page).locator('[data-testid^="wire-"]'), count = await edges.count();
  const port = await rect(page.getByTestId('port-home')), target = await rect(frame(page,'detail'));
  const x = port.x+port.width/2, y = port.y+port.height/2;
  await drag(page,x,y,target.x+target.width/2-x,target.y+target.height/2-y);
  await expect(edges).toHaveCount(count+1);
  const added = stage(page).locator('.dsb-wire').last();
  await expect(added.locator('button').first()).toHaveAttribute('title',/hero/);
  await added.getByTitle('删除连线').click(); await expect(edges).toHaveCount(count);
});

test('DS-15 DS-49 视口外再返回，活动 iframe 保活并记录真实平移帧样本', async ({page},info) => {
  const home = frame(page), view = await rect(stage(page)), iframe = await home.locator('iframe').elementHandle();
  const before = await rect(home);
  const sampling = page.evaluate(() => new Promise<number[]>(resolve => {
    const t: number[] = []; function sample(now: number) { t.push(now); if (t.length < 30) requestAnimationFrame(sample); else resolve(t); } requestAnimationFrame(sample);
  }));
  await page.mouse.move(view.x+25,view.y+140); await page.mouse.wheel(2400,0);
  await expect.poll(async () => (await rect(home)).x).toBeLessThan(view.x-before.width);
  await expect(home).toHaveAttribute('data-level','Active');
  await button(page,'返回上一视野').click();
  await expect.poll(async () => Math.abs((await rect(home)).x-before.x)).toBeLessThan(1);
  expect(await iframe!.evaluate(el=>el.isConnected)).toBe(true);
  const stats = sampleStats(await sampling);
  expect(stats.count).toBeGreaterThan(0);
  await info.attach('board-sample.json',{body:JSON.stringify({ ...stats, resident:await stage(page).getAttribute('data-resident') }),contentType:'application/json'});
});
