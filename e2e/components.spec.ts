import { test, expect, type Page } from '@playwright/test';

const panel = (page: Page) => page.getByTestId('components-panel');
const home = (page: Page) => page.getByTestId('frame-home').frameLocator('iframe');
const action = (page: Page, name: string) => panel(page).getByRole('button',{ name,exact:true }).click();
const library = (page: Page, name: string) => panel(page).getByLabel('浏览组件库').selectOption(name);

test.beforeEach(async ({page}) => { await page.goto('/?sample=1'); });

test('DS-32 提取真实标题，发布快照、自定义库、停用不破坏页面',async ({page}) => {
  await page.getByTestId('layer-hero').click();
  await page.getByTestId('resources').click();
  await panel(page).locator('summary').click();
  await panel(page).getByLabel('自定义库名').fill('山野组件');
  await action(page,'创建库');
  await action(page,'提取所选元素');
  await panel(page).getByLabel('组件名').fill('山野标题');
  await expect(panel(page).getByLabel('默认 text')).toHaveValue('发现山野');
  await action(page,'保存主组件');
  const hero = home(page).locator('[data-ds-id="hero"]');
  await expect(hero).toHaveAttribute('data-ds-component',/^component-/);
  await action(page,'发布到全局库');
  await expect(panel(page).getByLabel('浏览组件库')).toHaveValue('全局组件');
  await expect(panel(page).getByRole('button',{name:'山野标题',exact:true})).toBeVisible();
  await library(page,'山野组件');
  await panel(page).locator('summary').click();
  await action(page,'停用此库');
  await expect(hero).toHaveText('发现山野');
});

test('DS-33 从零创建，Playground 两实例覆盖、更新主组件、禁用和断链',async ({page}) => {
  await page.getByTestId('resources').click();
  await action(page,'新建组件');
  await panel(page).getByLabel('组件名').fill('路线入口');
  await panel(page).getByLabel('主组件 HTML').fill('<button>{{text}}</button>');
  await action(page,'保存主组件');
  for (const text of ['甲路线','乙路线']) {
    await panel(page).getByLabel('参数 text').fill(text);
    await action(page,'插入实例');
    await expect(home(page).getByText(text,{exact:true})).toHaveCount(1);
  }
  await action(page,'编辑主组件');
  await panel(page).getByLabel('主组件 HTML').fill('<button class="trail">{{text}}</button>');
  await action(page,'保存主组件');
  await expect(home(page).locator('button.trail')).toHaveText(['甲路线','乙路线']);
  await action(page,'实例 1');
  await panel(page).getByLabel('实例状态').selectOption('禁用');
  await action(page,'应用覆盖');
  await expect(home(page).locator('button.trail').first()).toBeDisabled();
  await action(page,'解除关联');
  await expect(home(page).locator('button.trail[data-ds-component]')).toHaveText('乙路线');
  await expect(home(page).locator('button.trail').first()).toHaveText('甲路线');
});

test('DS-34 应用三层品牌变量同步绑定控件，拒绝循环，回读 DESIGN.md',async ({page}) => {
  await page.getByTestId('resources').click();
  await library(page,'自研 iOS');
  await action(page,'插入实例');
  const button = home(page).locator('[data-ds-component="kit-ios-button"]');
  await expect(button).toHaveCount(1);
  await page.getByText('设计系统',{exact:true}).first().click();
  const system = page.getByTestId('system-panel');
  await system.getByRole('button',{name:'松绿'}).click();
  await expect(button).toHaveCSS('background-color','rgb(8, 119, 93)');
  await system.getByRole('button',{name:'鸢尾'}).click();
  await expect(button).toHaveCSS('background-color','rgb(89, 74, 215)');
  await system.getByLabel('切换主题').selectOption('松绿');
  await expect(button).toHaveCSS('background-color','rgb(8, 119, 93)');
  await system.getByLabel('变量值 primary').fill('{primary}');
  await expect(system.getByRole('alert')).toContainText('循环');
  await expect(system.getByRole('button',{name:'保存变量'})).toBeDisabled();
  await system.getByLabel('DESIGN.md').fill('# 移动端\n主按钮使用品牌色');
  await system.getByRole('button',{name:'保存规范'}).click();
  await page.getByText('组件',{exact:true}).first().click();
  await page.getByText('设计系统',{exact:true}).first().click();
  await expect(system.getByLabel('DESIGN.md')).toHaveValue('# 移动端\n主按钮使用品牌色');
});

test('DS-35 断网运行 Bootstrap 开关及 HTML 移动适配控件，画布包含 MIT 和隔离样式',async ({page,context}) => {
  await page.getByTestId('resources').click();
  await expect(panel(page)).toBeVisible();
  await context.setOffline(true);
  await library(page,'Bootstrap');
  await expect(panel(page)).toContainText('官方运行 · Bootstrap');
  await action(page,'开关');
  const preview = panel(page).frameLocator('iframe');
  const control = preview.getByRole('switch');
  await control.check();
  await expect(control).toBeChecked();
  await expect(control).toHaveCSS('background-color','rgb(13, 110, 253)');
  const downloading = page.waitForEvent('download');
  await action(page,'下载控件 HTML');
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('kit-bootstrap-check.html');
  const stream = await download.createReadStream();
  let exported = '';
  for await (const chunk of stream) exported += chunk.toString();
  expect(exported).toContain('Permission is hereby granted');
  expect(exported).toContain('@scope ([data-ds-bs])');
  expect(exported).toContain('role="switch"');
  expect(exported).not.toMatch(/<link|<script/);
  await action(page,'插入实例');
  await expect(home(page).locator('[data-ds-bs] .form-check-input')).toHaveCSS('appearance','none');
  expect(await home(page).locator('style[data-ds-bootstrap]').textContent()).toContain('Permission is hereby granted');
  await expect(page.locator('style[data-ds-bootstrap]')).toHaveCount(0);
  await library(page,'Vant');
  await expect(panel(page)).toContainText('不含官方框架运行时');
  await action(page,'列表单元格');
  await preview.locator('summary').click();
  await expect(preview.getByText('工作日送达')).toBeVisible();
  await action(page,'插入实例');
  await expect(home(page).locator('details[data-ds-component="kit-vant-cell"] summary')).toHaveText('配送方式');
});
