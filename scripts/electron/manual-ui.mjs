import { expect } from '@playwright/test';

// Shared by the packaged work panel and Chromium. All IDs below come from the
// rendered document; no app globals, storage access or synthetic app events.
const name = '晨光登录原型';
const mobile = '手机登录页';
const desktop = '桌面登录页';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const active = page => page.locator('.dsb-frame[data-level="Active"]');
const inspector = page => page.getByTestId('editor-inspector');
const field = (page, name) => inspector(page).getByLabel(name, { exact: true });
const codeText = page => page.locator('.cm-content .cm-line').evaluateAll(lines => lines.map(line => line.textContent).join('\n'));

async function enter(page, label, value) {
  const input = field(page, label);
  await input.fill(value);
  await input.press(label === '文本内容' ? 'Control+Enter' : 'Enter');
}

async function insert(page, kind) {
  await page.getByTestId('add-element').click();
  await page.getByTestId(`insert-${kind}`).click();
}

export async function createBlank(page) {
  const ui = id => page.getByTestId(id);
  await ui('new-project').click();
  await expect(ui('create-project')).toBeDisabled();
  await ui('project-name').fill(name);
  const dialog = page.getByRole('dialog', { name: '新建项目' });
  await dialog.locator('summary').click();
  await expect(dialog.getByLabel('起始模板')).toHaveValue('');
  await expect(dialog.getByLabel('首张画布')).toHaveValue('390×844');
  await ui('create-project').click();
  await expect(active(page).frameLocator('iframe').locator('main')).toBeEmpty();
  await ui('resources').click();
  await expect(ui('components-panel').locator('summary').filter({ hasText: '管理库' })).toContainText('未启用');
  await button(page, '关闭抽屉').click();
  await expect(ui('undo')).toBeDisabled();
}

async function locate(page, title) {
  // Focus a real non-editable control before invoking the keyboard command.
  await page.getByTestId('tool-select').click();
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog').getByRole('textbox', { name: '搜索命令或画布' });
  await expect(search).toBeFocused();
  await page.keyboard.insertText(title);
  await search.press('Enter');
  await expect(search).toHaveCount(0);
  await expect(active(page).locator('.dsb-title strong')).toHaveText(title);
  await expect(active(page)).toBeInViewport();
}

async function sourceEdit(page, sheet, titleId) {
  const ui = id => page.getByTestId(id);
  const editor = ui('source-editor');
  const code = editor.locator('.cm-content');
  const heading = sheet.locator('h2');
  await ui(`layer-${titleId}`).click();
  await ui('mode-source').click();
  await expect(code).toContainText('欢迎登录');
  const before = await codeText(page);
  expect(before).toContain('linear-gradient');
  expect(before).toContain('登录主操作');
  // Select just the title with CodeMirror's own Find, not a document rewrite.
  await button(page, '在源码中查找').click();
  const search = editor.locator('input[name="search"]');
  await search.fill('欢迎登录');
  await search.press('End'); // CodeMirror commits the query on keyup, not input.
  await search.press('Enter');
  await search.press('Escape');
  await expect(code).toBeFocused();
  await page.keyboard.press('t'); // the board's insert-text binding must stay inactive
  await expect(code).toContainText('>t</h2>');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText('账号登录');
  await page.keyboard.press('Control+s');
  await expect(editor.locator('footer [role="status"]')).toHaveText('已同步');
  await expect(heading).toHaveText('账号登录');
  await expect(sheet.locator('main p')).toHaveCount(0);
  const edited = before.replace('欢迎登录', '账号登录');
  expect(await codeText(page)).toBe(edited);
  await ui('mode-design').click();
  await ui(`layer-${titleId}`).click();
  await expect(field(page, '文本内容')).toHaveValue('账号登录');
  await enter(page, '文本内容', '登录晨光');
  await expect(heading).toHaveText('登录晨光');
  await ui('mode-source').click();
  const final = edited.replace('账号登录', '登录晨光');
  await expect.poll(() => codeText(page)).toBe(final);
  await ui('mode-design').click();
  return final;
}

export async function authorLogin(page) {
  const ui = id => page.getByTestId(id);
  const boards = page.getByLabel('当前画板');
  const stage = ui('board-stage');
  await expect(boards).toBeInViewport();
  await expect(inspector(page)).toBeInViewport();
  const board = await boards.inputValue();
  const phone = await active(page).getAttribute('data-frame-id');
  const phoneFrame = ui(`frame-${phone}`);
  const sheet = phoneFrame.frameLocator('iframe');
  await enter(page, '画布名称', mobile);
  await button(page, '添加画板').click();
  await expect(boards.locator('option')).toHaveCount(2);
  await expect(boards).not.toHaveValue(board);
  await expect(stage.locator('[data-frame-id]')).toHaveCount(0);
  await boards.selectOption(board);
  await ui(`layer-frame-${phone}`).click();
  await expect(field(page, '宽度')).toHaveValue('390');
  await ui('new-frame').click();
  await enter(page, '画布名称', desktop);
  await field(page, '设备预设').selectOption('1440x900');
  await expect(field(page, '宽度')).toHaveValue('1440');
  const wide = await active(page).getAttribute('data-frame-id');
  expect(wide).not.toBe(phone);
  const wideFrame = ui(`frame-${wide}`);
  await insert(page, 'heading');
  await enter(page, '文本内容', '桌面登录');
  await expect(wideFrame.frameLocator('iframe').locator('h2')).toHaveText('桌面登录');
  await ui('board-zoom').click();
  await page.locator('.dsb-menu').getByText('适应全部', { exact: true }).click();
  await expect(phoneFrame).toBeInViewport();
  await expect(wideFrame).toBeInViewport();
  const a = await phoneFrame.boundingBox(), b = await wideFrame.boundingBox();
  expect(a.x + a.width).toBeLessThan(b.x);
  expect(a.y).toBeCloseTo(b.y, 0);
  await locate(page, mobile);
  await expect(phoneFrame).toHaveAttribute('data-level', 'Active');
  const branch = page.locator('.de-branch').filter({ has: ui(`layer-frame-${phone}`) });
  for (const kind of ['heading', 'input', 'button', 'password']) await insert(page, kind);
  const main = sheet.locator('main');
  // The design sandbox intentionally neutralizes password inputs; check source separately.
  const password = 'input[aria-label="密码"][type="text"]';
  await expect(main.locator(`button + ${password}`)).toHaveCount(1);
  await branch.getByLabel('上移图层').click();
  await expect(main.locator(`${password} + button`)).toHaveCount(1);
  await ui('undo').click();
  await expect(main.locator(`button + ${password}`)).toHaveCount(1);
  await ui('redo').click();
  await expect(main.locator(`${password} + button`)).toHaveCount(1);
  await branch.getByTestId('layer-root').click();
  await button(page, 'Flex').click();
  await field(page, '方向').selectOption('column');
  await enter(page, '行间距', '18');
  await enter(page, '内边距', '24');
  await expect(main).toHaveCSS('flex-direction', 'column');
  await expect(main).toHaveCSS('row-gap', '18px');
  const action = main.locator('button');
  const actionId = await action.getAttribute('data-ds-id');
  const titleId = await main.locator('h2').getAttribute('data-ds-id');
  await branch.getByTestId(`layer-${actionId}`).click();
  await enter(page, '图层名称', '登录主操作');
  await button(page, '线性渐变').click();
  await enter(page, '色标位置 1', '12%');
  await expect(action).toHaveCSS('background-image', /linear-gradient\(.*12%/);
  const gradient = await action.evaluate(el => getComputedStyle(el).backgroundImage);
  const source = await sourceEdit(page, sheet, titleId);
  await locate(page, desktop);
  await expect(wideFrame.frameLocator('iframe').locator('h2')).toHaveText('桌面登录');
  await locate(page, mobile);
  await branch.getByTestId(`layer-${actionId}`).click();
  await expect(sheet.locator(`[data-ds-selection="${actionId}"]`)).toBeVisible();
  await button(page, '切换工作台主题').click();
  await expect(page.locator('.ws-root')).toHaveAttribute('data-theme', 'dark');
  await expect(action).toHaveCSS('background-image', gradient);
  await button(page, '切换工作台主题').click();
  await expect(page.locator('.ws-root')).toHaveAttribute('data-theme', 'light');
  await expect(action).toHaveCSS('background-image', gradient);
  const zoom = await stage.getAttribute('data-zoom');
  await stage.getByTitle('缩小', { exact: true }).click();
  await expect(stage).not.toHaveAttribute('data-zoom', zoom);
  await ui('save').click();
  await expect(page.locator('.ws-toast')).toHaveText('工程已保存');
  await expect(page.locator('.ws-save')).toHaveText('已保存');
  return { board, phone, wide, actionId, source, gradient, zoom: await stage.getAttribute('data-zoom'),
    transform: await stage.locator('.dsb-world').evaluate(el => el.style.transform) };
}

export async function verifyLogin(page, saved) {
  const frame = page.getByTestId(`frame-${saved.phone}`);
  await expect(frame).toHaveAttribute('data-level', 'Active');
  const sheet = frame.frameLocator('iframe');
  await expect(sheet.locator('main')).toHaveCSS('display', 'flex');
  await expect(sheet.locator('main')).toHaveCSS('flex-direction', 'column');
  await expect(sheet.locator('main')).toHaveCSS('row-gap', '18px');
  await expect(sheet.locator('main')).toHaveCSS('padding-top', '24px');
  await expect(sheet.locator('h2')).toHaveText('登录晨光');
  expect(saved.source).toContain('type="password"');
  await expect(sheet.locator('main > h2 + input[aria-label="账号"] + input[aria-label="密码"][type="text"] + button')).toHaveText('登录');
  await expect(sheet.locator('main button')).toHaveCSS('background-image', saved.gradient);
  await expect(sheet.locator(`[data-ds-selection="${saved.actionId}"]`)).toBeVisible();
  await expect(sheet.locator('main p, [data-ds-cursor]')).toHaveCount(0);
  await expect(page.getByTestId('board-stage')).toHaveAttribute('data-zoom', saved.zoom);
}

export async function checkNarrow(page, saved) {
  const ui = id => page.getByTestId(id);
  await expect(page.locator('.de-layers')).toHaveCount(0);
  await expect(inspector(page)).toHaveCount(0);
  await ui('layers').click();
  await expect(ui(`layer-${saved.actionId}`)).toHaveAttribute('aria-pressed', 'true');
  await ui('resources').click();
  await expect(page.locator('.de-layers')).toHaveCount(0);
  await expect(ui('components-panel')).toBeInViewport();
  await ui('assets').click();
  await expect(ui('components-panel')).toHaveCount(0);
  await expect(ui('asset-library')).toBeInViewport();
  await button(page, '属性面板').click();
  await expect(ui('asset-library')).toHaveCount(0);
  await expect(inspector(page)).toBeInViewport();
  await expect(field(page, '图层名称')).toHaveValue('登录主操作');
  await page.keyboard.press('Escape');
  await expect(inspector(page)).toHaveCount(0);
  await expect(ui('add-element')).toBeInViewport();
  await verifyLogin(page, saved);
}

export async function closeLogin(page) {
  await button(page, `关闭 ${name}`).click();
  await expect(page.getByTestId('board-stage')).toHaveCount(0);
  await expect(button(page, `打开 ${name}`)).toBeVisible();
}

export async function reopenLogin(page, saved) {
  await button(page, `打开 ${name}`).click();
  await verifyLogin(page, saved);
}

// Compare once the original window dimensions and side panels are restored.
export async function verifyRestored(page, saved) {
  const boards = page.getByLabel('当前画板');
  await expect(boards).toHaveValue(saved.board);
  await expect(boards.locator('option')).toHaveCount(2);
  await expect(page.locator('.de-frame .de-name')).toHaveText([mobile, desktop]);
  await expect(page.getByTestId(`layer-${saved.actionId}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(field(page, '图层名称')).toHaveValue('登录主操作');
  await expect.poll(() => page.locator('.dsb-world').evaluate(el => el.style.transform)).toBe(saved.transform);
  await page.getByTestId('mode-source').click();
  await expect.poll(() => codeText(page)).toBe(saved.source);
  await page.getByTestId('mode-design').click();
  await locate(page, desktop);
  await expect(active(page)).toHaveAttribute('data-frame-id', saved.wide);
  await expect(field(page, '宽度')).toHaveValue('1440');
  await expect(active(page).frameLocator('iframe').locator('h2')).toHaveText('桌面登录');
}

export async function checkSandbox(page) {
  const ui = id => page.getByTestId(id);
  // Local imported document, not code evaluated by the test in the renderer.
  const html = `<main><p id="probe">脚本未运行</p><script>
    let denied = false;
    try { void parent.document; } catch (e) { denied = e.name === 'SecurityError'; }
    const isolated = ['pluginBridge','piDesktop','require','process','ipcRenderer'].every(k => typeof window[k] === 'undefined');
    document.querySelector('#probe').textContent = denied && isolated ? '已执行且隔离' : '隔离失败';
  </script></main>`;
  await ui('import').click();
  await ui('exchange-files').setInputFiles({ name: 'isolation.html', mimeType: 'text/html', buffer: Buffer.from(html) });
  await expect(ui('exchange-summary')).toContainText('脚本');
  await ui('exchange-open').click();
  const design = active(page).locator('iframe');
  await expect(design).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(design.contentFrame().locator('#probe')).toHaveText('脚本未运行');
  expect(await design.evaluate(el => el.contentDocument === null)).toBe(true);
  await ui('mode-preview').click();
  const frame = ui('prototype-player').locator('iframe');
  const result = frame.contentFrame().locator('#probe');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(result).toHaveText('脚本未运行');
  for (const allow of [false, true]) {
    const [message] = await Promise.all([
      page.waitForEvent('dialog', { timeout: 10_000 }).then(async dialog => {
        if (allow) await dialog.accept(); else await dialog.dismiss();
        return dialog.message();
      }),
      button(page, '允许页面 JS').click(),
    ]);
    expect(message).toContain('仅在本次预览');
    await expect(result).toHaveText(allow ? '已执行且隔离' : '脚本未运行');
  }
  expect(await frame.evaluate(el => el.contentDocument === null)).toBe(true);
  await button(page, '返回设计').click();
  await expect(design.contentFrame().locator('#probe')).toHaveText('脚本未运行');
  await ui('mode-preview').click();
  await expect(button(page, '允许页面 JS')).toBeVisible();
  await expect(result).toHaveText('脚本未运行');
}

// Synthetic, offline content typed into CodeMirror, shared by the board and the native player.
export function trailPage(title, interactive = false) {
  return `<!doctype html><html lang="zh-CN"><head><style>
* { box-sizing: border-box }
body { margin: 0; color: #173f36; background: #f5f6ed; font: 16px/1.5 system-ui, sans-serif }
main { padding: 4vh 5vw; min-height: 100vh }
header, footer, article, nav { display: flex; align-items: center; justify-content: space-between }
header { margin-bottom: 3vh; font-size: 18px; font-weight: 750 }
small, footer { color: #537366; font-size: 13px; letter-spacing: 1px }
section { display: grid; gap: 3vh }
.scene { background: radial-gradient(circle at 71% 29%, #fff6c1 0 8%, transparent 8.3%), linear-gradient(#a1cebd, #ffe0ac 66%); position: relative; overflow: hidden; border-radius: 22px }
.scene::before, .scene::after { content: ''; position: absolute; inset: 0; background: #57917c; clip-path: polygon(0 65%, 24% 37%, 40% 52%, 60% 40%, 87% 62%, 100% 51%, 100% 100%, 0 100%) }
.scene::after { background: linear-gradient(165deg, #3c856e, #103b37); clip-path: polygon(0 58%, 38% 76%, 76% 55%, 100% 46%, 100% 100%, 0 100%) }
figure { margin: 0; min-height: 27vh }
figcaption { position: absolute; left: 24px; bottom: 18px; color: white; z-index: 1; letter-spacing: 2px }
h1 { font-size: clamp(35px, 4vw, 56px); margin: 0; color: #21735a }
nav { margin: 12px 0 4px; gap: 12px }
input, button { font: inherit; padding: 13px 18px; border-radius: 28px; border: 0 }
input { width: 100%; min-width: 0; background: white; border: 1px solid #c5d4ca }
button { flex: none; color: white; background: #18644d; cursor: pointer }
p { margin: 0; min-height: 24px; color: #55796f; font-size: 14px }
h2 { margin: 2vh 0; font-size: 21px }
aside { display: grid; gap: 14px }
article { background: white; padding: 12px; gap: 14px; box-shadow: 0 4px 16px #2249300a }
article .scene { width: 72px; height: 70px; border-radius: 12px; flex: none }
article:last-child .scene { filter: hue-rotate(-55deg) }
article div { flex: 1 } article small { display: block; margin-top: 5px }
footer { margin-top: 3vh; border-top: 1px solid #d8e1d4; padding-top: 2vh }
@media (min-width: 680px) {
  section { grid-template-columns: 1fr 1fr; gap: 4vw; align-items: center }
  figure { min-height: 41vh } aside { grid-template-columns: 1fr 1fr }
  article .scene { width: 26%; height: 14vh } article { padding: 18px }
  header { margin-bottom: 5vh } h2 { margin: 3vh 0 } footer { margin-top: 5vh }
}
</style></head><body>
<main data-ds-id="trip">
  <header>◒　山径计划　<small>TRAILS　/　07</small></header>
  <section>
    <figure class="scene" data-ds-name="山谷日出">
      <figcaption>06:15　·　云海观景台</figcaption>
    </figure>
    <div data-ds-name="路线查询">
      <small>${interactive ? '入口：{{route}}' : 'WEEKEND　/　轻徒步'}</small>
      <h1 data-ds-id="title">${title}</h1>
      <nav>
        <input data-ds-id="query" placeholder="目的地"${interactive ? ' data-ds-bind="page.query"' : ''}>
        <button data-ds-id="plan">加入计划</button>
      </nav>
      <p data-ds-id="result">${interactive ? '查询：{{page.query}}' : '热门目的地　·　溪谷　山间　湖畔'}</p>
      ${interactive ? '<b data-ds-if="page.saved">已加入周末计划</b>' : ''}
    </div>
  </section>
  <h2>本周精选路线</h2>
  <aside data-ds-name="周末精选">
    <article data-ds-id="lake" style="border-radius:8px">
      <i class="scene"></i>
      <div><b>青湖环线</b><small>6.2 km　·　约 2 小时</small></div>↗
    </article>
    <article data-ds-id="forest" style="border-radius:12px">
      <i class="scene"></i>
      <div><b>松林步道</b><small>9.8 km　·　约 4 小时</small></div>↗
    </article>
  </aside>
  <footer>晴　18°C　·　微风 <span>周末指南　→</span></footer>
</main></body></html>`;
}

export async function linkedViews(page, capture) {
  const ui = id => page.getByTestId(id);
  const board = page.getByLabel('当前画板');
  await board.selectOption({ index: 1 });
  await expect(ui('board-stage').locator('[data-frame-id]')).toHaveCount(0);
  await enter(page, '画板名称', '周末路线 · 响应式');
  await ui('new-frame').click();
  await enter(page, '画布名称', '路线发现 · 手机');
  const phone = await active(page).getAttribute('data-frame-id');
  await ui('mode-source').click();
  const source = ui('source-editor');
  await source.locator('.cm-content').press('Control+a');
  await page.keyboard.insertText(trailPage('山谷漫游'));
  await page.keyboard.press('Control+s');
  await expect(source.getByRole('status')).toHaveText('已同步');
  await expect(active(page).frameLocator('iframe').locator('h1')).toHaveText('山谷漫游');
  await ui('mode-design').click();
  await ui('linked-frame').click();
  await expect(inspector(page)).toContainText('共享源文件 · 路线发现 · 手机');
  const tablet = await active(page).getAttribute('data-frame-id');
  expect(tablet).not.toBe(phone);
  await enter(page, '画布名称', '路线发现 · 平板');
  await enter(page, '宽度', '410 * 2');
  await enter(page, '高度', '844');
  const frame = id => ui(`frame-${id}`);
  const sheet = id => frame(id).frameLocator('iframe');
  const layer = (id, key) => page.locator('.de-branch').filter({ has: ui(`layer-frame-${id}`) }).getByTestId(`layer-${key}`);
  const fit = async label => {
    await ui('board-zoom').click();
    await page.locator('.dsb-menu').getByText(label, { exact: true }).click();
  };
  await fit('适应全部');
  for (const id of [phone, tablet]) {
    await expect(frame(id)).toBeInViewport({ ratio: .99 });
    await expect(sheet(id).locator('article b')).toHaveText(['青湖环线', '松林步道']);
    const [a, b] = await sheet(id).locator('article').evaluateAll(rows => rows.map(row => row.getBoundingClientRect().top));
    if (id === phone) expect(b).toBeGreaterThan(a + 70);
    else expect(b).toBeCloseTo(a, 0);
  }

  // A single multi-edit on the linked frame must undo back to two distinct values on both surfaces.
  await layer(tablet, 'lake').click();
  await layer(tablet, 'forest').click({ modifiers: ['Shift'] });
  const radius = field(page, '圆角');
  await expect(radius).toHaveValue('混合');
  await enter(page, '圆角', '6 * 3');
  const checkRadii = async expected => {
    for (const id of [phone, tablet]) await expect.poll(() => sheet(id).locator('article')
      .evaluateAll(rows => rows.map(el => getComputedStyle(el).borderTopLeftRadius))).toEqual(expected);
  };
  await checkRadii(['18px', '18px']);
  await ui('undo').click();
  await checkRadii(['8px', '12px']);
  await ui('redo').click();
  await checkRadii(['18px', '18px']);

  // Reparent a pair of controls, enforce an inherited lock, then unwrap without losing either identity.
  const query = layer(phone, 'query'), plan = layer(phone, 'plan');
  await query.click();
  await plan.click({ modifiers: ['Control'] });
  await plan.press('Control+g');
  await enter(page, '图层名称', '查询控件组');
  const group = page.locator('.de-layer[data-primary="true"]').filter({ hasText: '查询控件组' });
  await button(group, '锁定').click();
  await query.click();
  await expect(field(page, '占位文字')).toBeDisabled();
  await expect(page.getByLabel('编组', { exact: true })).toBeDisabled();
  await expect(sheet(tablet).locator('nav > [data-ds-locked="true"] > input + button')).toHaveText('加入计划');
  await query.press('ArrowLeft');
  await button(group, '解锁').click();
  await button(page, '取消编组').click();
  for (const id of [phone, tablet]) await expect(sheet(id).locator('nav > input + button')).toHaveText('加入计划');
  await query.click();
  await enter(page, '占位文字', '搜索山谷或步道');
  await expect(sheet(tablet).getByPlaceholder('搜索山谷或步道')).toBeVisible();
  await layer(tablet, 'title').click();
  await enter(page, '文本内容', '山野漫游');
  await enter(page, '字号', '36');
  await field(page, '字号').press('Shift+ArrowUp');
  await expect(field(page, '字号')).toHaveValue('46px');
  await field(page, '字号').press('Escape');
  await expect(field(page, '字号')).toHaveValue('36px');
  for (const id of [phone, tablet]) {
    await expect(sheet(id).locator('h1')).toHaveText('山野漫游');
    await expect(sheet(id).locator('h1')).toHaveCSS('font-size', '36px');
    await expect(sheet(id).locator('footer')).toBeInViewport();
  }
  await expect(page.locator('.ws-save')).toHaveText('已保存', { timeout: 15000 });
  await expect(page.locator('.ws-toast')).toBeHidden();
  await capture('editor');
  await layer(phone, 'title').click();
  await button(inspector(page), '定位到源码').click();
  await expect(source).toBeInViewport();
  await fit('定位选区');
  await button(source, '定位选中元素').click();
  await expect(source.locator('.cm-line').filter({ hasText: '山野漫游' })).toBeInViewport();
  await expect(source.locator('.cm-content')).toContainText('搜索山谷或步道');
  await expect(sheet(phone).locator('h1')).toBeInViewport();
  await expect(frame(phone)).toBeInViewport({ ratio: .99 });
  await expect(source.getByRole('status')).toHaveText('已同步');
  await capture('source');

  // A dirty phone draft cannot win over a valid change made through its linked sibling.
  const code = source.locator('.cm-content');
  await code.press('Control+a');
  await page.keyboard.insertText('<h1 data-ds-id="title">未完成的改名');
  await expect(source.getByRole('alert')).toBeVisible();
  await ui('mode-design').click();
  await layer(tablet, 'title').click();
  await enter(page, '文本内容', '周末去山野');
  await layer(phone, 'title').click();
  await button(inspector(page), '定位到源码').click();
  await expect(source.getByRole('alert')).toContainText('草稿未覆盖新版本');
  await expect(button(source, '应用')).toBeDisabled();
  await expect(code).toContainText('未完成的改名');
  await expect(sheet(phone).locator('h1')).toHaveText('周末去山野');
  await button(source, '还原到有效版本').click();
  await button(source, '定位选中元素').click();
  await expect(code).toContainText('周末去山野');
  await expect(source.getByRole('status')).toHaveText('已同步');
  await ui('mode-design').click();
}
