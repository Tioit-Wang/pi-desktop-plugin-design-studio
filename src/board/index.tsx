import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical, Columns3, Grid2X2, Group, Rows3 } from 'lucide-react';
import { makeFrame, uid, type Activity, type Board, type Frame, type Item, type StudioProps } from '../model';
import { align, arrange, bounds, box, center, contains, fit, gridStep, groupSection, intersects, members, moveObjects, removeSection, sectionOf, snapRect, visibleObjects, visibleWorld, world, zoomAt, type Alignment, type Guide, type Point, type Rect, type View } from './geometry';
import { activeAgents, adoptVariant, connect, releaseWarm, resize, schedule, type Level } from './schedule';
import { useViewport } from './viewport';
import { Artboard, Annotation, placement } from './Objects';
import { Connections, type Wire } from './Links';
import { Measurement, Navigation, Rulers } from './Navigation';
import './board.css';

type Props = StudioProps & { activities: Activity[]; tool: string; setTool: (tool: string) => void; cacheEpoch?: number };
type Gesture = { type: 'pan' | 'marquee' | 'move' | 'resize' | 'draw' | 'link' | 'guide' | 'pinch'; pointer: number; origin: Point; view: View; ids: string[]; index?: number; axis?: Guide['axis']; distance?: number; wire?: Wire };
type Preview = { rect?: Rect; delta?: Point; ids?: string[]; lines?: Guide[]; end?: Point; changed?: boolean; size?: Rect };
const tools: Record<Item['kind'], [string, number, number]> = {
  note: ['便签', 208, 176], comment: ['批注', 210, 88], section: ['分区', 720, 480], text: ['文字', 240, 60], image: ['', 320, 240], arrow: ['', 160, 80], palette: ['#312e81 #635bff #b4adff #e3e0ff #ffffff', 300, 80],
};
const commands = [
  ['left','左对齐', AlignStartVertical], ['center','水平居中', AlignCenterVertical], ['right','右对齐', AlignEndVertical],
  ['top','顶部对齐', AlignStartHorizontal], ['middle','垂直居中', AlignCenterHorizontal], ['bottom','底部对齐', AlignEndHorizontal],
  ['spaceX','水平分布', Columns3], ['spaceY','垂直分布', Rows3],
] as const;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const isControl = (e: PointerEvent) => (e.target as Element).closest('[data-board-control]');
export function BoardStage(props: Props) {
  const storage = `ds:board:${props.project.id}:${props.board.id}`;
  return <Stage key={storage} storage={storage} {...props}/>;
}
function Stage(props: Props & { storage: string }) {
  const { board, project, selection, mode, select, commit, tool, setTool, activities, notify } = props;
  const root = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), imageBox = useRef<Rect | null>(null);
  const { frames, items } = useMemo(() => visibleObjects(board), [board]);
  const objects = useMemo(() => [...frames, ...items], [frames, items]);
  const [follow, setFollow] = useState('free'), [now, setNow] = useState(Date.now);
  const interrupt = () => setFollow(s => s === 'follow' ? 'free' : s);
  const nav = useViewport(root, props.storage, objects, interrupt);
  const { view, camera, size, update, settings, setSettings } = nav;
  const [inside, setInside] = useState<string>(), [hand, setHand] = useState(false), [measure, setMeasure] = useState<Rect>();
  const [wire, setWire] = useState<Wire>(), [preview, setPreview] = useState<Preview>({});
  const gesture = useRef<Gesture | null>(null), pointers = useRef(new Map<number, Point>());
  const selected = selection.frameIds?.length ? selection.frameIds : selection.frameId ? [selection.frameId] : [];
  const chosen = objects.filter(o => selected.includes(o.id) || o.id === selection.itemId);
  const primary = frames.find(f => f.id === selection.frameId);
  const editing = (mode === 'design' || mode === 'source') && (inside === primary?.id || selection.elementId) && !primary?.locked && !hand && tool === 'select' ? primary?.id : undefined;
  const [inspection, setInspection] = useState<{ frameId: string; elementId: string; rect: Rect }>();
  useLayoutEffect(() => {
    const inspect = (e: Event) => {
      const data = (e as CustomEvent).detail;
      if (data?.frameId !== selection.frameId || !selection.elementId || data.elementId !== selection.elementId) return;
      const r = data.rect;
      if (r && [r.x,r.y,r.width,r.height].every(Number.isFinite)) setInspection({ frameId:data.frameId, elementId:data.elementId, rect:r });
      else setInspection(undefined);
    };
    window.addEventListener('ds:inspect', inspect);
    return () => window.removeEventListener('ds:inspect', inspect);
  }, [selection.frameId,selection.elementId]);
  const element = inspection && inspection.frameId === selection.frameId && inspection.elementId === selection.elementId ? inspection : undefined;
  const area = visibleWorld(view, size);
  const agents = follow === 'silent' ? [] : activeAgents(activities, project.id, Math.max(now, Date.now()));
  const cache = useRef(new Map<string, Level>()), recent = useRef<string[]>([]);
  const levels = schedule(frames, area, view.zoom, selection.frameId, cache.current, agents.map(a => a.frameId), recent.current);
  const lastEpoch = useRef(props.cacheEpoch);
  const purge = lastEpoch.current !== props.cacheEpoch;
  const released = purge ? releaseWarm(levels) : 0;
  useLayoutEffect(() => {
    cache.current = levels;
    if (lastEpoch.current !== props.cacheEpoch) {
      lastEpoch.current = props.cacheEpoch;
      recent.current = recent.current.filter(id => levels.get(id) !== 'Suspended');
      notify(`已清理 ${released} 个离屏画布缓存，当前画布和历史不变`);
    }
    if (editing) recent.current = [editing, ...recent.current.filter(id => id !== editing)].slice(0, 3);
  });
  useEffect(() => {
    if (!agents.length) return;
    const expires = Math.min(...agents.map(a => a.time)) + 6000;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [activities, follow, now]);
  useEffect(() => {
    if (!selection.elementId || !primary || !size.width || !size.height) return;
    const current = visibleWorld(camera.current,size);
    if (!intersects(current,primary) || primary.width * camera.current.zoom < 60) update(fit([primary],size),true);
  }, [selection.frameId,selection.elementId]);
  useEffect(() => {
    if (follow !== 'follow' || !agents.length) return;
    const target = frames.find(f => f.id === agents[0].frameId);
    if (target) update(fit([target], size), true);
  }, [follow, agents[0]?.time, agents[0]?.frameId]);
  useEffect(() => { if (inside !== selection.frameId) setInside(undefined); }, [selection.frameId]);
  useEffect(() => { setWire(undefined); }, [mode]);
  const change = (label: string, fn: (b: Board) => void) => commit(label, p => { const b = p.boards.find(b => b.id === board.id); if (b) fn(b); });
  const pick = (ids: string[]) => select({ boardId: board.id, frameId: ids[0], ...(ids.length > 1 ? { frameIds: ids } : {}) });
  const pickItem = (id: string) => select({ boardId: board.id, itemId: id });
  const local = (e: { clientX: number; clientY: number }) => {
    const r = root.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function cancel() { gesture.current = null; pointers.current.clear(); setPreview({}); setWire(undefined); setMeasure(undefined); }
  function command(name: string) {
    interrupt();
    const v = camera.current, anchor = { x: size.width / 2, y: size.height / 2 };
    switch (name) {
      case 'fit': update(fit(objects, size), true); break;
      case 'locate': {
        const target = board.frames.find(f => f.id === selection.frameId);
        if (target && !primary && !target.hidden) change('展开所在分区', b => { const s = b.items.find(i => i.id === target.sectionId); if (s) s.collapsed = false; });
        update(fit(chosen.length ? chosen : target ? [target] : objects, size), true); break;
      }
      case 'actual': case 'zoomIn': case 'zoomOut': update(zoomAt(v, name === 'actual' ? 1 : v.zoom * (name === 'zoomIn' ? 1.25 : .8), anchor), true); break;
      case 'previous': nav.previous(); break;
      case 'grid': case 'guides': case 'snap': case 'minimap': setSettings(s => ({ ...s, [name]: !s[name] })); break;
      case 'arrange': change('自动排列', b => {
        const section = b.items.find(i => i.kind === 'section' && i.id === selection.itemId);
        arrange(b, section?.id, selected.length > 1 ? selected : undefined);
        const next = visibleObjects(b); update(fit([...next.frames, ...next.items], size), true);
      }); break;
    }
  }
  useEffect(() => {
    const action = (e: Event) => command((e as CustomEvent<string>).detail);
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true],.cm-editor')) return;
      if (e.code === 'Space' && (root.current?.matches(':hover') || root.current?.contains(e.target as Node))) { e.preventDefault(); setHand(true); }
      if (e.key === 'Escape') { cancel(); setInside(undefined); if (editing && primary) pick([primary.id]); }
      if (e.target !== root.current || editing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' && primary && !primary.locked) setInside(primary.id);
      const delta = e.shiftKey ? 10 : 1;
      const step: Record<string, Point> = { ArrowLeft:{ x:-delta,y:0 }, ArrowRight:{ x:delta,y:0 }, ArrowUp:{ x:0,y:-delta }, ArrowDown:{ x:0,y:delta } };
      if (step[e.key] && chosen.length) { e.preventDefault(); e.stopPropagation(); change('微调位置', b => moveObjects(b, chosen.map(o => o.id), step[e.key])); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setHand(false); if (e.key === 'Alt') setMeasure(undefined); };
    const blur = () => { setHand(false); setMeasure(undefined); };
    window.addEventListener('ds:board', action); window.addEventListener('keydown', key); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('ds:board', action); window.removeEventListener('keydown', key); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  });
  function addItem(kind: Item['kind'], r: Rect, text = tools[kind][0], group?: string[]) {
    const item: Item = { id: uid('item'), kind, text, ...r };
    change(`创建${kind === 'palette' ? '色板' : tools[kind][0] || '辅助对象'}`, b => {
      if (kind === 'section') groupSection(b, item, group);
      else { item.targetId = sectionOf(b, item)?.id; b.items.push(item); }
    }); pickItem(item.id);
    if (group) update(fit([item], size), true);
  }
  function image(blob: File, r: Rect) {
    if (!/^image\/(png|jpeg|webp|gif|avif|svg\+xml)$/i.test(blob.type) || blob.size > 16 * 1024 * 1024) return notify('请选择 16 MB 以内的图片');
    const reader = new FileReader();
    reader.onerror = () => notify('图片读取失败');
    reader.onload = () => { if (root.current && typeof reader.result === 'string') addItem('image', r, reader.result); };
    reader.readAsDataURL(blob);
  }
  function draw(a: Point, b: Point, dragged: boolean) {
    const r = box(a, b); setTool('select');
    if (tool === 'frame') {
      const f = makeFrame(`画布 ${board.frames.length + 1}`, undefined, dragged ? Math.max(16, Math.round(r.width)) : 390, dragged ? Math.max(16, Math.round(r.height)) : 844, r.x, r.y);
      change('绘制画布', board => { f.sectionId = sectionOf(board, f)?.id; board.frames.push(f); }); pick([f.id]); return;
    }
    if (!Object.hasOwn(tools, tool)) return;
    const kind = tool as Item['kind'], [,w,h] = tools[kind];
    if (!dragged) { r.width = w; r.height = h; }
    else { r.width = Math.max(tool === 'arrow' ? 2 : 32, r.width); r.height = Math.max(tool === 'arrow' ? 2 : 24, r.height); }
    if (kind === 'image') { imageBox.current = r; file.current?.click(); }
    else addItem(kind, r, kind === 'arrow' ? `${a.x > b.x ? '←' : '→'}${a.y > b.y ? '↑' : '↓'}` : undefined);
  }
  function finishWire(w: Wire, to: string) {
    if (w.from === to) return;
    commit(w.reconnect ? '重连原型' : '创建原型连线', p => { connect(p, w.from, to, w.elementId, uid('link'), w.reconnect); });
    select({ boardId: board.id, frameId: w.from, elementId: w.elementId }); setWire(undefined);
  }
  function start(e: PointerEvent, type: Gesture['type'], id?: string, reconnect?: string, axis?: Guide['axis'], index?: number) {
    if ((isControl(e) && type !== 'link') || e.button > 1) return;
    e.stopPropagation(); interrupt(); setMeasure(undefined);
    const origin = local(e), v = camera.current;
    if (e.pointerType === 'touch') pointers.current.set(e.pointerId, origin);
    const touches = [...pointers.current.values()];
    if (touches.length >= 2) {
      nav.remember(); setPreview({}); setWire(undefined);
      gesture.current = { type:'pinch', pointer:e.pointerId, origin:center(box(touches[0], touches[1])), distance:distance(touches[0], touches[1]), view:v, ids:[] };
      root.current!.setPointerCapture(e.pointerId); return;
    }
    if (e.button === 1 || hand || tool === 'hand') type = 'pan';
    else if (tool !== 'select') type = 'draw';
    const target = (type === 'link' || type === 'pan' || type === 'draw' ? root.current! : e.target) as Element;
    target.setPointerCapture(e.pointerId); root.current!.focus({ preventScroll: true });
    const g: Gesture = { type, pointer:e.pointerId, origin, view:v, ids:id ? [id] : [], axis, index };
    gesture.current = g;
    if (type === 'pan') { nav.remember(); return; }
    if (type === 'link' && id) {
      const link = project.links.find(l => l.id === reconnect);
      g.wire = { from:id, reconnect, elementId:link ? link.elementId : selection.frameId === id ? selection.elementId : undefined };
      setWire(g.wire); return;
    }
    setWire(undefined); setInside(undefined);
    if (type !== 'move' || !id) return;
    const f = frames.find(f => f.id === id);
    if (f) {
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        g.ids = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]; pick(g.ids);
      } else { g.ids = selected.includes(id) ? selected : [id]; pick(g.ids); }
    } else pickItem(id);
    g.ids = g.ids.filter(id => !objects.find(o => o.id === id)?.locked);
  }
  function calculate(g: Gesture, p: Point, alt: boolean): Preview {
    const a = world(g.view, g.origin), b = world(g.view, p), changed = distance(g.origin, p) >= 3;
    const delta = { x: b.x - a.x, y: b.y - a.y };
    if (g.type === 'link') return { end:b, changed };
    if (!changed) return {};
    if (g.type === 'marquee' || g.type === 'draw') return { rect:box(a,b), changed };
    if (g.type === 'guide' && g.axis) return { lines:[{ axis:g.axis, value:Math.round(b[g.axis]) }], changed };
    const group = objects.filter(o => g.ids.includes(o.id));
    if (!group.length) return {};
    if (g.type === 'resize') return { ids:g.ids, size:{ ...group[0], ...resize(group[0], delta.x, delta.y) }, changed };
    if (g.type !== 'move') return {};
    const rect = bounds(group), ids = [...g.ids];
    for (const o of group) if ('kind' in o && o.kind === 'section') ids.push(...members(board, o).map(c => c.id));
    const result = settings.snap && !alt ? snapRect({ ...rect, x:rect.x+delta.x, y:rect.y+delta.y }, objects.filter(o => !ids.includes(o.id)), settings.guides ? settings.lines : [], g.view.zoom, settings.grid) : undefined;
    delta.x += result?.delta.x ?? 0; delta.y += result?.delta.y ?? 0;
    return { changed, ids, delta, lines:result?.lines };
  }
  function move(e: PointerEvent) {
    const g = gesture.current, p = local(e);
    if (!g) {
      if (e.altKey && primary) setMeasure(objects.find(o => o.id !== primary.id && contains(o, world(view, p))));
      else if (measure) setMeasure(undefined);
      return;
    }
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    if (g.type === 'pinch') {
      const [a,b] = pointers.current.values();
      if (a && b) update(zoomAt(g.view, g.view.zoom * distance(a,b) / (g.distance || 1), g.origin, center(box(a,b))));
    } else if (g.pointer === e.pointerId) {
      if (g.type === 'pan') update({ ...g.view, x:g.view.x + p.x - g.origin.x, y:g.view.y + p.y - g.origin.y });
      else setPreview(calculate(g, p, e.altKey));
    }
  }
  function end(e: PointerEvent) {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g || (g.pointer !== e.pointerId && g.type !== 'pinch')) return;
    gesture.current = null; setPreview({});
    const p = local(e), result = calculate(g, p, e.altKey);
    const a = world(g.view, g.origin), b = world(g.view, p);
    if (g.type === 'draw') draw(a,b,!!result.changed);
    if (g.type === 'marquee') {
      const ids = result.rect ? frames.filter(f => intersects(result.rect!, f)).map(f => f.id) : [];
      pick(e.shiftKey ? [...new Set([...selected, ...ids])] : ids);
    }
    if (g.type === 'move' && result.delta) change('移动选区', board => moveObjects(board, g.ids, result.delta!));
    if (g.type === 'resize' && result.size) change('调整尺寸', board => {
      const obj = [...board.frames, ...board.items].find(o => o.id === g.ids[0]);
      if (!obj || obj.locked) return;
      obj.width = result.size!.width; obj.height = result.size!.height;
      if ('html' in obj) obj.autoHeight = false;
    });
    if (g.type === 'guide' && result.lines) setSettings(s => ({ ...s, lines:[...s.lines.filter((_, i) => i !== g.index), ...result.lines!] }));
    if (g.wire) {
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-link-target]')?.dataset.linkTarget ?? frames.find(f => f.id !== g.wire!.from && contains(f,b))?.id;
      if (target) finishWire(g.wire, target);
    }
  }
  function displayed<T extends Frame | Item>(o: T): T {
    if (!preview.ids?.includes(o.id)) return o;
    if (preview.delta) return { ...o, x:o.x+preview.delta.x, y:o.y+preview.delta.y };
    return { ...o, ...preview.size };
  }
  const step = gridStep(view.zoom) * view.zoom;
  // Explicit board fills are independent of the host theme.
  const rgb = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(board.background || '');
  const light = rgb && (299 * parseInt(rgb[1],16) + 587 * parseInt(rgb[2],16) + 114 * parseInt(rgb[3],16)) >= 150000;
  const style = { '--dsb-ink': rgb ? (light ? '#28364a' : '#f1f5ff') : 'var(--text)',
    '--dsb-focus': rgb ? (light ? '#3747b8' : '#bdcbff') : 'var(--accent)', '--dsb-inv':1/view.zoom, '--dsb-unit':`${1/view.zoom}px`, backgroundColor:board.background || 'var(--bg)',
    backgroundSize:`${step}px ${step}px`, backgroundPosition:`${view.x-step/2}px ${view.y-step/2}px`, cursor:hand || tool === 'hand' ? 'grab' : tool === 'select' ? 'default' : 'crosshair' } as CSSProperties;
  return <div ref={root} data-testid="board-stage" className={`dsb-root ${settings.grid ? 'dsb-grid' : ''}`} tabIndex={-1} style={style}
    data-resident={[...levels.values()].filter(l => ['Active','Live','Warm'].includes(l)).length} data-zoom={view.zoom}
    onPointerDown={e => start(e, 'marquee')} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel}
    onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={e => {
      const blob = e.dataTransfer.files[0]; if (!blob) return; e.preventDefault(); image(blob, { ...world(view,local(e)),width:320,height:240 }); setTool('select');
    }}>
    <input ref={file} hidden data-board-control="" type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f && imageBox.current) image(f,imageBox.current); e.target.value = ''; }}/>
    <div className="dsb-world" style={{ transform:`translate(${view.x}px,${view.y}px) scale(${view.zoom})` }}>
      {items.filter(i => intersects(displayed(i), area, 140/view.zoom)).map(i => <Annotation key={i.id} item={displayed(i)} active={selection.itemId === i.id} start={start}
        count={i.kind === 'section' ? members(board,i).length : 0} edit={patch => change('编辑辅助对象', b => { const obj = b.items.find(o => o.id === i.id); if (obj) Object.assign(obj, patch); })}
        ungroup={() => { change('解散分区', b => removeSection(b,i.id)); pick([]); }} arrange={() => change('排列分区', b => arrange(b,i.id))}/>)}
      {frames.filter(f => levels.get(f.id) !== 'Suspended' || preview.ids?.includes(f.id)).map(f => <Artboard key={f.id} studio={props} frame={displayed(f)} active={selected.includes(f.id)}
        element={element?.frameId === f.id ? element.rect : undefined}
        level={levels.get(f.id)!} editing={editing === f.id} agents={agents.filter(a => a.frameId === f.id)} scale={view.zoom} start={start}
        enter={() => { pick([f.id]); setInside(f.id); }} rename={name => change('重命名画布', b => { b.frames.find(o => o.id === f.id)!.name = name; })}/>)}
      {preview.rect && <div className="dsb-marquee" style={placement(preview.rect)}/>}
    </div>
    {!objects.length && <div className="dsb-empty">绘制画布，或将图片拖到这里</div>}
    {mode === 'prototype' && <Connections project={project} view={view} frames={frames.map(displayed)} wire={wire} end={preview.end} start={start} element={element}
      remove={id => commit('删除原型连线', p => { p.links = p.links.filter(l => l.id !== id); })} choose={id => wire && finishWire(wire,id)} cancel={cancel}/>}
    {preview.lines?.map(g => <div key={g.axis} className={`dsb-line dsb-snap dsb-${g.axis}`} style={g.axis === 'x' ? { left:view.x + g.value*view.zoom } : { top:view.y + g.value*view.zoom }}/>) }
    {measure && primary && <Measurement view={view} from={primary} to={measure}/>}
    {settings.guides && <Rulers nav={nav} start={(e,axis,index) => start(e,'guide',undefined,undefined,axis,index)}/>}
    {selected.length > 1 && <div data-board-control="" className="dsb-panel dsb-row dsb-align">
      {commands.map(([key,name,Icon]) => <button key={key} title={name} onClick={() => change(name, b => align(b.frames.filter(f => selected.includes(f.id)),key as Alignment))}><Icon/></button>)}
      <i/><button title="自动排列选区" onClick={() => command('arrange')}><Grid2X2/></button>
      <button title="创建分区" onClick={() => addItem('section',bounds(chosen,48),'分区',selected)}><Group/></button>
    </div>}
    {primary?.linkedTo && !primary.variantGroup && selected.length === 1 && !editing && <div data-board-control="" className="dsb-panel dsb-row dsb-variant">
      <button disabled={primary.locked} title="保留当前源码，停止同步" onClick={() => change('解除视口关联', b => { const f = b.frames.find(f => f.id === primary.id); if (f) delete f.linkedTo; })}>解除视口关联</button>
    </div>}
    {primary?.variantGroup && selected.length === 1 && !editing && <div data-board-control="" className="dsb-panel dsb-row dsb-variant">
      <button disabled={primary.adopted || primary.locked} onClick={() => commit('采用方案', p => adoptVariant(p,primary))}>{primary.adopted ? '已采用' : '采用方案'}</button>
      <button disabled={primary.locked} onClick={() => change('移出方案组', b => { const f = b.frames.find(f => f.id === primary.id)!; delete f.variantGroup; delete f.adopted; })}>移出方案组</button>
    </div>}
    {(activities.length > 0 || follow !== 'free') && <select className="dsb-panel dsb-follow" data-board-control="" aria-label="协作光标" value={follow} onChange={e => setFollow(e.target.value)}>
      <option value="free">自由浏览</option><option value="follow">跟随操作</option><option value="silent">静默</option></select>}
    <Navigation nav={nav} objects={objects} selected={selected} command={command}/>
  </div>;
}
