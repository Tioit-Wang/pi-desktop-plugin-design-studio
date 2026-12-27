import { useId } from 'react';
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
  const nodes = new Map(frames.map(f => [f.id, f]));
  const sourceFor = (id: string, elementId?: string) => {
    const frame = nodes.get(id);
    if (!frame || !element || id !== element.frameId || elementId !== element.elementId) return frame;
    const r = element.rect;
    return { ...r, x: frame.x + r.x, y: frame.y + r.y };
  };
  const links = project.links.flatMap(link => {
    const from = sourceFor(link.from,link.elementId), to = nodes.get(link.to);
    if (!from || link.id === wire?.reconnect) return [];
    const off = !to && project.boards.flatMap(b => b.frames).find(f => f.id === link.to);
    const target = to ?? { x: from.x + from.width + 120 / view.zoom, y: from.y + from.height / 2 };
    return [{ link, ...curve(from, target), label: to ? '' : off ? off.name : '目标缺失' }];
  });
  const source = wire && sourceFor(wire.from,wire.elementId);
  return <>
    <svg className="dsb-overlay dsb-links"><defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="var(--accent)"/></marker></defs>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`} stroke="var(--accent)" strokeWidth={2 / view.zoom} fill="none" markerEnd={`url(#${marker})`}>
        {links.map(l => <path data-testid={`wire-${l.link.id}`} key={l.link.id} d={l.path}/>)}
        {source && end && <path d={curve(source, end).path} strokeDasharray={`${6/view.zoom} ${3/view.zoom}`}/>}
      </g>
    </svg>
    {links.map(({ link, x, y, label }, n) => {
      const pos = screen(view, { x, y });
      const index = links.slice(0, n).filter(l => l.x === x && l.y === y).length;
      return <div data-board-control="" key={link.id} className="dsb-wire" style={{ left: pos.x, top: pos.y + index * 29 }}>
        <button title={`拖动重连 · ${link.elementId ?? '画布'} · ${link.trigger}`} onPointerDown={e => start(e, 'link', link.from, link.id)}><Cable/>{label}</button>
        <button title="删除连线" onClick={() => remove(link.id)}><Trash2/></button>
      </div>;
    })}
    {wire && <div className="dsb-panel dsb-targets" data-board-control="">
      <header>连接到画布<button title="取消连线" onClick={cancel}><X/></button></header>
      {project.boards.map(b => <div key={b.id}><small>{b.name}</small>
        {b.frames.filter(f => f.id !== wire.from && !f.hidden).map(f => <button key={f.id} data-link-target={f.id} onClick={() => choose(f.id)}>{f.name}</button>)}</div>)}
    </div>}
  </>;
}
