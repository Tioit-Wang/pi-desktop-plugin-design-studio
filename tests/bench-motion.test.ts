import assert from 'node:assert/strict';
import test from 'node:test';
import { motionStats, performanceVerdict, compareTargets } from '../scripts/bench/stats';

const sample = {
  idle: [0, 10, 20, 30], frames: [30, 40, 50, 80, 90, 100, 110, 120],
  deliveries: [31, 31, 45, 60, 70, 85, 95], changes: [50, 80, 90],
};

test('DS-49 includes stalled edges, distinguishes missing ticks from unchanged transforms and accepts batched input', () => {
  const result = motionStats(sample, 60);
  assert.equal(result.raf.elapsedMs, 70);
  assert.equal(result.rendered.fps, 3000 / 70);
  assert.equal(result.estimatedSkippedRaf, 2);
  assert.equal(result.unchangedRaf, 2);
  assert.equal(result.input.intervalMs.min, 0);
  assert.equal(result.input.intervalMs.p95, 15);
  assert.equal(result.input.hz, 6000 / 64);
  assert.deepEqual(result.limitations, []);
});

test('DS-49 includes delayed final transform and flags slow idle and sparse delivery without waiving targets', () => {
  const result = motionStats({ ...sample, idle: [0, 25, 50], deliveries: [31, 95], changes: [50, 90, 110] }, 45);
  assert.equal(result.raf.elapsedMs, 80);
  assert.deepEqual(result.limitations, ['idle-rAF', 'wheel-delivery']);
  const comparison = compareTargets(300, { coldMs: 1, warmMs: 1, selectionP95Ms: 1, propertyP95Ms: 1,
    panFps: result.rendered.fps, zoomFps: 45 });
  assert.deepEqual(comparison.misses, ['panFps']);
  assert.equal(performanceVerdict(comparison, result, result).status, 'capability-limited');
  const capable = motionStats(sample, 60);
  assert.equal(performanceVerdict(comparison, capable, capable).status, 'miss');
  assert.equal(performanceVerdict({ ...comparison, misses: [] }, capable, capable).status, 'pass');
});

test('DS-49 rejects unbracketed, reversed and zero-duration input', () => {
  for (const deliveries of [[20, 50], [40, 130], [40, 39, 60], [40, 40]]) {
    assert.throws(() => motionStats({ ...sample, deliveries }, 60), RangeError);
  }
});
