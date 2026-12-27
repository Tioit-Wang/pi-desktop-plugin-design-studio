import { useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, Check, Focus, Map, Maximize, Minus, Plus, X } from 'lucide-react';
import { bounds, gridStep, screen, visibleWorld, type Guide, type Point, type Rect, type View } from './geometry';
import type { useViewport } from './viewport';

type Nav = ReturnType<typeof useViewport>;
export function Navigation({ nav, objects, selected, command }: { nav: Nav; objects: (Rect & { id: string })[]; selected: string[]; command: (s: string) => void }) {
  const { view, size, settings, update } = nav;
  const [open, setOpen] = useState(false);
  const area = visibleWorld(view, size);
  const map = bounds([...objects, area], 36 / view.zoom);
  const fixed = useRef<Rect | null>(null);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!fixed.current) return;
    const rect = e.currentTarget.getBoundingClientRect(), m = fixed.current;
    const scale = Math.min(rect.width / m.width, rect.height / m.height);
    const x = m.x + m.width / 2 + (e.clientX - rect.left - rect.width / 2) / scale;
    const y = m.y + m.height / 2 + (e.clientY - rect.top - rect.height / 2) / scale;
    update({ zoom: view.zoom, x: size.width / 2 - x * view.zoom, y: size.height / 2 - y * view.zoom });
  };
  const m = fixed.current ?? map;
  return <div className="dsb-nav" data-board-control="" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    {settings.minimap && !open && <div className="dsb-panel dsb-map"><button title="关闭小地图" onClick={() => command('minimap')}><X size={13}/></button>
      <svg data-testid="board-minimap" viewBox={`${m.x} ${m.y} ${m.width} ${m.height}`} width="170" height="108"
        onPointerDown={e => { nav.remember(); fixed.current = map; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={move} onLostPointerCapture={() => { fixed.current = null; }}>
        {objects.map(r => <rect key={r.id} x={r.x} y={r.y} width={r.width} height={r.height} fill={selected.includes(r.id) ? 'var(--accent)' : 'var(--muted)'} opacity=".52"/>)}
        <rect {...area} stroke="var(--accent)" fill="var(--accent)" fillOpacity=".1" vectorEffect="non-scaling-stroke"/>
      </svg></div>}
    {open && <div className="dsb-panel dsb-menu">
      {Object.entries({ fit:'适应全部', locate:'定位选区', actual:'实际大小 · 100%', previous:'返回上一视野', arrange:'自动排列', grid:'点阵网格', guides:'标尺和辅助线', snap:'智能吸附', minimap:'小地图' }).map(([name, label]) =>
        <button key={name} onClick={() => { command(name); setOpen(false); }}>{label}{settings[name as keyof typeof settings] === true && <Check/>}</button>)}
    </div>}
    <div className="dsb-panel dsb-row">
      <button title="返回上一视野" onClick={() => command('previous')}><ArrowLeft/></button>
      <button title="小地图" aria-pressed={settings.minimap} onClick={() => command('minimap')}><Map/></button>
      <button title="适应全部" onClick={() => command('fit')}><Maximize/></button>
      <button title="定位选区" onClick={() => command('locate')}><Focus/></button>
      <i/><button title="缩小" onClick={() => command('zoomOut')}><Minus/></button>
      <button data-testid="board-zoom" title="视图选项" onClick={() => setOpen(!open)}>{+(view.zoom * 100).toFixed(view.zoom < .1 ? 1 : 0)}%</button>
      <button title="放大" onClick={() => command('zoomIn')}><Plus/></button>
    </div>
  </div>;
}
export function Rulers({ nav, start }: { nav: Nav; start: (e: PointerEvent, axis: Guide['axis'], index?: number) => void }) {
  const { view, size, settings } = nav;
  const step = gridStep(view.zoom) * 5;
  return <>{(['x','y'] as const).map(axis => {
    const x = axis === 'x', extent = x ? size.width : size.height;
    const first = Math.floor(-view[axis] / view.zoom / step) * step;
    return <div key={axis} className={`dsb-ruler dsb-${axis}`} title="拖出辅助线 · 双击辅助线删除" onPointerDown={e => start(e, x ? 'y' : 'x')}>
      {Array.from({ length: Math.ceil(extent / step / view.zoom) + 1 }, (_, i) => {
        const value = first + i * step, pos = value * view.zoom + view[axis];
        return <span key={value} style={x ? { left: pos } : { top: pos }}>{value}</span>;
      })}</div>;
  })}
  {settings.lines.map((g, i) => <div key={i} className={`dsb-line dsb-${g.axis}`} style={g.axis === 'x' ? { left: g.value * view.zoom + view.x } : { top: g.value * view.zoom + view.y }}
    onPointerDown={e => start(e, g.axis, i)} onDoubleClick={() => nav.setSettings(s => ({ ...s, lines: s.lines.filter((_, n) => n !== i) }))}/>)}
  </>;
}
export function Measurement({ view, from, to }: { view: View; from: Rect; to: Rect }) {
  const p: Point = { x: from.x, y: from.y }, q: Point = { x: to.x, y: to.y };
  for (const axis of ['x', 'y'] as const) {
    const length = axis === 'x' ? 'width' : 'height';
    if (from[axis] < to[axis]) p[axis] = Math.min(from[axis] + from[length], to[axis]);
    else q[axis] = Math.min(to[axis] + to[length], from[axis]);
  }
  const a = screen(view, p), b = screen(view, q);
  return <svg className="dsb-overlay"><path d={`M${a.x} ${a.y} H${b.x} V${b.y}`} stroke="currentColor" fill="none"/>
    {p.x !== q.x && <text x={(a.x+b.x)/2} y={a.y-6}>{Math.abs(Math.round(p.x-q.x))} px</text>}
    {p.y !== q.y && <text x={b.x+24} y={(a.y+b.y)/2}>{Math.abs(Math.round(p.y-q.y))} px</text>}
  </svg>;
}
