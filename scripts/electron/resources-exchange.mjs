import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { expect } from '@playwright/test';
import { button, file, json, svg } from './resources-ui.mjs';

export async function imports(t) {
  const { ui, frame, importing, open, offline, runRoot } = t;
  const input = ui('exchange-files'), panel = ui('exchange-import');
  await importing();
  for (const [format, sample] of Object.entries({
    Figma: { document: { children: [{ type: 'CANVAS', children: [{ type: 'FRAME', name: '首页' }] }] } },
    Sketch: { _class: 'page', layers: [{ _class: 'artboard', name: '首页' }] },
    Penpot: { objects: { a: { id: 'a', type: 'frame', name: '首页' } } },
  })) {
    await input.setInputFiles(file(`${format}.json`, sample));
    await expect(ui('exchange-summary')).toContainText(`${format} 有损转换：1 张画布`);
    await expect(ui('exchange-summary')).toContainText('保留位置、尺寸、文本和基础填充');
    await expect(ui('exchange-summary')).toContainText('组件关联和交互不保留');
  }
  for (const [bad, message] of [
    [file('broken.zip', 'not a zip', 'application/zip'), 'ZIP 损坏'],
    [file('bad-path.zip', zipSync({ '../file.html': strToU8('<p>outside</p>') }), 'application/zip'), '不安全的路径'],
    [file('invalid.fig', 'unsupported binary', 'application/octet-stream'), '不支持私有二进制'],
    [file('outside.html', '<img src="../outside.png">', 'text/html'), '依赖越出目录'],
    [file('loop.css', '@import "loop.css";', 'text/css'), 'CSS 循环引用'],
  ]) {
    await input.setInputFiles(bad);
    await expect(panel.getByRole('alert')).toContainText(message);
    await expect(ui('exchange-open')).toBeDisabled();
    await expect(ui('exchange-summary')).toHaveCount(0);
  }
  await button(panel, '粘贴片段').click();
  await expect(button(panel, '解析片段')).toBeDisabled();
  await panel.getByLabel('HTML 片段').fill('<main><p>片段导入</p></main>');
  await panel.getByLabel('CSS 样式').fill('p{color:#116644}');
  await button(panel, '解析片段').click();
  await open('1 张画布');
  await expect(frame.getByText('片段导入')).toHaveCSS('color', 'rgb(17, 102, 68)');

  const dir = join(runRoot, 'source-site');
  const originals = {
    'index.html': '<link rel="stylesheet" href="theme.css"><main><a href="other.html">进入详情</a><img src="icon.svg" alt="静态图"></main><script>document.body.textContent="SCRIPT_EXECUTED"</script>',
    'theme.css': 'a{color:#f03257}', 'icon.svg': svg('#0077ff'), 'other.html': '<h1>目录第二页</h1>',
  };
  await mkdir(dir);
  for (const [name, content] of Object.entries(originals)) await writeFile(join(dir, name), content);
  await importing();
  await ui('exchange-folder').setInputFiles(dir);
  await expect(ui('exchange-summary')).toContainText('脚本');
  await open('2 张画布 · 1 个素材 · 1 条交互');
  await expect(frame.locator('a')).toHaveCSS('color', 'rgb(240, 50, 87)');
  await expect(frame.locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml;base64,/);
  await ui('mode-preview').click();
  const player = ui('prototype-player'), screen = player.frameLocator('iframe');
  await screen.getByText('进入详情').click();
  await expect(screen.locator('h1')).toHaveText('目录第二页');
  await button(player, '返回设计').click();
  await ui('export').click();
  const site = await t.archive('site');
  await t.close();
  const destination = join(runRoot, 'exported-site');
  await mkdir(destination);
  assert.equal(Object.keys(site).length, 2);
  for (const [name, data] of Object.entries(site)) {
    assert.match(name, /^(?:index|page-[\w-]+)\.html$/);
    assert.doesNotMatch(Buffer.from(data).toString(), /<script|SCRIPT_EXECUTED/);
    await writeFile(join(destination, name), data);
  }
  await offline(join(destination, 'index.html'), async page => {
    await expect(page.locator('a')).toHaveCSS('color', 'rgb(240, 50, 87)');
    assert.equal(await page.locator('img').evaluate(img => img.naturalWidth), 80);
    await page.getByText('进入详情').click();
    await expect(page.locator('h1')).toHaveText('目录第二页');
  });
  assert.deepEqual((await readdir(dir)).sort(), Object.keys(originals).sort());
  for (const [name, content] of Object.entries(originals)) assert.equal(await readFile(join(dir, name), 'utf8'), content);
  console.log('PASS DS-45/47: format loss summaries, rejected inputs, snippet, directory, asset and offline ZIP navigation, sources unchanged');
}

// A portable project imported by the regular file picker, not editor state.
// Consecutive frames intentionally share a name. The note lies over the crop.
const art = (id, x, html, width = 220, height = 160) => ({ id, name: '画面', x, y: 0, width, height, html });
const paper = '<style>body{margin:0;background:white}</style>';
async function fixture(t, name, frames, assets = []) {
  await t.importing();
  const project = { id: 'fixture', name, version: 1, revision: 0, updatedAt: 1700000000000,
    boards: [{ id: 'media', name: '媒体画板', frames, items: [
      { id: 'helper', kind: 'note', x: 0, y: 0, width: 120, height: 80, color: '#ff0000', text: 'DO_NOT_EXPORT' },
    ] }], assets, links: [], flows: [], tokens: {}, components: [], libraries: [], design: '', data: {} };
  await t.ui('exchange-files').setInputFiles(file('project.json', project));
  await t.open(`${frames.length} 张画布 · ${assets.length} 个素材`);
}

// Decode actual downloaded images in a separate browser, without an editor or
// Studio bridge. Inspect every pixel of the uniform crop for leaked overlays.
async function bitmap(browser, bytes, mime) {
  const page = await browser.newPage({ offline: true });
  try {
    return await page.evaluate(async ({ type, base64 }) => {
      const img = new Image();
      img.src = `data:image/${type};base64,${base64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = new Uint32Array(data.buffer);
      return { size: [canvas.width, canvas.height], uniform: pixels.every(p => p === pixels[0]),
        center: [...ctx.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data] };
    }, { type: mime, base64: Buffer.from(bytes).toString('base64') });
  } finally { await page.close(); }
}

export async function media(t) {
  const { ui, panel, format, output, archive, browser, close } = t;
  await fixture(t, '单张透明背景', [art('alpha', 0,
    '<style>body{margin:0}</style><div data-ds-id="glass" style="width:80px;height:48px;background:rgba(255,0,0,.5)"></div>')]);
  await t.select('alpha','glass');
  await ui('export').click();
  const transparency=panel.getByLabel('保留透明背景');
  await expect(transparency).toBeChecked();
  for(const type of ['png','webp']) {
    const image=await bitmap(browser,(await output(type,new RegExp(`\\.${type}$`))).data,type);
    assert.deepEqual(image.size,[220,160]);
    assert.deepEqual(image.center,[0,0,0,0],`${type} frame must preserve transparent pixels`);
  }
  await ui('exchange-scope').selectOption('element');
  const glass=await bitmap(browser,(await output('png',/\.png$/)).data,'png');
  assert.deepEqual(glass,{size:[80,48],uniform:true,center:[255,0,0,128]});
  await transparency.uncheck();
  await ui('exchange-scope').selectOption('frame');
  const white=await bitmap(browser,(await output('png',/\.png$/)).data,'png');
  assert.deepEqual(white.center,[255,255,255,255]);
  await close();
  console.log('PASS DS-46: unsliced PNG/WebP alpha, 50% alpha element crop, white host background when unchecked');
  const font = await readFile(new URL('../../../host-design-studio/apps/desktop/src/assets/fonts/JetBrainsMono-400.woff2', import.meta.url));
  assert.equal(font.subarray(0, 4).toString(), 'wOF2');
  const data = `data:font/woff2;base64,${font.toString('base64')}`;
  await fixture(t, '媒体导出', [
    art('crop', 0, paper + '<div data-ds-id="patch" style="width:80px;height:48px;background:#0077ff"></div>'),
    art('vector', 260, paper + svg('#229977').replace('<svg ', '<svg data-ds-id="shape" ')),
  ], [{ name: 'unconfirmed.woff2', id: 'unconfirmed', kind: 'font', data }]);
  await t.select('crop', 'patch');
  await ui('export').click();
  const scope = ui('exchange-scope');
  await panel.getByLabel('保留透明背景').uncheck();
  await expect(panel).toContainText('宿主截图');
  await scope.selectOption('element');
  await button(panel, '2×').click();
  const crop = await output('png', /-patch@2x\.png$/);
  assert.deepEqual(await bitmap(browser, crop.data, 'png'), { size: [160, 96], uniform: true, center: [0, 119, 255, 255] });
  await panel.getByLabel('附尺寸标注').check();
  const annotated = await bitmap(browser, (await output('png', /\.png$/)).data, 'png');
  assert.equal(annotated.uniform, false);
  await panel.getByLabel('附尺寸标注').uncheck();
  await button(panel, '1×').click();
  for (const [key, ext] of [['jpeg', /\.jpg$/], ['webp', /\.webp$/]]) {
    await format(key);
    await panel.getByRole('slider').press('Home');
    await expect(panel).toContainText('质量 20%');
    const encoded = await output(key, ext);
    if (key === 'jpeg') assert.equal(encoded.data.readUInt16BE(), 0xffd8);
    else assert.equal(encoded.data.subarray(8, 12).toString(), 'WEBP');
    assert.deepEqual((await bitmap(browser, encoded.data, key)).size, [80, 48]);
  }
  await scope.selectOption('board');
  const pages = await archive('png');
  assert.deepEqual(Object.keys(pages).sort(), ['画面@1x-2.png', '画面@1x.png']);
  for (const bytes of Object.values(pages)) assert.deepEqual((await bitmap(browser, bytes, 'png')).size, [220, 160]);
  const pdf = (await output('pdf', /\.pdf$/)).data.toString('latin1');
  assert.match(pdf, /^%PDF-/);
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)?.length, 2);
  assert.equal(pdf.match(/\/MediaBox \[0 0 165 120\]/g)?.length, 2);
  await format('handoff');
  // Board capture temporarily changes the rendered frames. Wait for the
  // selected document to be laid out again before requesting its metrics.
  const patch = t.frame.locator('[data-ds-id="patch"]');
  await expect(patch).toBeVisible();
  await expect(patch).toHaveCSS('width', '80px');
  await expect(patch).toHaveCSS('height', '48px');
  await expect(patch).toHaveCSS('background-color', 'rgb(0, 119, 255)');
  await button(panel, '检查选中元素').click();
  await expect(panel).toContainText('80 × 48 px · x 0 y 0');
  await expect(panel).toContainText('未确认分发许可的字体不打包');
  const project = await archive('project');
  assert.deepEqual(json(project, 'project.json').assets, []);
  assert(!Object.keys(project).some(k => /\.(woff2?|ttf|otf)$/i.test(k)));
  assert(!Object.values(project).some(bytes => Buffer.from(bytes).includes(font)));
  await close();
  await t.select('vector', 'shape');
  await ui('export').click();
  await scope.selectOption('element');
  await button(panel, '2×').click();
  const vector = (await output('svg', /\.svg$/)).data.toString();
  assert.match(vector, /<svg .*width="160".*height="96"/);
  assert.match(vector, /<rect [^>]*fill="#229977"/);
  assert.doesNotMatch(vector, /<image|<script|DO_NOT_EXPORT/);
  await close();
  await fixture(t, '长页边界', [art('long', 0, '<style>body{margin:0}</style><p>长页</p>', 100, 8400),
    art('limit', 140, '<p>尺寸超限</p>', 3200, 100)]);
  await ui('export').click();
  const slices = await archive('png');
  assert.equal(Object.keys(slices).length, 2);
  assert.deepEqual(Object.values(slices).map(b => [Buffer.from(b).readUInt32BE(16), Buffer.from(b).readUInt32BE(20)]), [[100, 8192], [100, 208]]);
  const bottom = '画面-8192px@1x.png';
  assert.deepEqual((await bitmap(browser, slices[bottom], 'png')).center, [0, 0, 0, 0]);
  await panel.getByLabel('保留透明背景').uncheck();
  const opaque = await archive('png');
  assert.deepEqual((await bitmap(browser, opaque[bottom], 'png')).center, [255, 255, 255, 255]);
  await close();
  await t.select('limit');
  await ui('export').click();
  await button(panel, '4×').click();
  await ui('exchange-download').click();
  await expect(panel.getByRole('alert')).toContainText('尺寸超限');
  await close();
  await fixture(t, '内嵌字体', [art('inline', 0, `<style>@font-face{font-family:Probe;src:url(${data})}</style><p style="font-family:Probe">Font</p>`)]);
  await ui('export').click();
  await format('html');
  await ui('exchange-download').click();
  await expect(panel.getByRole('alert')).toContainText('未确认分发许可的内嵌字体');
  await close();
  console.log('PASS DS-38/46: real font omission and refusal, host crop pixels, labels, JPEG/WebP, vector SVG, duplicate names, multipage PDF, slicing, size rejection');
}
