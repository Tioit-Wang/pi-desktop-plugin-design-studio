import { useId, useState } from 'react';
import { needsFrame } from '../prototype/routes';
import { Cable, Trash2, X } from 'lucide-react';
import type { Frame, Project } from '../model';
import { curve, screen, type Point, type Rect, type View } from './geometry';
import type { Start } from './Objects';

export type Wire = { from: string; elementId?: string; reconnect?: string };
export function Connections({ project, view, frames, wire, end, start, remove, choose, cancel, element }: {
  project: Project; view: View; frames: Frame[]; wire?: Wire; end?: Point; start: Start; element?: { frameId: string; elementId: string; rect: Rect };
  remove: (id: string) => void; choose: (id: string) => void; cancel: () => void;
}) {
  const marker = useId();
  const [expanded, setExpanded] = useState<string>();
  const destinations = new Map(project.boards.flatMap(b => b.frames.map(f => [f.id, f.name] as const)));
  const nodes = new Map(frames.map(f => [f.id, f]));
  const sourceFor = (id: string, elementId?: string) => {
    const frame = nodes.get(id);
    if (!frame || !element || id !== element.frameId || elementId !== element.elementId) return frame;
    const r = element.rect;
    return { ...r, x: frame.x + r.x, y: frame.y + r.y };
  };
  const links = project.links.flatMap(link => {
    if (!needsFrame(link.action)) return [];
    const from = sourceFor(link.from,link.elementId), to = nodes.get(link.to);
    if (!from || link.id === wire?.reconnect) return [];
    const off = destinations.get(link.to);
    const target = to ?? { x: from.x + from.width + 120 / view.zoom, y: from.y + from.height / 2 };
    return [{ link, ...curve(from, target), label: to ? '' : off ?? '目标缺失', missing: off === undefined }];
  });
  // Bucket in screen pixels so nearby controls remain individually reachable
  // at overview zoom. Only controls are grouped; paths and actions stay intact.
  const groups: (typeof links)[] = [];
  const buckets = new Map<string, typeof groups>();
  for (const route of links) {
    const x = Math.floor(route.x * view.zoom / 144), y = Math.floor(route.y * view.zoom / 30);
    let match: typeof links | undefined;
    for (let i = x - 1; i <= x + 1 && !match; i++) {
      for (let j = y - 1; j <= y + 1 && !match; j++) {
        match = buckets.get(`${i},${j}`)?.find(([first]) =>
          Math.abs(first.y - route.y) * view.zoom < 30 &&
          Math.abs(first.x - route.x) * view.zoom < (first.label || route.label ? 144 : 58));
      }
    }
    if (match) match.push(route);
    else {
      const group = [route], key = `${x},${y}`;
      groups.push(group);
      const bucket = buckets.get(key);
      if (bucket) bucket.push(group); else buckets.set(key, [group]);
    }
  }
  const open = groups.find(group => group.length > 1 && group[0].link.id === expanded);
  function controls({link,label}: typeof links[number], detail = false) {
    const text = `${nodes.get(link.from)?.name} · ${link.elementId || '画布'} · ${link.action === 'overlay' ? '浮层' : '跳转'} → ${destinations.get(link.to) ?? '目标缺失'}`;
    return <>
      <button title={`拖动重连 · ${link.elementId ?? '画布'} · ${link.trigger} · ${text}`} onPointerDown={e => { setExpanded(undefined); start(e, 'link', link.from, link.id); }}><Cable/>{detail ? text : label}</button>
      <button title="删除连线" onClick={() => remove(link.id)}><Trash2/></button>
    </>;
  }
  const source = wire && sourceFor(wire.from,wire.elementId);
  return <>
    <svg className="dsb-overlay dsb-links"><defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="var(--accent)"/></marker></defs>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`} stroke="var(--accent)" strokeWidth={2 / view.zoom} fill="none" markerEnd={`url(#${marker})`}>
        {links.map(l => <path data-testid={`wire-${l.link.id}`} key={l.link.id} d={l.path}/>)}
        {source && end && <path d={curve(source, end).path} strokeDasharray={`${6/view.zoom} ${3/view.zoom}`}/>}
      </g>
    </svg>
    {groups.map(group => {
      const first = group[0], pos = screen(view, first);
      const missing = group.some(route => route.missing);
      return <div data-board-control="" key={first.link.id} className="dsb-wire" style={{ left: pos.x, top: pos.y }}>
        {group.length === 1 ? controls(first) : <button className="dsb-bundle" aria-expanded={open === group}
          title={`查看 ${group.length} 条连线`} onClick={() => setExpanded(open === group ? undefined : first.link.id)}>
          <Cable/>{group.length}{missing && <span>目标缺失</span>}
        </button>}
      </div>;
    })}
    {open && !wire && <div className="dsb-panel dsb-targets dsb-routes" data-board-control="">
      <header>连线 · {open.length}<button title="关闭连线列表" onClick={()=>setExpanded(undefined)}><X/></button></header>
      {open.map(route=><div key={route.link.id}>{controls(route,true)}</div>)}
    </div>}
    {wire && <div className="dsb-panel dsb-targets" data-board-control="">
      <header>连接到画布<button title="取消连线" onClick={cancel}><X/></button></header>
      {project.boards.map(b => <div key={b.id}><small>{b.name}</small>
        {b.frames.filter(f => f.id !== wire.from && !f.hidden).map(f => <button key={f.id} data-link-target={f.id} onClick={() => choose(f.id)}>{f.name}</button>)}</div>)}
    </div>}
  </>;
}
