import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { adminDemo } from '../src/demos/admin';
import { validateProject } from '../src/core/validate';
import { listElements } from '../src/document';
import { standalonePrototype } from '../src/prototype/export';
import { validImage } from '../src/resources/assets/library';
import { readSystem, resolveVariables } from '../src/design-system/tokens';

const data = () => validateProject(adminDemo());
const framesOf = (p: ReturnType<typeof data>) => p.boards.flatMap(b => b.frames);

test('DEMO-ADMIN 元信息、模型校验与演示规模', () => {
  const p = data();
  assert.equal(p.id, 'demo-admin');
  assert.equal(p.name, '企业中台');
  assert.equal(p.revision, 0);
  assert.equal(p.updatedAt, 1700000000001);
  assert.ok(p.boards.length >= 2 && framesOf(p).length >= 5);
  assert.ok(p.flows.length >= 2);
  assert.equal(p.boards[0].frames[0].id, 'ad-f-overview');
  const first = p.boards[0].frames[0].html;
  const firstId = /data-ds-id="([^"]+)"/.exec(first)?.[1];
  assert.equal(firstId, 'ad-start', '首画布首个 data-ds-id 为主入口 ad-start');
  for (const b of p.boards) {
    assert.ok(b.items.length > 0, `${b.id} 应有便签 / 批注 / 色板等辅助对象`);
    for (const it of b.items) assert.ok(it.id.startsWith('ad-'), it.id);
  }
  const kinds = new Set(p.boards.flatMap(b => b.items.map(i => i.kind)));
  for (const k of ['note', 'comment', 'palette', 'text', 'section', 'image']) assert.ok(kinds.has(k as never), `缺少辅助对象 ${k}`);
  for (const f of framesOf(p)) assert.ok(f.id.startsWith('ad-') && f.name.length > 0);
  for (const l of p.links) assert.ok(l.id.startsWith('ad-'));
  for (const c of p.components) assert.ok(c.id.startsWith('ad-comp-'));
  assert.equal(p.components.length, 7);
  assert.equal(p.libraries[0], '项目组件');
  assert.ok(p.design.length > 60 && Object.keys(p.tokens).length >= 24);
  const json = JSON.stringify(p);
  // 新增搜索空态、抽屉校验页与提交成功后的已发货详情状态页，仍保持轻量。
  assert.ok(Buffer.byteLength(json) < 340_000, `工程体积 ${Buffer.byteLength(json)} 过大`);
});

test('DEMO-ADMIN 链接全部可执行、每页 ID 唯一且素材合法', () => {
  const p = data();
  const frames = framesOf(p);
  const byId = new Map(frames.map(f => [f.id, f]));
  for (const f of frames) {
    const docs = [f.html, ...Object.values(f.states ?? {})];
    for (const h of docs) {
      const seen = new Set<string>();
      for (const m of h.matchAll(/data-ds-id="([^"]+)"/g)) {
        assert.ok(m[1].startsWith('ad-') || m[1].startsWith('ad-'), `ID 前缀 ${m[1]}`);
        assert.ok(!seen.has(m[1]), `${f.id} 文档内 ID 重复 ${m[1]}`);
        seen.add(m[1]);
      }
    }
    // 设计态默认 HTML 必须是静态可读快照
    assert.doesNotMatch(f.html, /\{\{|data-ds-if|data-ds-repeat/, `${f.id} 默认 HTML 不得依赖插值/条件/循环`);
    assert.doesNotMatch(f.html, /<script|<link|https?:\/\//i);
    for (const [k, h] of Object.entries(f.states ?? {})) {
      assert.doesNotMatch(h, /\{\{|data-ds-repeat/, `${f.id}#${k} 不得使用插值或循环模板`);
      assert.ok(h.startsWith('<!doctype html>'));
    }
    // 每个页面里的组件实例标记指向已定义组件
    for (const m of f.html.matchAll(/data-ds-component="([^"]+)"/g)) {
      assert.ok(p.components.some(c => c.id === m[1]), `未知组件 ${m[1]}`);
    }
  }
  const pageIds = (frameId: string) => {
    const f = byId.get(frameId)!;
    return new Set([f.html, ...Object.values(f.states ?? {})].flatMap(h => listElements(h).map(e => e.id).filter(Boolean)));
  };
  const cache = new Map<string, Set<string>>();
  const ids = (id: string) => cache.get(id) ?? (cache.set(id, pageIds(id)), cache.get(id)!);
  let stateLinks = 0;
  let overlayLinks = 0;
  for (const l of p.links) {
    assert.ok(l.id.startsWith('ad-l-'), l.id);
    assert.ok(byId.has(l.from), `${l.id} from 不存在 ${l.from}`);
    assert.ok(l.elementId && ids(l.from).has(l.elementId), `${l.id} 触发节点不存在 ${l.from}#${l.elementId}`);
    if (l.action === 'navigate' || l.action === 'overlay') assert.ok(byId.has(l.to), `${l.id} to 不存在 ${l.to}`);
    if (l.action === 'overlay') overlayLinks++;
    if (l.action === 'state') {
      stateLinks++;
      let value = l.value || '';
      try { const o = JSON.parse(value); if (o && typeof o === 'object' && typeof o.value === 'string') value = o.value; } catch { /* raw */ }
      if (value) assert.ok(Object.hasOwn(byId.get(l.from)!.states ?? {}, value), `${l.id} 状态不存在 ${value}`);
    }
    if (l.trigger === 'key') assert.equal(l.targetElement, 'Enter');
  }
  assert.ok(stateLinks >= 8 && overlayLinks >= 4, `state=${stateLinks} overlay=${overlayLinks}`);
  // 画布状态数量：总览搜索、列表 3 个筛选页签
  assert.ok(Object.keys(byId.get('ad-f-overview')!.states ?? {}).includes('搜索'));
  for (const s of ['待审核', '待发货', '已发货']) assert.ok(Object.hasOwn(byId.get('ad-f-orders')!.states ?? {}, s));
  // 4 个页签 + 行内按钮真实可点（链接存在）
  const orderLinks = p.links.filter(l => l.from === 'ad-f-orders');
  for (const id of ['ad-tab-all', 'ad-tab-review', 'ad-tab-ship', 'ad-tab-done', 'ad-back-overview']) assert.ok(orderLinks.some(l => l.elementId === id), `订单页缺链接 ${id}`);
  for (let i = 0; i < 8; i++) assert.ok(orderLinks.some(l => l.elementId === `ad-o-${i}`), `缺少行按钮 ad-o-${i}`);
  // 流程起点
  for (const f of p.flows) {
    const d = f.description ?? '';
    assert.ok(d.length > 8 && d.length < 60, '流程说明需精炼');
    assert.doesNotMatch(d, /ad-f-|ad-start|ad-l-/, '流程说明不暴露内部 ID');
    if (f.id !== 'ad-flow-spec') assert.ok(byId.has(f.start));
  }
  // 素材：至少一项被页面实际引用的 base64 SVG，且全部通过 validImage
  const allHtml = frames.flatMap(f => [f.html, ...Object.values(f.states ?? {})]).join('\n');
  let referenced = 0;
  for (const a of p.assets) {
    assert.ok(validImage(a.data), `${a.id} 素材无效`);
    assert.ok(a.data.startsWith('data:image/svg+xml;base64,'));
    if (allHtml.includes(a.data)) referenced++;
  }
  assert.ok(referenced >= 2, `页面实际引用素材数 ${referenced}`);
  // 令牌与设计变量图一致（readSystem 应可直接读取，且每个令牌都能在变量图中找到）
  const system = readSystem(p);
  assert.equal(system.active, '冷白 · 靛蓝');
  assert.ok(system.themes[0].variables.length >= Object.keys(p.tokens).length);
  for (const [k, v] of Object.entries(p.tokens)) {
    const found = system.themes[0].variables.find(x => x.key === k);
    assert.ok(found, '变量图缺少令牌 ' + k);
    assert.ok(found.value === v || found.value.startsWith('{'), '令牌取值不一致 ' + k);
  }
});

test('DEMO-ADMIN 1440 / 1280 实测：布局位置、无横向溢出、滚动末项可达', async () => {
  const p = data();
  const exe = [chromium.executablePath(), 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x => x && existsSync(x));
  const browser = await chromium.launch({ executablePath: exe });
  const vars = Object.entries(p.tokens).map(([k, v]) => `--${k}:${v};`).join('');
  const withTokens = (html: string) => html.replace('</head>', `<style>:root{${vars}}</style></head>`);
  try {
    const shotDir = process.env.PI_SCRATCH_DIR ? join(process.env.PI_SCRATCH_DIR, 'shots') : '';
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    for (const f of framesOf(p)) {
      await page.setViewportSize({ width: f.width, height: f.height });
      await page.setContent(withTokens(f.html));
      await page.evaluate('window.__name = (f) => f');
      await page.waitForTimeout(360);
      const m = await page.evaluate(() => {
        const box = (s: string) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
        const sc = (s: string) => { const e = document.querySelector(s); return e ? [e.clientHeight, e.scrollHeight, e.clientWidth, e.scrollWidth] : null; };
        return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, side: box('.side'), top: box('.top'), main: box('.main'), spec: box('.spec'), drw: box('.drw'), mainSc: sc('.main'), specSc: sc('.spec'), drwSc: sc('.drw-b'), qlist: sc('.qlist') };
      });
      assert.ok(m.sw <= m.cw, `${f.id} 1440 横向溢出 ${m.sw}>${m.cw}`);
      if (f.id === 'ad-f-ship') {
        assert.ok(m.drw && m.drw[2] === 480 && m.drw[3] === 840, '抽屉应为 480×840');
        assert.ok(m.drwSc && m.drwSc[1] <= m.drwSc[0] + 1, '抽屉内容不应被裁切');
      } else if (f.id === 'ad-f-components') {
        assert.ok(m.spec && m.spec[1] <= m.spec[0] + 2, `规范页内容应完整可见 ${JSON.stringify(m.specSc)}`);
      } else {
        // 侧栏在左、顶栏在右上、主区在顶栏下方
        assert.ok(m.side && m.side[0] === 0 && m.side[1] === 54, `${f.id} 侧栏位置 ${JSON.stringify(m.side)}`);
        assert.ok(m.top && m.top[0] === 208 && m.top[1] === 0, `${f.id} 顶栏位置 ${JSON.stringify(m.top)}`);
        assert.ok(m.main && m.main[0] === 208 && m.main[1] === 54, `${f.id} 主区位置 ${JSON.stringify(m.main)}`);
        assert.ok(m.mainSc && m.mainSc[1] <= m.mainSc[0] + 2, `${f.id} 首帧竖向意外溢出 ${JSON.stringify(m.mainSc)}`);
      }
      if (m.qlist) {
        // 快查列表是滚动区：滚到底后末项可见
        const reach = await page.evaluate(() => {
          const q = document.querySelector('.qlist')!;
          const last = q.lastElementChild!;
          q.scrollTop = q.scrollHeight;
          const a = last.getBoundingClientRect(), b = q.getBoundingClientRect();
          return a.bottom <= b.bottom + 1 && a.top >= b.top - 1;
        });
        assert.ok(reach, `${f.id} 滚动区末项不可达`);
      }
      if (shotDir && ['ad-f-overview', 'ad-f-orders', 'ad-f-detail', 'ad-f-ship', 'ad-f-result', 'ad-f-exception', 'ad-f-components'].includes(f.id)) {
        await page.screenshot({ path: join(shotDir, `layout-${f.id}.png`) });
      }
      // 1280 宽度：不横向溢出；短视口下滚动区可到达末项
      await page.setViewportSize({ width: Math.min(f.width, 1280), height: Math.min(f.height, 700) });
      await page.setContent(withTokens(f.html));
      await page.evaluate('window.__name = (f) => f');
      await page.waitForTimeout(120);
      const narrow = await page.evaluate(() => {
        const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
        const main = document.querySelector('.main') as HTMLElement | null;
        const spec = document.querySelector('.spec') as HTMLElement | null;
        const scrollEl = main ?? spec;
        let lastReach = true;
        if (scrollEl) {
          const rows = scrollEl.querySelectorAll('.tfoot, .card:last-child');
          const last = rows[rows.length - 1] as HTMLElement | undefined;
          if (last) {
            scrollEl.scrollTop = scrollEl.scrollHeight;
            const a = last.getBoundingClientRect(), b = scrollEl.getBoundingClientRect();
            lastReach = a.bottom <= b.bottom + 4 && a.top >= b.top - 4;
          }
        }
        return { sw, cw, mainW: main?.clientWidth, mainSW: main?.scrollWidth, lastReach };
      });
      assert.ok(narrow.sw <= narrow.cw, `${f.id} 1280 横向溢出 ${narrow.sw}>${narrow.cw}`);
      if (narrow.mainW !== undefined && narrow.mainSW !== undefined) assert.ok(narrow.mainSW <= narrow.mainW + 1, `${f.id} 1280 main 横向溢出 ${narrow.mainSW}>${narrow.mainW}`);
      assert.ok(narrow.lastReach, `${f.id} 短视口滚动末项不可达`);
    }

    // 订单页短视口：滚动到底最后一行可达
    await page.setViewportSize({ width: 1280, height: 520 });
    await page.setContent(withTokens(framesOf(p).find(f => f.id === 'ad-f-orders')!.html));
    await page.evaluate('window.__name = (f) => f');
    await page.waitForTimeout(120);
    const lastRow = await page.evaluate(() => {
      const m = document.querySelector('.main') as HTMLElement;
      m.scrollTop = m.scrollHeight;
      const rows = document.querySelectorAll('tbody tr');
      const a = rows[rows.length - 1].getBoundingClientRect(), b = m.getBoundingClientRect();
      return { ok: a.bottom <= b.bottom + 1 && a.top >= b.top - 1, scrollable: m.scrollHeight > m.clientHeight };
    });
    assert.ok(lastRow.scrollable && lastRow.ok, '订单表末行无法通过滚动到达');

    // reduced-motion：关闭动画与过渡
    const calm = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await calm.setContent(withTokens(framesOf(p).find(f => f.id === 'ad-f-overview')!.html));
    await calm.evaluate('window.__name = (f) => f');
    const anim = await calm.evaluate(() => {
      const e = document.querySelector('.kpi')!;
      const s = getComputedStyle(e);
      return { name: s.animationName, dur: s.animationDuration };
    });
    assert.ok(anim.name === 'none' || anim.dur === '0s', `reduced-motion 未关闭动画 ${JSON.stringify(anim)}`);
    await calm.close();
  } finally {
    await browser.close();
  }
});

test('DEMO-ADMIN 播放器端到端：主流程、页签、抽屉校验与重置、异常流、搜索与流程切换', async () => {
  const p = data();
  const exe = [chromium.executablePath(), 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x => x && existsSync(x));
  const browser = await chromium.launch({ executablePath: exe });
  const dir = mkdtempSync(join(tmpdir(), 'demo-admin-'));
  const file = join(dir, 'prototype.html');
  writeFileSync(file, standalonePrototype(p));
  const shotDir = process.env.PI_SCRATCH_DIR ? join(process.env.PI_SCRATCH_DIR, 'shots') : '';
  const shot = async (page: { screenshot: (o: { path: string }) => Promise<unknown> }, name: string) => { if (shotDir) await page.screenshot({ path: join(shotDir, `flow-${name}.png`) }); };
  try {
    const page = await browser.newPage({ viewport: { width: 1640, height: 1120 } });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('file:///' + file.split('\\').join('/'));
    const F = (id: string) => page.frameLocator(`[data-testid="prototype-frame-${id}"]`);
    const wait = (ms: number) => page.waitForTimeout(ms);
    const ready = async (id: string) => {
      await page.locator(`iframe[data-testid="prototype-frame-${id}"]`).waitFor({ state: 'visible', timeout: 8000 });
      await F(id).locator('[data-ds-id]').first().waitFor({ timeout: 8000 });
      await wait(180);
    };
    const status = async () => (await page.locator('[data-testid="prototype-status"]').textContent()) || '';

    await ready('ad-f-overview');
    const geo = await F('ad-f-overview').locator('.side').evaluate(() => {
      const side = document.querySelector('.side')!.getBoundingClientRect();
      const top = document.querySelector('.top')!.getBoundingClientRect();
      const main = document.querySelector('.main')!.getBoundingClientRect();
      return {
        side: [Math.round(side.x), Math.round(side.y), Math.round(side.width), Math.round(side.height)],
        top: [Math.round(top.x), Math.round(top.y), Math.round(top.width), Math.round(top.height)],
        main: [Math.round(main.x), Math.round(main.y), Math.round(main.width), Math.round(main.height)],
      };
    });
    assert.deepEqual(geo.side.slice(0, 2), [0, 54], '侧栏应在左侧');
    assert.deepEqual(geo.top.slice(0, 2), [208, 0], '顶栏应在右上');
    assert.deepEqual(geo.main.slice(0, 2), [208, 54], '主区应在顶栏下方、侧栏右侧');
    await shot(page, '01-start');

    // 总览 → 订单列表
    await F('ad-f-overview').locator('[data-ds-id="ad-start"]').click();
    await ready('ad-f-orders');
    assert.ok((await status()).includes('订单列表'));
    assert.equal(await F('ad-f-orders').locator('tbody tr').count(), 8);
    await shot(page, '02-orders');

    // 页签筛选（全部 / 待审核 / 待发货 / 已发货）
    for (const [id, rows] of [['ad-tab-review', 3], ['ad-tab-ship', 2], ['ad-tab-done', 2], ['ad-tab-all', 8]] as const) {
      await F('ad-f-orders').locator(`[data-ds-id="${id}"]`).click();
      await wait(520);
      await ready('ad-f-orders');
      assert.equal(await F('ad-f-orders').locator('tbody tr').count(), rows, `页签 ${id}`);
    }

    // 行内「审核」→ 详情（绑定当前订单）→ 审核通过并发货 → 抽屉
    await F('ad-f-orders').locator('[data-ds-id="ad-o-0"]').click();
    await ready('ad-f-detail');
    assert.ok(((await F('ad-f-detail').locator('h1').textContent()) || '').includes('SO-24817'));
    assert.ok(((await F('ad-f-detail').locator('.info').textContent()) || '').includes('杭州青禾连锁'));
    await shot(page, '03-detail');
    await F('ad-f-detail').locator('[data-ds-id="ad-approve"]').click();
    await ready('ad-f-ship');
    await wait(320);
    assert.ok(await page.locator('iframe[data-testid="prototype-frame-ad-f-ship"]').isVisible(), '发货抽屉应作为浮层打开');
    const drwBox = await F('ad-f-ship').locator('.drw').boundingBox();
    assert.equal(Math.round(drwBox!.width), 480);
    await shot(page, '04-ship');

    // 空运单号：内联提示且不跳转
    await F('ad-f-ship').locator('[data-ds-id="ad-ship-submit"]').click();
    await wait(520);
    assert.ok(((await F('ad-f-ship').locator('.fld-msg').textContent()) || '').includes('请填写运单号'));
    assert.equal(await page.locator('iframe[data-testid="prototype-frame-ad-f-ship"]').count(), 1);

    // 填写运单号 → 确认发货 → 回写结果页
    await F('ad-f-ship').locator('input[data-ds-bind="page.form.tracking"]').fill('SF9000112233');
    await wait(220);
    await F('ad-f-ship').locator('[data-ds-id="ad-ship-submit"]').click();
    await ready('ad-f-result');
    await wait(420);
    const r1 = (await F('ad-f-result').locator('.rmain').textContent()) || '';
    assert.ok(r1.includes('SO-24817') && r1.includes('顺丰速运') && r1.includes('SF9000112233'), '结果页回写所选订单 / 承运商 / 运单号');
    await shot(page, '05-result');

    // 返回订单列表；打开下一笔待发货订单的抽屉，表单与提示不得残留
    await F('ad-f-result').locator('[data-ds-id="ad-result-orders"]').click();
    await wait(520);
    await ready('ad-f-orders');
    await F('ad-f-orders').locator('[data-ds-id="ad-o-1"]').click();
    await ready('ad-f-ship');
    await wait(320);
    assert.ok(((await F('ad-f-ship').locator('.drw-h p').textContent()) || '').includes('SO-24816'));
    assert.equal(await F('ad-f-ship').locator('input[data-ds-bind="page.form.tracking"]').inputValue(), '');
    assert.ok(((await F('ad-f-ship').locator('.fld-msg').textContent()) || '').startsWith('填写承运商'));
    await F('ad-f-ship').locator('[data-ds-id="ad-ship-cancel"]').click();
    await wait(460);
    assert.equal(await page.locator('iframe[data-testid="prototype-frame-ad-f-ship"]').count(), 0, '取消应关闭浮层');
    await ready('ad-f-orders');

    // 异常流程：异常台 → 异常详情（绑定所选异常单）→ 解除异常并发货 → 结果
    await F('ad-f-orders').locator('[data-ds-id="ad-nav-exception"]').click();
    await ready('ad-f-exception');
    assert.equal(await F('ad-f-exception').locator('tbody tr').count(), 4);
    await shot(page, '06-exception');
    await F('ad-f-exception').locator('[data-ds-id="ad-ex-o-1"]').click();
    await ready('ad-f-detail-ex');
    await wait(320);
    assert.ok(((await F('ad-f-detail-ex').locator('h1').textContent()) || '').includes('SO-24809'));
    assert.ok(((await F('ad-f-detail-ex').locator('.alert b').textContent()) || '').includes('地址异常'));
    await F('ad-f-detail-ex').locator('[data-ds-id="ad-resolve"]').click();
    await ready('ad-f-ship');
    await wait(320);
    assert.ok(((await F('ad-f-ship').locator('.drw-h p').textContent()) || '').includes('SO-24809'));
    await F('ad-f-ship').locator('input[data-ds-bind="page.form.tracking"]').fill('JD777000111');
    await F('ad-f-ship').locator('select[data-ds-bind="page.form.carrier"]').focus();
    await page.keyboard.press('ArrowDown'); // 用可信键盘事件切换承运商（Playwright selectOption 事件 isTrusted=false，bridge 会忽略）
    await F('ad-f-ship').locator('input[data-ds-id="ad-express"]').click();
    await wait(300);
    assert.equal(await F('ad-f-ship').locator('select[data-ds-bind="page.form.carrier"]').inputValue(), '京东物流');
    assert.equal(await F('ad-f-ship').locator('input[data-ds-id="ad-express"]').isChecked(), true);
    await F('ad-f-ship').locator('[data-ds-id="ad-ship-submit"]').click();
    await ready('ad-f-result');
    await wait(420);
    const r2 = (await F('ad-f-result').locator('.rmain').textContent()) || '';
    assert.ok(r2.includes('SO-24809') && r2.includes('京东物流') && r2.includes('JD777000111') && r2.includes('温州瓯江商贸'));
    await F('ad-f-result').locator('[data-ds-id="ad-result-ex"]').click();
    await ready('ad-f-exception');

    // 搜索：Enter 触达搜索状态页，输入实时筛选，仅命中 1 单并可进入详情
    await F('ad-f-exception').locator('[data-ds-id="ad-nav-overview"]').click();
    await ready('ad-f-overview');
    await F('ad-f-overview').locator('input[data-ds-id="ad-q"]').fill('SO-24814');
    await F('ad-f-overview').locator('input[data-ds-id="ad-q"]').press('Enter');
    await wait(680);
    const hits = F('ad-f-overview').locator('.qrow:visible');
    assert.equal(await hits.count(), 1, '精确搜索应只命中 SO-24814');
    assert.ok(((await hits.first().textContent()) || '').includes('南京栖霞食品'));
    await shot(page, '07-search');
    await hits.first().click();
    await ready('ad-f-detail');
    await wait(360);
    assert.ok(((await F('ad-f-detail').locator('h1').textContent()) || '').includes('SO-24814'));
    assert.ok(((await F('ad-f-detail').locator('.info').textContent()) || '').includes('南京栖霞食品'));
    await F('ad-f-detail').locator('[data-ds-id="ad-detail-back"]').click();
    await wait(520);
    await ready('ad-f-orders');

    // 规范 / 组件画布
    await F('ad-f-orders').locator('[data-ds-id="ad-nav-system"]').click();
    await ready('ad-f-components');
    const spec = await F('ad-f-components').locator('.spec').evaluate(e => [e.clientHeight, e.scrollHeight]);
    assert.ok(spec[1] <= spec[0] + 2, `规范页内容应完整可见 ${spec}`);
    assert.ok(((await F('ad-f-components').locator('.shead b').textContent()) || '').includes('设计规范'));
    await shot(page, '08-components');

    // 命名流程切换：异常订单处理
    await page.locator('header select').first().selectOption({ label: '异常订单处理' });
    await wait(600);
    await ready('ad-f-exception');
    assert.ok((await status()).includes('异常件工作台'));
    assert.deepEqual(errors, [], '控制台不应有错误');
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
