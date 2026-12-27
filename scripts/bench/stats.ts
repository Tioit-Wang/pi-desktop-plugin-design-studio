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

export function compareTargets(count: number, values: {
  coldMs: number; warmMs: number; selectionP95Ms: number; propertyP95Ms: number; panFps: number; zoomFps: number;
}) {
  const fps = count >= 100 ? 45 : 60;
  const targets = { coldMs: 3000, warmMs: 2000, selectionP95Ms: 50, propertyP95Ms: 100, panFps: fps, zoomFps: fps };
  const misses = (Object.keys(targets) as (keyof typeof targets)[]).filter(key =>
    !Number.isFinite(values[key]) || (key.endsWith('Fps') ? values[key] < targets[key] : values[key] > targets[key]));
  return { values, targets, misses };
}
