import { getBezierPath, getViewportForBounds, Position, type Viewport } from '@xyflow/react';
import type { Board, Frame, Item } from '../model';

export type View = Viewport;
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;
export type Guide = { axis: 'x' | 'y'; value: number };
export const minZoom = .005, maxZoom = 8;
export const clampZoom = (z: number) => Math.max(minZoom, Math.min(maxZoom, z));
export const world = (v: View, p: Point): Point => ({ x: (p.x - v.x) / v.zoom, y: (p.y - v.y) / v.zoom });
export const screen = (v: View, p: Point): Point => ({ x: v.x + p.x * v.zoom, y: v.y + p.y * v.zoom });
export const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
export const box = (a: Point, b: Point): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
export const contains = (r: Rect, p: Point) => p.x >= r.x && p.y >= r.y && p.x <= r.x + r.width && p.y <= r.y + r.height;
export const intersects = (a: Rect, b: Rect, margin = 0) => a.x < b.x + b.width + margin && a.y < b.y + b.height + margin && a.x + a.width + margin > b.x && a.y + a.height + margin > b.y;
export function bounds(rects: Rect[], pad = 0): Rect {
  if (!rects.length) return { x: 0, y: 0, width: 1, height: 1 };
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const r of rects) {
    x = Math.min(x, r.x); y = Math.min(y, r.y);
    right = Math.max(right, r.x + r.width); bottom = Math.max(bottom, r.y + r.height);
  }
  return { x: x - pad, y: y - pad, width: right - x + pad * 2, height: bottom - y + pad * 2 };
}
export function fit(rects: Rect[], size: Size, limit = 1): View {
  if (!rects.length) return { x: size.width / 2, y: size.height / 2, zoom: 1 };
  const pad = Math.min(54, Math.floor(size.width / 6), Math.floor(size.height / 6));
  return getViewportForBounds(bounds(rects), size.width, size.height, minZoom, limit,
    { left: `${pad}px`, right: `${pad}px`, top: `${pad + 6}px`, bottom: `${pad + 42}px` });
}
export function zoomAt(v: View, target: number, anchor: Point, next = anchor): View {
  const p = world(v, anchor), zoom = clampZoom(target);
  return { x: next.x - p.x * zoom, y: next.y - p.y * zoom, zoom };
}
export function wheelView(v: View, p: Point, e: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey' | 'metaKey' | 'shiftKey'>, height: number): View {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
  const dx = e.deltaX * unit, dy = e.deltaY * unit;
  if (e.ctrlKey || e.metaKey) return zoomAt(v, v.zoom * Math.exp(-dy * .005), p);
  return e.shiftKey && !dx ? { ...v, x: v.x - dy } : { ...v, x: v.x - dx, y: v.y - dy };
}
export function visibleWorld(v: View, size: Size): Rect {
  return { ...world(v, { x: 0, y: 0 }), width: size.width / v.zoom, height: size.height / v.zoom };
}
export function gridStep(z: number) { return 16 * 2 ** Math.round(Math.log2(1 / z)); }
export function snapRect(rect: Rect, targets: Rect[], guides: Guide[], zoom: number, grid: boolean) {
  const delta = { x: 0, y: 0 }, lines: Guide[] = [];
  for (const axis of ['x', 'y'] as const) {
    const length = axis === 'x' ? 'width' : 'height';
    const edges = (r: Rect) => [r[axis], r[axis] + r[length] / 2, r[axis] + r[length]];
    const anchors = edges(rect);
    let nearest = 6 / zoom, line: Guide | undefined;
    const match = (value: number, at: number) => {
      const gap = value - at;
      if (Math.abs(gap) < nearest) { nearest = Math.abs(gap); delta[axis] = gap; line = { axis, value }; }
    };
    for (const g of guides) if (g.axis === axis) for (const a of anchors) match(g.value, a);
    for (const t of targets) for (const edge of edges(t)) for (const a of anchors) match(edge, a);
    if (!line && grid) match(Math.round(rect[axis] / gridStep(zoom)) * gridStep(zoom), rect[axis]);
    if (line) lines.push(line);
  }
  return { delta, lines };
}
export function curve(a: Rect, b: Rect | Point) {
  const end = 'width' in b ? center(b) : b;
  const vertical = Math.abs(end.y - center(a).y) > Math.abs(end.x - center(a).x) * 1.5;
  const forward = vertical ? end.y > center(a).y : end.x > center(a).x;
  const side = vertical ? [Position.Bottom, Position.Top] : [Position.Right, Position.Left];
  const sign = forward ? 1 : -1;
  const source = center(a);
  if (vertical) source.y += sign * a.height / 2; else source.x += sign * a.width / 2;
  if ('width' in b) {
    if (vertical) end.y -= sign * b.height / 2; else end.x -= sign * b.width / 2;
  }
  const [path, x, y] = getBezierPath({ sourceX: source.x, sourceY: source.y, targetX: end.x, targetY: end.y,
    sourcePosition: side[forward ? 0 : 1], targetPosition: side[forward ? 1 : 0] });
  return { path, x, y };
}

export const sections = (b: Board) => b.items.filter(i => i.kind === 'section');
export function sectionOf(b: Board, obj: Rect): Item | undefined {
  return sections(b).reverse().find(s => !s.collapsed && contains(s, center(obj)));
}
// Arrow/comment targetId can identify a frame. Retain that association even when
// moving the annotation into a section; infer its group from the target instead.
function itemSection(b: Board, item: Item) {
  if (!item.targetId || item.kind === 'section') return undefined;
  const frame = b.frames.find(f => f.id === item.targetId);
  return frame ? frame.sectionId : item.targetId;
}
export function members(b: Board, section: Item) {
  return [...b.frames.filter(f => f.sectionId === section.id), ...b.items.filter(i => itemSection(b,i) === section.id)];
}
export function visibleObjects(b: Board) {
  const closed = new Set(sections(b).filter(s => s.collapsed).map(s => s.id));
  return { frames: b.frames.filter(f => !f.hidden && !closed.has(f.sectionId ?? '')),
    items: b.items.filter(i => !closed.has(itemSection(b,i) ?? '')) };
}
export function moveObjects(b: Board, ids: string[], delta: Point) {
  const moving = new Set(ids);
  for (const s of sections(b)) if (moving.has(s.id) && !s.locked) for (const obj of members(b, s)) moving.add(obj.id);
  for (const obj of [...b.frames, ...b.items]) {
    if (!moving.has(obj.id) || (obj.locked && ids.includes(obj.id))) continue;
    obj.x += delta.x; obj.y += delta.y;
    if (!ids.includes(obj.id)) continue;
    if ('html' in obj) obj.sectionId = sectionOf(b, obj)?.id;
    else if (obj.kind !== 'section' && !b.frames.some(f => f.id === obj.targetId)) obj.targetId = sectionOf(b, obj)?.id;
  }
}
export function groupSection(b: Board, section: Item, frameIds?: string[]) {
  b.items.push(section);
  for (const f of b.frames) if (frameIds ? frameIds.includes(f.id) : contains(section, center(f))) f.sectionId = section.id;
  if (!frameIds) for (const i of b.items) if (i.kind !== 'section' && !b.frames.some(f => f.id === i.targetId) && contains(section, center(i))) i.targetId = section.id;
}
export function removeSection(b: Board, id: string) {
  for (const f of b.frames) if (f.sectionId === id) delete f.sectionId;
  for (const i of b.items) if (i.targetId === id) delete i.targetId;
  b.items = b.items.filter(i => i.id !== id);
}
export type Alignment = 'left' | 'top' | 'right' | 'bottom' | 'center' | 'middle' | 'spaceX' | 'spaceY';
export function align(frames: Frame[], action: Alignment) {
  const r = bounds(frames);
  const axis = ['left', 'right', 'center', 'spaceX'].includes(action) ? 'x' : 'y';
  const length = axis === 'x' ? 'width' : 'height';
  const ordered = [...frames].sort((a, b) => a[axis] - b[axis]);
  let cursor = r[axis];
  const gap = Math.max(0, (r[length] - frames.reduce((n, f) => n + f[length], 0)) / (frames.length - 1 || 1));
  for (const f of ordered) {
    const factor = action === 'right' || action === 'bottom' ? 1 : action === 'middle' || action === 'center' ? .5 : 0;
    if (!f.locked) f[axis] = action.startsWith('space') ? cursor : r[axis] + (r[length] - f[length]) * factor;
    cursor += f[length] + gap;
  }
}
// Pack from the top left; reserve fixed obstacles, and move a section as one unit.
export function arrange(b: Board, sectionId?: string, ids?: string[]) {
  const groups = sections(b);
  if (!sectionId && ids) {
    const parents = new Set(b.frames.filter(f => ids.includes(f.id)).map(f => f.sectionId));
    for (const parent of parents) if (parent) arrange(b,parent,ids);
    if (!parents.has(undefined)) return;
  }
  const section = groups.find(s => s.id === sectionId);
  if (section?.locked || (sectionId && !section)) return;
  const all = section ? members(b, section) : [...b.frames.filter(f => !f.sectionId && !f.hidden), ...b.items.filter(i => !itemSection(b,i))];
  const moving = all.filter(o => !o.locked && (!ids || ids.includes(o.id)));
  if (!moving.length) return;
  const obstacles: Rect[] = all.filter(o => !moving.includes(o));
  const origin = section ? { x: section.x + 36, y: section.y + 52 } : bounds(moving);
  const cols = Math.ceil(Math.sqrt(moving.length)), gap = 88;
  let y = origin.y;
  for (let row = 0; row < moving.length; row += cols) {
    let x = origin.x, bottom = y;
    for (const obj of moving.slice(row, row + cols)) {
      let hit: Rect | undefined;
      while ((hit = obstacles.find(r => intersects(r, { ...obj, x, y }, gap)))) x = hit.x + hit.width + gap;
      if ('kind' in obj && obj.kind === 'section') {
        for (const child of members(b, obj)) { child.x += x - obj.x; child.y += y - obj.y; }
      }
      obj.x = x; obj.y = y; x += obj.width + gap;
      bottom = Math.max(bottom, y + obj.height);
    }
    y = bottom + gap;
  }
  if (section) Object.assign(section, bounds(all, 36));
}
