import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { benchmarkSizes } from '../../scripts/bench/fixtures';
import { compareTargets, frameStats, invalidations, latency } from '../../scripts/bench/stats';

// npm run e2e -- e2e/system/performance.spec.ts --workers=1 --trace=off
// Chrome/Vite development run. No app globals, storage overrides or synthetic DOM events.
const stage = (page: Page) => page.getByTestId('board-stage');
const heading = (page: Page, i = 0) => page.getByTestId(`frame-bench-${i}`).frameLocator('iframe').locator('h1');
const field = (page: Page) => page.getByTestId('editor-inspector').getByLabel('文本内容', { exact: true });

async function open(page: Page, count: number) {
  await page.goto(`/?benchmark=${count}`, { waitUntil: 'commit' });
  await heading(page).waitFor({ state: 'visible' });
  await page.getByTestId('layer-bench-title').waitFor({ state: 'visible' });
  const ms = await page.evaluate(() => new Promise<number>(resolve => requestAnimationFrame(() => resolve(performance.now()))));
  await expect(page.getByTestId(`layer-frame-bench-${count - 1}`)).toHaveCount(1);
  return ms;
}

// Start in the capture phase, after Playwright's actionability checks. The sandboxed
// frame cannot be read by its parent; verify its actual text separately after load.
async function editSamples(page: Page) {
  const probe = await page.evaluateHandle(() => {
    const selection: number[] = [], property: number[] = [], loads: string[] = [];
    let commit: number | undefined, collecting = false;
    function select(event: PointerEvent) {
      if (!(event.target as Element).closest('[data-testid="layer-bench-title"]')) return;
      const start = event.timeStamp;
      function check() {
        const text = document.querySelector<HTMLTextAreaElement>('[data-testid="editor-inspector"] textarea[aria-label="文本内容"]');
        if (text?.value.startsWith('旅行指南')) selection.push(performance.now() - start);
        else if (performance.now() - start < 8000) requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    }
    function key(event: KeyboardEvent) {
      if (event.ctrlKey && event.key === 'Enter') { commit = event.timeStamp; collecting = true; }
    }
    function loaded(event: Event) {
      if (!collecting || !(event.target instanceof HTMLIFrameElement)) return;
      const id = event.target.closest<HTMLElement>('[data-frame-id]')?.dataset.frameId;
      if (id) loads.push(id);
      if (id === 'bench-0' && commit !== undefined) {
        const start = commit;
        commit = undefined;
        requestAnimationFrame(() => property.push(performance.now() - start));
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
  let title = '旅行指南 1';
  for (let i = 0; i < 20; i++) {
    await page.getByTestId('layer-bench-0-intro').click();
    await expect(field(page)).toHaveValue('本周精选');
    await page.getByTestId('layer-bench-title').click();
    await expect(field(page)).toHaveValue(title);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    title = `旅行指南 · ${i + 1}`;
    await field(page).fill(title);
    await field(page).press('Control+Enter');
    await expect(heading(page)).toHaveText(title);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  }
  const raw = await probe.evaluate(stop => stop());
  await probe.dispose();
  expect(raw.selection).toHaveLength(20);
  expect(raw.property).toHaveLength(20);
  return { raw, selectionMs: latency(raw.selection), propertyMs: latency(raw.property), iframeLoads: invalidations(raw.loads, 'bench-0') };
}

async function motion(page: Page, cdp: CDPSession, zoom: boolean) {
  const box = (await stage(page).boundingBox())!;
  const probe = await stage(page).evaluateHandle(root => {
    const world = root.querySelector<HTMLElement>('.dsb-world')!;
    const frames: number[] = [], changes: number[] = [];
    const initialZoom = root.getAttribute('data-zoom');
    let previous = world.style.transform, zoomChanged = false, raf = 0;
    function sample(t: number) {
      frames.push(t);
      if (root.getAttribute('data-zoom') !== initialZoom) zoomChanged = true;
      if (world.style.transform !== previous) { changes.push(t); previous = world.style.transform; }
      raf = requestAnimationFrame(sample);
    }
    raf = requestAnimationFrame(sample);
    return () => { cancelAnimationFrame(raf); return { frames, changes, initialZoom, zoomChanged, endZoom: root.getAttribute('data-zoom') }; };
  });
  // Real Chromium wheel input with a fixed path. CDP carries Ctrl explicitly for zoom.
  for (let i = 0; i < 90; i++) {
    const direction = i < 45 ? 1 : -1;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + 65, y: box.y + 140,
      modifiers: zoom ? 2 : 0, deltaX: zoom ? 0 : direction * 18, deltaY: zoom ? direction * 4 : 0 });
  }
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const raw = await probe.evaluate(stop => stop());
  await probe.dispose();
  expect(raw.changes.length).toBeGreaterThan(2);
  expect(raw.zoomChanged).toBe(zoom);
  const active = raw.frames.filter(t => t >= raw.changes[0] && t <= raw.changes.at(-1)!);
  return { raw, raf: frameStats(active), rendered: frameStats(raw.changes) };
}

async function memory(page: Page, cdp: CDPSession, phase: string) {
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const dom = await cdp.send('Memory.getDOMCounters');
  return { phase, heapBytes: usedSize, ...dom, boardIframes: await stage(page).locator('iframe').count() };
}

for (const count of benchmarkSizes) test(`DS-49 真实画板性能 ${count} 画布`, async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);
  const samples: Awaited<ReturnType<typeof memory>>[] = [];
  const report: Record<string, unknown> = { count, timestamp: new Date().toISOString(), samples,
    environment: { os: `${platform()} ${release()} ${arch()}`, cpu: cpus()[0]?.model, logicalCpus: cpus().length,
      ramBytes: totalmem(), browser: browser.version(), node: process.version, build: 'Vite dev', workers: info.config.workers,
      viewport: page.viewportSize(), trace: info.project.use.trace, repeat: info.repeatEachIndex },
    method: 'Fresh context navigation then same-context reopen to first iframe heading + layer + RAF; not process startup. Selection: pointerdown to inspector RAF. Property: Ctrl+Enter to iframe load + RAF, text verified. FPS: distinct board transforms between first/last changes (RAF also reported). Memory: sampled main renderer JS heap, GC after Home; not RSS. 10/50 ordinary, 100/300 complex.' };
  try {
    const coldMs = await open(page, count);
    report.coldMs = coldMs;
    report.display = await page.evaluate(() => ({ dpr: devicePixelRatio, cssDpi: 96 * devicePixelRatio, userAgent: navigator.userAgent, url: location.href }));
    samples.push(await memory(page, cdp, 'cold'));
    const warmMs = await open(page, count);
    report.warmMs = warmMs;
    samples.push(await memory(page, cdp, 'warm'));
    const locate = stage(page).getByTitle('定位选区', { exact: true });
    await locate.click();
    await expect(heading(page)).toBeInViewport();
    const pan = await motion(page, cdp, false);
    report.pan = pan;
    const zoom = await motion(page, cdp, true);
    report.zoom = zoom;
    samples.push(await memory(page, cdp, 'motion'));
    const edits = await editSamples(page);
    report.edits = edits;
    samples.push(await memory(page, cdp, 'edited'));
    const comparison = compareTargets(count, { coldMs, warmMs, selectionP95Ms: edits.selectionMs.p95,
      propertyP95Ms: edits.propertyMs.p95, panFps: pan.rendered.fps, zoomFps: zoom.rendered.fps });
    report.comparison = comparison;
    console.log(`DS-49 ${count}`, JSON.stringify(comparison));
    if (comparison.misses.length) info.annotations.push({ type: 'performance-miss', description: comparison.misses.join(', ') });
    const last = count - 1;
    await page.getByTestId(`layer-frame-bench-${last}`).click();
    await locate.click();
    await expect(heading(page, last)).toBeInViewport();
    await page.getByTestId(`layer-bench-${last}-title`).click();
    await field(page).fill('终点已编辑');
    await field(page).press('Control+Enter');
    await expect(heading(page, last)).toHaveText('终点已编辑');
    report.lastFrameEdited = last;
    if (count === 300) expect(await stage(page).locator('iframe').count()).toBeLessThan(count);
    for (let cycle = 0; cycle < 3; cycle++) {
      if (cycle) await open(page, count);
      samples.push(await memory(page, cdp, `open-${cycle}`));
      await page.getByTestId('home').click();
      await expect(stage(page)).toHaveCount(0);
      await cdp.send('HeapProfiler.collectGarbage');
      samples.push(await memory(page, cdp, `home-${cycle}`));
    }
    report.sampledPeakHeapBytes = Math.max(...samples.map(s => s.heapBytes));
    report.complete = true;
  } finally {
    const dir = join(process.env.PI_SCRATCH_DIR || 'test-results', 'studio-bench');
    await mkdir(dir, { recursive: true });
    const path = join(dir, `ds49-${count}-${info.repeatEachIndex}.json`);
    await writeFile(path, JSON.stringify(report, null, 2));
    await info.attach('DS-49', { path, contentType: 'application/json' });
  }
});
