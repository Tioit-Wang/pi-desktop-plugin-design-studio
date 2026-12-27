import { memo, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Check, ChevronDown, ChevronRight, Grid2X2, Link2, LockKeyhole, MousePointer2, Plus, Ungroup } from 'lucide-react';
import { FrameView } from '../runtime';
import type { Activity, Frame, Item, StudioProps } from '../model';
import { dependencies, resident, type Level } from './schedule';
import type { Rect } from './geometry';

export const placement = (r: Rect) => ({ left: r.x, top: r.y, width: r.width, height: r.height });
type SheetProps = { studio: StudioProps; frame: Frame; editing: boolean; scale: number; activity?: Activity };
const Sheet = memo(function Sheet({ studio, frame, editing, scale, activity }: SheetProps) {
  const { project } = studio;
  const tokenKey = useMemo(() => JSON.stringify(dependencies(frame, project)), [frame.html, project.tokens]);
  const tokens = useMemo<Record<string, string>>(() => JSON.parse(tokenKey), [tokenKey]);
  const scoped = useMemo(() => ({ ...project, tokens }), [project, tokens]);
  return <FrameView {...studio} project={scoped} frame={frame} editing={editing} scale={scale} activity={activity}/>;
});
export type Start = (e: PointerEvent, type: 'move' | 'resize' | 'link', id: string, reconnect?: string) => void;
export function Artboard({ studio, frame: f, scale, editing, active, level, agents, start, enter, rename, element }: {
  studio: StudioProps; frame: Frame; scale: number; editing: boolean; active: boolean; level: Level; element?: Rect;
  agents: Activity[]; start: Start; enter: () => void; rename: (name: string) => void;
}) {
  const proto = studio.mode === 'prototype';
  const [naming, setNaming] = useState(false);
  const width = f.width * scale;
  return <div data-testid={`frame-${f.id}`} data-frame-id={f.id} data-editing={editing} data-level={level}
    className={`dsb-frame ${active ? 'dsb-selected' : ''}`} style={{ ...placement(f), zIndex: editing ? 4 : active ? 3 : 2 }}
    onPointerDown={e => start(e, 'move', f.id)} onDoubleClick={e => { e.stopPropagation(); if (!f.locked) enter(); }}>
    {(active || width >= 62) && <div className="dsb-title" style={{ width: Math.max(active ? 90 : 0, width) }} onDoubleClick={e => { e.stopPropagation(); if (!f.locked) setNaming(true); }}>
      {f.locked && <LockKeyhole/>}{f.linkedTo && <Link2/>}{f.adopted && <Check/>}
      {naming ? <input autoFocus data-board-control="" aria-label="画布名称" defaultValue={f.name} onFocus={e => e.target.select()}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = f.name; e.currentTarget.blur(); } }}
        onBlur={e => { const name = e.target.value.trim(); setNaming(false); if (name && name !== f.name) rename(name); }}/> : <strong>{f.name}</strong>}
      {width > 175 && !naming && <span>{Math.round(f.width)} × {Math.round(f.height)}</span>}
    </div>}
    <div className="dsb-sheet" style={{ pointerEvents: editing ? 'auto' : 'none' }} onPointerDown={e => e.stopPropagation()}>
      {resident(level) ? <Sheet studio={studio} frame={f} scale={scale} editing={editing} activity={agents[0]}/> :
        <div className="dsb-placeholder" title="低倍率概览 · 选择以加载">{f.name}</div>}
    </div>
    {active && !editing && !f.locked && !proto && <button title="拖动调整画布尺寸" className="dsb-resize" onPointerDown={e => start(e, 'resize', f.id)}/>}
    {proto && !f.locked && <div className={element ? 'dsb-element-port' : undefined} style={element && placement(element)}>
      <button title="拖到目标画布创建交互" data-testid={`port-${f.id}`} className="dsb-port" onPointerDown={e => start(e, 'link', f.id)}><Plus/></button>
    </div>}
    {agents.slice(resident(level) ? 1 : 0).map((a, i) => <div key={a.agent} data-testid="board-agent" className="dsb-agent" style={{ top: (42 + i * 30) / scale, color: ['#7654dd','#db5a39','#14847a','#4072d9'][Array.from(a.agent).reduce((n, c) => n + c.charCodeAt(0), 0) % 4] }}>
      <MousePointer2 fill="currentColor"/><span>{a.agent} · {a.action}{a.elementId ? ` #${a.elementId}` : ''}</span>
    </div>)}
  </div>;
}
export function Annotation({ item: i, active, count, start, edit, ungroup, arrange }: { item: Item; active: boolean; count: number; start: Start; edit: (patch: Partial<Item>) => void; ungroup: () => void; arrange: () => void }) {
  const [typing, setTyping] = useState(false);
  const initial = useRef('');
  const section = i.kind === 'section';
  const colors = i.kind === 'palette' ? i.text.split(/[\s,;]+/).filter(c => /^#[\da-f]{3,8}$/i.test(c)) : [];
  const text = typing ? <textarea data-board-control="" autoFocus aria-label="编辑辅助对象" defaultValue={i.text} onFocus={e => { initial.current = e.target.value; e.target.select(); }}
    onKeyDown={e => { if (e.key === 'Escape') { e.currentTarget.value = initial.current; e.currentTarget.blur(); } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
    onBlur={e => { setTyping(false); if (e.target.value !== initial.current) edit({ text: e.target.value }); }}/> : i.text;
  return <div data-testid={`item-${i.kind}-${i.id}`} className={`dsb-item dsb-${i.kind} ${active ? 'dsb-selected' : ''} ${i.collapsed ? 'dsb-closed' : ''}`}
    style={{ ...placement(i), ...(i.color && (i.kind === 'text' || i.kind === 'arrow' ? { color: i.color } : { backgroundColor: i.color })) }}
    onPointerDown={e => start(e, 'move', i.id)} onDoubleClick={e => { e.stopPropagation(); if (!i.locked && i.kind !== 'image' && i.kind !== 'arrow') setTyping(true); }}>
    {section ? <div className="dsb-section-label">
      <button data-board-control="" disabled={i.locked} title={i.collapsed ? '展开分区' : '折叠分区'} onClick={() => edit({ collapsed: !i.collapsed })}>{i.collapsed ? <ChevronRight/> : <ChevronDown/>}</button>
      <strong>{text}</strong><span>{count}</span>
      {!i.locked && <><button data-board-control="" title="排列分区内容" onClick={arrange}><Grid2X2/></button><button data-board-control="" title="解散分区" onClick={ungroup}><Ungroup/></button></>}
    </div> : i.kind === 'image' ? /^data:image\/(png|jpeg|webp|gif|avif|svg\+xml);base64,/i.test(i.text) ? <img alt="画板图片" draggable={false} src={i.text}/> : '图片不可用' :
      i.kind === 'arrow' ? <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ transform: `scale(${i.text.includes('←') ? -1 : 1},${i.text.includes('↑') ? -1 : 1})` }}><path d="M1 1 L99 99" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/><path d="M99 99 L83 93 L93 83 Z" fill="currentColor"/></svg> :
      i.kind === 'palette' && !typing ? colors.map((c, n) => <span key={n} style={{ backgroundColor: c }} title={c}/>) :
      typing ? text : <span className="dsb-copy" title={i.text}>{text}</span>}
    {active && !i.locked && !typing && <button title="调整对象尺寸" className="dsb-resize" onPointerDown={e => start(e, 'resize', i.id)}/>}
  </div>;
}
