import type { Activity, Frame, Link, Project } from '../model';
import { center, intersects, type Rect } from './geometry';

export type Level = 'Active' | 'Live' | 'Warm' | 'Preview' | 'Suspended';
export const resident = (level?: Level) => level === 'Active' || level === 'Live' || level === 'Warm';
export const liveLimit = 8, warmLimit = 3;
// An explicit purge can release off-screen documents only. Never replace
// active or visible iframes: their DOM may contain uncommitted input.
export function releaseWarm(levels: Map<string, Level>) {
  let count = 0;
  for (const [id, level] of levels) if (level === 'Warm') {
    levels.set(id, 'Suspended');
    count++;
  }
  return count;
}
export function schedule(frames: Frame[], area: Rect, zoom: number, active?: string,
  previous = new Map<string, Level>(), agents: string[] = [], recent: string[] = []) {
  const levels = new Map<string, Level>(), focus = center(area);
  const live: { id: string; score: number }[] = [], warm: { id: string; score: number }[] = [];
  for (const f of frames) {
    const p = center(f), wasMounted = resident(previous.get(f.id)), last = recent.indexOf(f.id);
    const distance = Math.hypot(p.x - focus.x, p.y - focus.y) * zoom;
    const score = distance - (wasMounted ? 160 : 0) - (agents.includes(f.id) ? 5000 : 0);
    if (f.id === active) { levels.set(f.id, 'Active'); continue; }
    if (intersects(area, f)) {
      levels.set(f.id, 'Preview');
      if (zoom * Math.min(f.width, f.height) >= (wasMounted ? 48 : 68) || agents.includes(f.id) || last >= 0)
        live.push({ id: f.id, score: score - (last >= 0 ? 3000 : 0) });
    } else {
      levels.set(f.id, 'Suspended');
      if (wasMounted && (last >= 0 || intersects(area, f, 360 / zoom)))
        warm.push({ id: f.id, score: last >= 0 ? last - 10000 : score });
    }
  }
  const priority = (a: { score: number }, b: { score: number }) => a.score - b.score;
  for (const f of live.sort(priority).slice(0, liveLimit)) levels.set(f.id, 'Live');
  for (const f of warm.sort(priority).slice(0, warmLimit)) levels.set(f.id, 'Warm');
  return levels;
}
// Project commits clone the whole tree. Keep sandbox inputs referentially stable
// across unrelated commits, but never retain a sheet after its frame is evicted.
export function dependencies(frame: Frame, p: Project) {
  const names = new Set(Array.from(frame.html.matchAll(/var\(\s*--([\w-]+)/g), m => m[1]));
  const values: Record<string, string> = Object.create(null);
  for (const name of names) {
    const value = p.tokens[name];
    if (typeof value !== 'string') continue;
    values[name] = value;
    for (const m of value.matchAll(/var\(\s*--([\w-]+)/g)) names.add(m[1]);
  }
  return values;
}
export function activeAgents(events: Activity[], project: string, now: number) {
  const newest = new Map<string, Activity>();
  for (const e of events) {
    if ((e.projectId && e.projectId !== project) || !Number.isFinite(e.time) || now - e.time >= 6000 || e.time > now + 1000) continue;
    if ((newest.get(e.agent)?.time ?? -Infinity) <= e.time) newest.set(e.agent, e);
  }
  return [...newest.values()].sort((a, b) => b.time - a.time);
}
export function sampleStats(times: number[]) {
  const gaps = times.slice(1).map((t, i) => t - times[i]).filter(d => d > 0).sort((a, b) => a - b);
  return { count: gaps.length, fps: gaps.length ? 1000 * gaps.length / gaps.reduce((n, d) => n + d, 0) : 0,
    p95: gaps[Math.ceil(.95 * gaps.length) - 1] ?? 0 };
}
export function connect(p: Project, from: string, to: string, elementId: string | undefined, id: string, reconnect?: string) {
  const frames = p.boards.flatMap(b => b.frames);
  if (from === to || !frames.some(f => f.id === from && !f.locked) || !frames.some(f => f.id === to && !f.hidden)) return false;
  if (reconnect) {
    const existing = p.links.find(l => l.id === reconnect && l.from === from);
    if (!existing) return false;
    existing.to = to; delete existing.targetElement;
  } else {
    const link: Link = { id, from, to, trigger: 'click', action: 'navigate', transition: 'fade', duration: 250 };
    if (elementId) link.elementId = elementId;
    p.links.push(link);
  }
  return true;
}
export function adoptVariant(p: Project, frame: Frame) {
  if (!frame.variantGroup) return;
  for (const b of p.boards) for (const f of b.frames) if (f.variantGroup === frame.variantGroup) f.adopted = f.id === frame.id;
}
export function resize(r: Rect, dx: number, dy: number) {
  return { width: Math.min(16384, Math.max(16, Math.round(r.width + dx))), height: Math.min(100000, Math.max(16, Math.round(r.height + dy))) };
}
