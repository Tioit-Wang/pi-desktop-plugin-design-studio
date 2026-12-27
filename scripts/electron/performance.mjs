// node --import tsx scripts/electron/performance.mjs [10 50 100 300]
// Run serially on an idle desktop. Each size gets a new host, profile and Electron process.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { benchmarkProject, benchmarkSizes } from '../bench/fixtures.ts';
import { compareTargets, frameStats, invalidations, latency } from '../bench/stats.ts';
import { bootStudio } from './boot.mjs';

const stage = page => page.getByTestId('board-stage');
const heading = (page, i = 0) => page.getByTestId(`frame-bench-${i}`).frameLocator('iframe').locator('h1');
const field = page => page.getByTestId('editor-inspector').getByLabel('文本内容', { exact: true });
const nextPaint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now()))));
const timeout = 45_000;

async function prepareWindow({ app, page, studio }) {
  const win = await app.browserWindow(page);
  try {
    await win.evaluate(w => { if (w.isMaximized()) w.unmaximize(); });
    await expect.poll(() => win.evaluate(w => w.isMaximized())).toBe(false);
    await win.evaluate(w => { w.setContentSize(1660, 980); w.focus(); });
    const maximize = page.locator('.work-panel-maximize');
    if (await maximize.getAttribute('aria-pressed') !== 'true') await maximize.click();
    await expect(maximize).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => studio.evaluate(() => innerWidth)).toBeGreaterThanOrEqual(1000);
  } finally {
    await win.dispose();
  }
}

async function open(page, trigger, count) {
  // Exclude waiting for the launcher/card animation and Playwright actionability.
  const probe = await trigger.evaluateHandle(el => {
    const clock = {};
    el.addEventListener('pointerdown', e => { clock.start = e.timeStamp; }, { capture: true, once: true });
    return clock;
  });
  try {
    await trigger.click();
    await Promise.all([heading(page).waitFor({ timeout }), page.getByTestId('layer-bench-title').waitFor({ timeout })]);
    const end = await nextPaint(page);
    const ms = end - await probe.evaluate(clock => clock.start);
    expect(ms).toBeGreaterThan(0);
    await expect(heading(page)).toHaveText('旅行指南 1');
    await expect(page.locator('.de-frame .de-name')).toHaveCount(count);
    return ms;
  } finally {
    await probe.dispose();
  }
}

async function locate(page, i) {
  await page.getByTestId(`layer-frame-bench-${i}`).click();
  await page.getByTestId('board-zoom').click();
  await page.locator('.dsb-menu').getByText('定位选区', { exact: true }).click();
  await expect(heading(page, i)).toBeInViewport();
  await nextPaint(page);
}

async function motion(page, cdp, zoom) {
  const box = await stage(page).boundingBox();
  const probe = await stage(page).evaluateHandle(root => {
    const world = root.querySelector('.dsb-world');
    const initialZoom = root.dataset.zoom, frames = [], changes = [];
    let last = world.style.transform, zoomChanged = false, raf;
    function sample(t) {
      frames.push(t);
      if (root.dataset.zoom !== initialZoom) zoomChanged = true;
      if (world.style.transform !== last) { changes.push(t); last = world.style.transform; }
      raf = requestAnimationFrame(sample);
    }
    raf = requestAnimationFrame(sample);
    return () => { cancelAnimationFrame(raf); return { frames, changes, zoomChanged, initialZoom, endZoom: root.dataset.zoom }; };
  });
  let raw;
  try {
    for (let i = 0; i < 90; i++) {
      const sign = i < 45 ? 1 : -1;
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + 65, y: box.y + 140,
        modifiers: zoom ? 2 : 0, deltaX: zoom ? 0 : sign * 18, deltaY: zoom ? sign * 4 : 0 });
    }
    await nextPaint(page);
    await nextPaint(page);
  } finally {
    raw = await probe.evaluate(stop => stop());
    await probe.dispose();
  }
  expect(raw.zoomChanged).toBe(zoom);
  expect(raw.changes.length).toBeGreaterThan(2);
  const active = raw.frames.filter(t => t >= raw.changes[0] && t <= raw.changes.at(-1));
  return { raw, raf: frameStats(active), rendered: frameStats(raw.changes) };
}

async function edits(page) {
  // Capture the native event timestamp before React handles the interaction. The
  // iframe is opaque to the app; verify every new value from Playwright separately.
  const probe = await page.evaluateHandle(() => {
    const selection = [], property = [], loads = [];
    let start, collecting = false;
    function select(e) {
      if (!e.target.closest('[data-testid="layer-bench-title"]')) return;
      const down = e.timeStamp;
      function check() {
        const text = document.querySelector('[data-testid="editor-inspector"] textarea[aria-label="文本内容"]');
        if (text?.value.startsWith('旅行指南')) selection.push(performance.now() - down);
        else if (performance.now() - down < 8000) requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    }
    function key(e) {
      if (e.ctrlKey && e.key === 'Enter' && e.target.matches('textarea[aria-label="文本内容"]')) {
        start = e.timeStamp;
        collecting = true;
      }
    }
    function loaded(e) {
      if (!collecting || !(e.target instanceof HTMLIFrameElement)) return;
      const id = e.target.closest('[data-frame-id]')?.dataset.frameId;
      if (!id) return;
      loads.push(id);
      if (id === 'bench-0' && start !== undefined) {
        const commit = start;
        start = undefined;
        requestAnimationFrame(() => property.push(performance.now() - commit));
      }
    }
    document.addEventListener('pointerdown', select, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('load', loaded, true);
    return () => {
      document.removeEventListener('pointerdown', select, true);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('load', loaded, true);
      return { selection, property, loads };
    };
  });
  let raw, title = '旅行指南 1';
  try {
    for (let i = 1; i <= 20; i++) {
      await page.getByTestId('layer-bench-0-intro').click();
      await expect(field(page)).toHaveValue('本周精选');
      await page.getByTestId('layer-bench-title').click();
      await expect(field(page)).toHaveValue(title);
      await nextPaint(page);
      title = `旅行指南 · ${i}`;
      await field(page).fill(title);
      await field(page).press('Control+Enter');
      await expect(heading(page)).toHaveText(title, { timeout });
      await nextPaint(page);
    }
  } finally {
    raw = await probe.evaluate(stop => stop());
    await probe.dispose();
  }
  expect(raw.selection).toHaveLength(20);
  expect(raw.property).toHaveLength(20);
  return { raw, selectionMs: latency(raw.selection), propertyMs: latency(raw.property), iframeLoads: invalidations(raw.loads, 'bench-0') };
}

async function memory({ app, studio }, cdp, phase) {
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const dom = await cdp.send('Memory.getDOMCounters');
  const processMemory = await app.evaluate(({ app, BrowserWindow }, url) => {
    const view = BrowserWindow.getAllWindows().flatMap(w => w.contentView.children).find(v => v.webContents?.getURL() === url);
    const pid = view.webContents.getOSProcessId();
    const metrics = app.getAppMetrics().find(m => m.pid === pid);
    return { pid, workingSetBytes: metrics.memory.workingSetSize * 1024, peakWorkingSetBytes: metrics.memory.peakWorkingSetSize * 1024 };
  }, studio.url());
  return { phase, heapBytes: usedSize, ...processMemory, ...dom, boardIframes: await stage(studio).locator('iframe').count() };
}

async function benchmark(count, dir) {
  const fixture = benchmarkProject(count);
  const data = Buffer.from(JSON.stringify(fixture));
  const samples = [];
  const report = { count, timestamp: new Date().toISOString(), command: `node --import tsx scripts/electron/performance.mjs ${count}`,
    fixture: { name: fixture.name, bytes: data.length }, complete: false, samples,
    method: 'Fresh isolated process per size. processToStudioMs: Electron process creation to bundled Studio home (includes shell/session navigation). coldMs: confirmed first import to first heading + layer + RAF; file parsing reported separately. warmMs: project card pointerdown to the same UI after closing the tab. Selection: layer pointerdown to inspector RAF. Property: Ctrl+Enter to targeted iframe load + RAF; text verified. FPS: distinct transforms during active wheel interval; RAF also reported. Memory: Studio renderer only; home after closing the tab + forced GC retains project cache; reload also discards the controller. No host process totals. 10/50 ordinary, 100/300 complex.',
    environment: { os: `${platform()} ${release()} ${arch()}`, cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramBytes: totalmem(),
      node: process.version, build: 'bundled PI-Desktop work panel', workers: 1 } };
  let run;
  try {
    run = await bootStudio();
    const { studio: page, app } = run;
    const ready = await page.evaluate(() => performance.timeOrigin + performance.now());
    const host = await app.evaluate(({ app }) => ({ desktop: app.getVersion(), electron: process.versions.electron,
      chromium: process.versions.chrome, started: app.getAppMetrics().find(m => m.pid === process.pid).creationTime }));
    report.processToStudioMs = ready - host.started;
    expect(report.processToStudioMs).toBeGreaterThan(0);
    const manifest = JSON.parse(await readFile(join(dirname(fileURLToPath(page.url())), '..', 'manifest.json'), 'utf8'));
    report.environment.plugin = { id: manifest.id, version: manifest.version };
    await prepareWindow(run);
    Object.assign(report.environment, host, await page.evaluate(() => ({ width: innerWidth, height: innerHeight,
      dpr: devicePixelRatio, cssDpi: 96 * devicePixelRatio, userAgent: navigator.userAgent,
      scripts: Array.from(document.scripts, s => s.src.split('/').at(-1)).filter(Boolean) })));
    const cdp = await page.context().newCDPSession(page);
    const sample = async phase => samples.push(await memory(run, cdp, phase));
    const ui = id => page.getByTestId(id);
    const card = page.getByRole('button', { name: `打开 ${fixture.name}`, exact: true });
    const close = async () => {
      await page.getByRole('button', { name: `关闭 ${fixture.name}`, exact: true }).click();
      await expect(stage(page)).toHaveCount(0);
      await expect(card).toBeVisible();
    };
    await sample('empty');
    await ui('import').click();
    const start = await page.evaluate(() => performance.now());
    await ui('exchange-files').setInputFiles({ name: 'project.json', mimeType: 'application/json', buffer: data });
    await expect(ui('exchange-summary')).toContainText(`${count} 张画布`, { timeout });
    report.fileToSummaryMs = await nextPaint(page) - start;
    report.coldMs = await open(page, ui('exchange-open'), count);
    await sample('cold');
    await close();
    report.warmMs = await open(page, card, count);
    await sample('warm');
    await locate(page, 0);
    report.stage = await stage(page).boundingBox();
    report.pan = await motion(page, cdp, false);
    report.zoom = await motion(page, cdp, true);
    await sample('motion');
    report.edits = await edits(page);
    await sample('edited');
    report.comparison = compareTargets(count, { coldMs: report.coldMs, warmMs: report.warmMs,
      selectionP95Ms: report.edits.selectionMs.p95, propertyP95Ms: report.edits.propertyMs.p95,
      panFps: report.pan.rendered.fps, zoomFps: report.zoom.rendered.fps });
    report.processStartupMiss = report.processToStudioMs > report.comparison.targets.coldMs;
    const last = count - 1;
    await locate(page, last);
    await ui(`layer-bench-${last}-title`).click();
    await expect(field(page)).toHaveValue(`旅行指南 ${count}`);
    await field(page).fill('终点已编辑');
    await field(page).press('Control+Enter');
    await expect(heading(page, last)).toHaveText('终点已编辑', { timeout });
    await ui('save').click();
    await expect(page.locator('.ws-toast')).toHaveText('工程已保存', { timeout });
    await expect(page.locator('.ws-save')).toHaveText('已保存', { timeout });
    report.lastFrameEdited = last;
    if (count === 300) expect(await stage(page).locator('iframe').count()).toBeLessThan(count);
    for (let cycle = 1; cycle <= 3; cycle++) {
      await sample(`open-${cycle}`);
      await close();
      await nextPaint(page);
      await cdp.send('HeapProfiler.collectGarbage');
      await sample(`home-${cycle}`);
      if (cycle === 3) {
        await page.reload({ waitUntil: 'domcontentloaded', timeout });
        await card.waitFor({ timeout });
        await cdp.send('HeapProfiler.collectGarbage');
        await sample('home-reload');
      }
      await card.click();
      await expect(heading(page, last)).toHaveText('终点已编辑', { timeout });
    }
    await locate(page, 0);
    await expect(heading(page)).toHaveText('旅行指南 · 20');
    report.sampledPeakHeapBytes = Math.max(...samples.map(s => s.heapBytes));
    report.peakWorkingSetBytes = Math.max(...samples.map(s => s.peakWorkingSetBytes));
    report.released = samples.at(-1);
    report.complete = true;
    console.log(`DS-49 Electron ${count}`, JSON.stringify({ processToStudioMs: report.processToStudioMs,
      processStartupMiss: report.processStartupMiss, ...report.comparison, iframeLoads: report.edits.iframeLoads,
      sampledPeakHeapBytes: report.sampledPeakHeapBytes, peakWorkingSetBytes: report.peakWorkingSetBytes, released: report.released }));
  } catch (error) {
    report.error = String(error);
    if (run?.logs()) console.error(run.logs());
    throw error;
  } finally {
    const path = join(dir, `ds49-electron-${count}.json`);
    try {
      await writeFile(path, JSON.stringify(report, null, 2));
      console.log('DS-49 report:', path);
    } finally {
      await run?.close();
    }
  }
}

const sizes = process.argv.length > 2 ? process.argv.slice(2).map(Number) : benchmarkSizes;
if (sizes.some(n => !benchmarkSizes.includes(n))) throw Error('Expected 10, 50, 100 or 300 frames');
const dir = join(process.env.PI_SCRATCH_DIR || 'test-results', 'studio-bench');
await mkdir(dir, { recursive: true });
for (const count of sizes) {
  try { await benchmark(count, dir); }
  catch (error) { console.error(`FAIL DS-49 Electron ${count}`, error); process.exitCode = 1; }
}
