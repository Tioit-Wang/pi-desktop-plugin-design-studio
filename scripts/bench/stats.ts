export function latency(samples: readonly number[]) {
  if (!samples.length || samples.some(v => !Number.isFinite(v) || v < 0)) throw new RangeError('Invalid durations');
  const sorted = [...samples].sort((a, b) => a - b);
  return { count: sorted.length, min: sorted[0], p95: sorted[Math.ceil(sorted.length * .95) - 1], max: sorted.at(-1)! };
}

/** Adjacent samples delimit N-1 intervals. Never average instantaneous rates. */
export function frameStats(timestamps: readonly number[]) {
  const intervals = timestamps.slice(1).map((end, i) => end - timestamps[i]);
  if (timestamps[0] < 0 || !intervals.length || intervals.some(v => !Number.isFinite(v) || v <= 0)) {
    throw new RangeError('Expected strictly increasing frame timestamps');
  }
  const elapsedMs = timestamps.at(-1)! - timestamps[0];
  return { elapsedMs, fps: intervals.length * 1000 / elapsedMs, intervalMs: latency(intervals) };
}

/** Board iframe load events (including remounts), not inferred cache misses. */
export function invalidations(loads: readonly string[], target: string) {
  const unrelated = loads.filter(id => id !== target);
  return { total: loads.length, target: loads.length - unrelated.length, unrelated: unrelated.length,
    unrelatedFrames: [...new Set(unrelated)] };
}

export const motionTarget = (count: number) => count >= 100 ? 45 : 60;

export function compareTargets(count: number, values: {
  coldMs: number; warmMs: number; selectionP95Ms: number; propertyP95Ms: number; panFps: number; zoomFps: number;
}) {
  const fps = motionTarget(count);
  const targets = { coldMs: 3000, warmMs: 2000, selectionP95Ms: 50, propertyP95Ms: 100, panFps: fps, zoomFps: fps };
  const misses = (Object.keys(targets) as (keyof typeof targets)[]).filter(key =>
    !Number.isFinite(values[key]) || (key.endsWith('Fps') ? values[key] < targets[key] : values[key] > targets[key]));
  return { values, targets, misses };
}

export function motionStats({ idle, frames, deliveries, changes }: {
  idle: number[]; frames: number[]; deliveries: number[]; changes: number[];
}, target: number) {
  const idleRaf = frameStats(idle);
  const gaps = deliveries.slice(1).map((t, i) => t - deliveries[i]);
  const elapsedMs = deliveries.at(-1)! - deliveries[0];
  const start = frames.findLastIndex(t => t < deliveries[0]);
  const end = frames.findIndex(t => t >= Math.max(deliveries.at(-1)!, changes.at(-1)!));
  if (!(elapsedMs > 0) || start < 0 || end <= start) throw new RangeError('Invalid wheel capture window');
  const input = { count: deliveries.length, elapsedMs, hz: gaps.length * 1000 / elapsedMs, intervalMs: latency(gaps) };
  const active = frames.slice(start, end + 1);
  const raf = frameStats(active);
  const ticks = new Set(active.slice(1));
  if (changes.some(t => !ticks.has(t))) throw new RangeError('Change outside active frames');
  const rendered = { count: changes.length, elapsedMs: raf.elapsedMs, fps: changes.length * 1000 / raf.elapsedMs,
    intervalMs: frameStats(changes).intervalMs };
  const idleIntervals = idle.slice(1).map((t, i) => t - idle[i]).sort((a, b) => a - b);
  const cadence = idleIntervals[Math.floor(idleIntervals.length / 2)];
  const estimatedSkippedRaf = active.slice(1).reduce((sum, t, i) =>
    sum + Math.max(0, Math.round((t - active[i]) / cadence) - 1), 0);
  const limitations = [];
  if (idleRaf.fps < target) limitations.push('idle-rAF');
  if (input.hz < target) limitations.push('wheel-delivery');
  return { idleRaf, input, raf, rendered, estimatedSkippedRaf, unchangedRaf: ticks.size - changes.length, limitations };
}

export function performanceVerdict(comparison: ReturnType<typeof compareTargets>,
  pan: ReturnType<typeof motionStats>, zoom: ReturnType<typeof motionStats>) {
  const limited = pan.limitations.length + zoom.limitations.length > 0;
  return { status: limited ? 'capability-limited' : comparison.misses.length ? 'miss' : 'pass',
    misses: comparison.misses, limitations: { pan: pan.limitations, zoom: zoom.limitations } };
}
