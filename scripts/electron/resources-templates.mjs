import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { strFromU8, unzipSync, zipSync, strToU8 } from 'fflate';
import { button, file, json } from './resources-ui.mjs';

const shop = '山形器物 · 移动商店', title = '个人器物店', guide = 'DS36：核对取件码对比度';
const headline = '手心的一点暖';

async function inventory({ ui, resource }) {
  await resource('模板');
  const panel = ui('templates-panel'), category = panel.getByLabel('模板分类');
  const actual = [];
  for (const kind of ['项目', '页面', '布局', 'AI 指引']) {
    await category.selectOption(kind);
    const names = await panel.locator('.ds-box b').allTextContents();
    assert(names.length > 0, `Empty category ${kind}`);
    actual.push(...names);
    if (kind !== 'AI 指引') {
      await expect(panel.locator('iframe')).toHaveCount(names.length);
      for (const preview of await panel.locator('iframe').all()) {
        await expect(preview.contentFrame().locator('main')).toHaveText(/\S/);
      }
    }
  }
  await category.selectOption('资源清单');
  const rows = await panel.locator('.ds-box').evaluateAll(cards => cards.map(card => ({
    label: card.querySelector('b').textContent, detail: card.querySelector('p').innerText,
    source: card.querySelector('small').textContent,
  })));
  for (const { label, detail, source } of rows) {
    assert.match(label, / · \d+\.\d+\.\d+$/);
    assert.match(detail, /内置 · 离线/);
    assert.match(source, /^(Design Studio 原创 · 随插件使用，可编辑及导出设计|bootstrap · MIT|lucide-react · ISC \/ MIT)$/);
  }
  const names = rows.map(row => row.label.split(' · ').slice(0, -1).join(' · '));
  for (const name of actual) assert(names.includes(name), `Not in inventory: ${name}`);
  assert(names.includes('Lucide React'));
  const kits = rows.filter(row => row.detail.startsWith('组件库'));
  assert.equal(kits.length, 16);
  await resource('组件');
  const controls = ui('components-panel'), library = controls.getByLabel('浏览组件库');
  const options = await library.locator('option').evaluateAll(nodes => nodes.filter(n => / · (移动|Web|跨端)$/.test(n.textContent)).map(n => n.value));
  assert.deepEqual(options, kits.map(k => k.label.split(' · ')[0]));
  for (const { label, detail } of kits) {
    const [name, version] = label.split(' · ');
    await library.selectOption(name);
    const listed = detail.split('HTML / CSS · ').at(-1).trim().split('、');
    assert(listed.length >= 5, label);
    await expect(controls.locator('section').first().locator('.ds-kit-list button')).toHaveText(listed);
    await expect(controls).toContainText(name === 'Bootstrap' ? `官方运行 · Bootstrap ${version} / MIT` : '不含官方框架运行时');
    await expect(controls.frameLocator('iframe').locator('button')).toHaveText('继续');
    await expect(controls.getByRole('alert')).toHaveCount(0);
  }
  console.log(`PASS DS-40/53 inventory: ${rows.length} offline records, ${kits.length} component lists, ${actual.length} templates/guides`);
}

export async function templates(t) {
  const { ui, studio, resource, download, frame, active, save } = t;
  await t.blank('模板工作区');
  await inventory(t);
  await resource('模板');
  const seed = await active.getAttribute('data-frame-id');
  for (const [kind, id, content] of [['页面', 'habits', '早上好'], ['布局', 'kanban', '春季迭代']]) {
    const shelf = ui('templates-panel');
    await shelf.getByLabel('模板分类').selectOption(kind);
    const card = shelf.locator('section').filter({ has: ui(`create-${id}`) });
    await button(card, '添加到画板').click();
    await expect(frame.locator('h1')).toHaveText(content);
  }
  await t.layers();
  await expect(studio.locator('.de-frame .de-name')).toHaveText(['画布 1', '今日习惯', '迭代看板']);
  await t.select(seed);
  await save();
  await resource('模板');
  const panel = ui('templates-panel'), category = panel.getByLabel('模板分类');
  const click = name => button(panel, name).click();
  await ui('create-atelier').click();
  await expect(frame.locator('h1')).toHaveText(headline, { timeout: 15_000 });
  const original = await active.getAttribute('data-frame-id');
  await ui('add-text').click();
  await expect(frame.getByText('双击编辑文字')).toHaveCount(1);
  await resource('模板');
  await category.selectOption('AI 指引');
  const review = panel.locator('form').filter({ hasText: '移动端路径评审' });
  await review.getByLabel('移动端路径评审').fill(guide);
  await button(review, '追加到设计规范').click();
  await save();
  await click('保存为模板');
  await panel.getByLabel('模板名称').fill(title);
  await click('保存快照');
  await expect(panel).toContainText('3 张画布 · 4 个交互');
  const exported = await download(button(panel, '导出模板'), /\.ds-template\.json$/);
  const bundle = JSON.parse(exported.data.toString());
  const project = bundle.files['project.json'];
  assert.equal(bundle.name, title);
  assert.equal(project.name, shop);
  assert(project.design.includes(guide));
  assert.equal(project.flows[0].start, original);
  assert(project.boards[0].frames[0].html.includes('双击编辑文字'));
  const picker = panel.getByLabel('模板包');
  for (const [patch, message] of [
    [{ version: 99 }, '不兼容的模板版本'], [{ license: ' ' }, '许可证'],
    [{ files: { ...bundle.files, '../other': 'not allowed' } }, '模板包路径无效'],
    [{ files: { 'project.json': { ...project, links: project.links.map(l => ({ ...l, to: 'absent' })) } } }, '缺少原型目标'],
  ]) {
    await picker.setInputFiles(file('invalid.json', { ...bundle, ...patch }));
    await expect(panel.getByRole('alert')).toContainText(message);
    await expect(button(panel, '确认导入')).toHaveCount(0);
    await expect(active).toHaveAttribute('data-frame-id', original);
  }
  await picker.setInputFiles(exported.path);
  await expect(panel).toContainText('更新预览 · v1 → v1');
  await click('确认导入');
  await picker.setInputFiles(file('upgrade.json', { ...bundle, release: 2, name: '器物店升级' }));
  await expect(panel).toContainText('更新预览 · v1 → v2');
  await expect(panel).toContainText('仅替换同编号模板，不修改已有项目');
  await click('取消');
  await expect(panel).toContainText(`${title} · v1`);
  await expect(panel).not.toContainText('器物店升级');
  await click('新建副本');
  await expect(active).toHaveAttribute('data-frame-id', /^node-/, { timeout: 15_000 });
  const copy = await active.getAttribute('data-frame-id');
  assert.notEqual(copy, original);
  await expect(frame.getByText('双击编辑文字')).toHaveCount(1);
  await resource('设计系统');
  await expect(ui('system-panel').getByLabel('DESIGN.md')).toHaveValue(project.design);
  await resource('模板');
  await ui('create-atelier').click();
  await expect(active).toHaveAttribute('data-frame-id', /^frame-/);
  await expect(frame.locator('h1')).toHaveText(headline);
  await expect(frame.getByText('双击编辑文字')).toHaveCount(0);
  await resource('设计系统');
  await expect(ui('system-panel').getByLabel('DESIGN.md')).not.toHaveValue(project.design);
  await button(studio.locator('.ws-tabs'), title).click();
  await expect(active).toHaveAttribute('data-frame-id', copy);
  console.log('PASS DS-36/40: edited mobile shop, template round trip, original untouched, upgrade preview, incompatible/license/path/link rejection');
  return copy;
}

async function play(root, capture = false, pointer = false) {
  const player = root.getByTestId('prototype-player');
  await expect(player).toBeVisible();
  const screen = player.frameLocator('iframe');
  await expect(screen.locator('h1')).toHaveText(headline);
  // Native keyboard activation also works through the scaled, nested viewer frame.
  async function activate(id) {
    const action = screen.locator(`[data-ds-id="${id}"]`);
    await expect(action).toBeVisible();
    await expect(action).toBeEnabled();
    await expect(player.locator('iframe')).toHaveCSS('visibility', 'visible');
    if (pointer) {
      const host = player.locator('iframe');
      await host.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); });
      await action.scrollIntoViewIfNeeded();
      const frame = await host.boundingBox();
      const pos = await action.evaluate(el => {
        const r = el.getBoundingClientRect(), x = r.left+r.width/2, y = r.top+r.height/2;
        return { x:x/innerWidth, y:y/innerHeight, hit:el.contains(document.elementFromPoint(x,y)) };
      });
      assert(frame && pos.hit);
      return action.page().mouse.click(frame.x + frame.width * pos.x, frame.y + frame.height * pos.y);
    }
    // A transition removes the originating iframe during key handling. Send
    // the key via the page only after the real nested control owns focus.
    await action.focus();
    await expect(action).toBeFocused();
    await action.page().keyboard.press('Enter');
  }
  await activate('view');
  await expect(screen.locator('h2')).toHaveText('赤陶马克杯　¥ 168');
  if (capture) {
    await expect(screen.locator('[data-ds-id="buy"]')).toBeInViewport();
    await player.locator('iframe').screenshot({ path: 'docs/reports/screens/mobile.png', animations: 'disabled' });
  }
  await activate('buy');
  await expect(screen.getByText(/取件码.*S-107/)).toBeVisible();
  await activate('again');
  await expect(screen.locator('h1')).toHaveText(headline);
}

export async function distribution(t, copy) {
  const { studio, ui, layers, output, offline, active, frame } = t;
  await layers();
  await button(studio, '添加画板').click();
  await ui('new-frame').click();
  await ui('add-element').click();
  await ui('insert-heading').click();
  await expect(frame.locator('h2')).toHaveText('欢迎登录');
  await layers();
  await studio.getByLabel('当前画板', { exact: true }).selectOption({ label: 'iOS' });
  await t.select(copy);
  await t.save();
  await ui('export').click();
  const html = await output('html', /\.html$/);
  const demo = await output('prototype', /\.html$/);
  const viewer = await output('viewer', /\.html$/);
  const archive = await output('project');
  const files = unzipSync(archive.data);
  const p = json(files, 'project.json'), boards = p.boards.map(b => json(files, b.path));
  const ids = boards[0].frames.map(f => f.id);
  assert.deepEqual(boards.map(b => b.frames.length), [3, 1]);
  assert.equal(ids[0], copy);
  assert.equal(json(files, p.flows)[0].start, copy);
  const links = json(files, p.links);
  assert.equal(links.length, 4);
  for (const link of links) assert(ids.includes(link.from) && ids.includes(link.to));
  assert(strFromU8(files['DESIGN.md']).includes(guide));
  await t.close();
  await offline(html.path, async page => {
    await expect(page.locator('h1')).toHaveText(headline);
    await expect(page.locator('[data-ds-id="view"]')).toBeVisible();
    await expect(page.locator('script, [contenteditable], [data-ds-cursor]')).toHaveCount(0);
  });
  await offline(demo.path, page => play(page, true));
  await offline(viewer.path, async page => {
    await expect(page.locator('header strong')).toHaveText(`${title} · 只读`);
    await expect(page.locator('article iframe')).toHaveCount(3);
    await expect(page.locator('article iframe').first()).toHaveAttribute('sandbox', '');
    const zoom = page.locator('output'), initial = await zoom.textContent();
    await page.locator('#minus').click();
    await expect(zoom).not.toHaveText(initial);
    await button(page, '适应').click();
    await expect(zoom).toHaveText(initial);
    const menu = page.getByLabel('画板');
    await menu.selectOption('1');
    await expect(page.frameLocator('article iframe').locator('h2')).toHaveText('欢迎登录');
    await menu.selectOption('0');
    await button(page, '演示').click();
    await expect(menu).toBeDisabled();
    await play(page.frameLocator('main > iframe'));
    await button(page, '返回画板').click();
    await expect(menu).toBeEnabled();
    await expect(page.locator('article')).toHaveCount(3);
  });
  await t.importing();
  const bad = zipSync({ ...files, 'DESIGN.md': strToU8('changed without updating project checksums') });
  await ui('exchange-files').setInputFiles(file('invalid.zip', bad, 'application/zip'));
  await expect(ui('exchange-import').getByRole('alert')).toContainText('工程校验失败：DESIGN.md');
  await expect(ui('exchange-open')).toBeDisabled();
  await ui('exchange-files').setInputFiles(archive.path);
  await t.open('2 个画板 · 4 张画布 · 0 个素材 · 4 条交互');
  await expect(active).toHaveAttribute('data-frame-id', copy);
  await expect(frame.getByText('双击编辑文字')).toHaveCount(1);
  await ui('mode-preview').click();
  // Also exercise pointer hit testing in the re-imported Electron preview;
  // keyboard playback above covers both exported players, including nested frames.
  await play(studio, false, true);
  await button(studio, '返回设计').click();
  console.log('PASS DS-47/53: exported HTML, prototype, read-only viewer zoom, boards, playback, corrupted ZIP rejection and reimport playback');
  return { ids, originalId: p.id };
}
