import { expect, type Page, type CDPSession } from '@playwright/test';
import { motionStats, motionTarget } from './stats.ts';

// Preserve the original excursion (810 CSS px or 180 Ctrl-wheel units each way).
const perDirection = 90, maxPending = 12, periodMs = 10;

export async function motion(page: Page, cdp: CDPSession, zoom: boolean, count: number) {
  const stage = page.getByTestId('board-stage');
  const box = (await stage.boundingBox())!;
  const probe = await stage.evaluateHandle(async (root, zoom) => {
    const world = root.querySelector<HTMLElement>('.dsb-world')!;
    const idle: number[] = [], frames: number[] = [], changes: number[] = [];
    const deliveries: number[] = [], deltas: number[] = [];
    // Object methods keep this closure serializable under both tsx and Playwright.
    const { tick, position, wheel, sample } = {
      tick() { return new Promise<void>(resolve => requestAnimationFrame(() => resolve())); },
      position() { return zoom ? Number(root.getAttribute('data-zoom')) : new DOMMatrix(world.style.transform).m41; },
      wheel(event: Event) {
        if (!(event instanceof WheelEvent) || !event.isTrusted || event.ctrlKey !== zoom) return;
        deliveries.push(performance.now());
        deltas.push(zoom ? event.deltaY : event.deltaX);
      },
      sample() {
        const now = performance.now();
        frames.push(now);
        if (root.getAttribute('data-zoom') !== initialZoom) zoomChanged = true;
        if (world.style.transform !== previous) {
          changes.push(now);
          positions.push(position());
          previous = world.style.transform;
        }
        raf = requestAnimationFrame(sample);
      },
    };
    await tick();
    for (let i = 0; i <= 30; i++) { await tick(); idle.push(performance.now()); }
    const initialZoom = root.getAttribute('data-zoom');
    const positions = [position()];
    let previous = world.style.transform, zoomChanged = false, raf = 0;
    root.addEventListener('wheel', wheel, { capture: true, passive: true });
    sample();
    return async () => {
      await tick();
      await tick();
      cancelAnimationFrame(raf);
      root.removeEventListener('wheel', wheel, true);
      return { idle, frames, deliveries, deltas, changes, positions, initialZoom, zoomChanged, endZoom: root.getAttribute('data-zoom') };
    };
  }, zoom);
  const pending = new Set<Promise<void>>();
  const sentMs: number[] = [];
  const start = performance.now();
  let failure: unknown, raw;
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Error(`Wheel dispatch timed out: ${sentMs.length} sent, ${pending.size} pending`)), 20_000);
  });
  try {
    // Keep CDP acknowledgements off the pacing path unless the queue fills.
    for (let i = 0; i < perDirection * 2; i++) {
      if (pending.size >= maxPending) await Promise.race([...pending, deadline]);
      if (failure) break;
      const direction = i < perDirection ? 1 : -1;
      sentMs.push(performance.now() - start);
      const request = cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + 65, y: box.y + 140,
        modifiers: zoom ? 2 : 0, deltaX: zoom ? 0 : direction * 9, deltaY: zoom ? direction * 2 : 0 })
        .then(() => {}, error => { failure = error; }).finally(() => pending.delete(request));
      pending.add(request);
      await new Promise(resolve => setTimeout(resolve, periodMs));
    }
    await Promise.race([Promise.all(pending), deadline]);
    if (failure) throw failure;
  } finally {
    clearTimeout(timer!);
    try { raw = await probe.evaluate(stop => stop()); }
    finally { await probe.dispose(); }
  }
  expect(raw.deltas[0]).toBeGreaterThan(0);
  expect(raw.deltas.at(-1)).toBeLessThan(0);
  expect(raw.zoomChanged).toBe(zoom);
  expect(raw.changes.length).toBeGreaterThan(2);
  const minimum = Math.min(...raw.positions);
  expect(minimum).toBeLessThan(raw.positions[0]);
  expect(raw.positions.at(-1)).toBeGreaterThan(minimum);
  return { raw, dispatch: { sentMs, maxPending, periodMs }, ...motionStats(raw, motionTarget(count)) };
}
