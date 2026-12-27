import assert from 'node:assert/strict';
import test from 'node:test';
import { benchmarkProject, benchmarkSizes } from '../scripts/bench/fixtures';
import { compareTargets, frameStats, invalidations, latency } from '../scripts/bench/stats';
import { validateProject } from '../src/core/index';
import { listElements } from '../src/document';

test('DS-49 固定工程合法、布局确定、每张画布可定位且有真实元素', () => {
  assert.deepEqual(benchmarkSizes, [10, 50, 100, 300]);
  for (const count of benchmarkSizes) {
    const project = benchmarkProject(count);
    assert.deepEqual(project, benchmarkProject(count));
    const { frames } = validateProject(project).boards[0];
    assert.equal(frames.length, count);
    assert.equal(new Set(frames.map(f => `${f.x}:${f.y}`)).size, count);
    frames.forEach(({ id, html }, i) => {
      assert.equal(id, `bench-${i}`);
      const nodes = listElements(html);
      assert.equal(new Set(nodes.map(n => n.id)).size, nodes.length);
      assert.equal(nodes.find(n => n.tag === 'h1')?.id, i ? `${id}-title` : 'bench-title');
      assert.equal(nodes.filter(n => n.tag === 'button').length, 3);
    });
  }
  for (const n of [0, 11, NaN, Infinity, 10.1]) assert.throws(() => benchmarkProject(n), RangeError);
});

test('DS-49 最近秩 P95 不重排原序列，不忽略坏样本', () => {
  const ms = Array.from({ length: 20 }, (_, i) => 20 - i);
  assert.deepEqual(latency(ms), { count: 20, min: 1, p95: 19, max: 20 });
  assert.equal(ms[0], 20);
  assert.equal(latency([0]).p95, 0);
  for (const bad of [[], [-1], [NaN], [Infinity]]) assert.throws(() => latency(bad), RangeError);
});

test('DS-49 FPS 按实际区间而非帧数或平均瞬时速率，拒绝无效时序', () => {
  assert.deepEqual(frameStats([5, 15, 45]), { elapsedMs: 40, fps: 50, intervalMs: { count: 2, min: 10, max: 30, p95: 30 } });
  for (const bad of [[], [1], [2, 2], [2, 1], [NaN, 2], [0, Infinity]]) assert.throws(() => frameStats(bad), RangeError);
});

test('DS-49 失效事件与受影响画布分别计数，超标如实列出', () => {
  assert.deepEqual(invalidations(['a', 'b', 'a', 'c', 'b'], 'a'), { total: 5, target: 2, unrelated: 3, unrelatedFrames: ['b', 'c'] });
  const sample = { coldMs: 3000, warmMs: 2000, selectionP95Ms: 50, propertyP95Ms: 100, panFps: 45, zoomFps: 60 };
  assert.deepEqual(compareTargets(300, sample).misses, []);
  assert.deepEqual(compareTargets(10, { ...sample, coldMs: 3001, propertyP95Ms: 101 }).misses, ['coldMs', 'propertyP95Ms', 'panFps']);
});
