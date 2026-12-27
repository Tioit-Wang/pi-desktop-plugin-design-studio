import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { clampZoom, fit, wheelView, type Guide, type Rect, type Size, type View } from './geometry';

type Settings = { grid: boolean; guides: boolean; snap: boolean; minimap: boolean; lines: Guide[] };
const defaults: Settings = { grid: true, guides: false, snap: true, minimap: false, lines: [] };
function restore(key: string): { view?: View; size?: Size; settings: Settings } {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    const { view: v, size, settings } = data;
    if ([v.x, v.y, v.zoom, size.width, size.height].every(Number.isFinite) && v.zoom === clampZoom(v.zoom))
      return { view: v, size, settings: { ...defaults, ...settings, lines: Array.isArray(settings?.lines) ? settings.lines.filter((g: Guide) => g && ['x', 'y'].includes(g.axis) && Number.isFinite(g.value)) : [] } };
  } catch { /* Privacy mode / stale preferences. */ }
  return { settings: defaults };
}
export function useViewport(root: RefObject<HTMLDivElement | null>, key: string, objects: Rect[], interrupt: () => void) {
  const [initial] = useState(() => restore(key));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [settings, setSettings] = useState(initial.settings);
  const [view, setView] = useState<View>(initial.view ?? { x: 0, y: 0, zoom: 1 });
  const camera = useRef(view), history = useRef<View[]>([]), raf = useRef(0);
  // A dock can finish expanding after the first measurement. Never override a saved or manually moved camera.
  const autoFit = useRef(!initial.view);
  const scene = useRef(objects);
  scene.current = objects;
  const wheelTime = useRef(-Infinity);
  const remember = useCallback(() => {
    const last = history.current.at(-1), v = camera.current;
    if (last && last.x === v.x && last.y === v.y && last.zoom === v.zoom) return;
    history.current = [...history.current.slice(-39), v];
  }, []);
  const update = useCallback((next: View, save = false) => {
    autoFit.current = false;
    if (save) remember();
    camera.current = next;
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setView(camera.current); });
  }, [remember]);
  const previous = () => {
    // Back ends a wheel gesture even when the next wheel input comes within 250ms.
    wheelTime.current = -Infinity;
    let v = history.current.pop();
    while (v && v === camera.current) v = history.current.pop();
    if (v) update(v);
  };
  const persisted = useRef({ size, settings });
  persisted.current = { size, settings };
  const persist = useCallback(() => {
    if (!persisted.current.size.width) return;
    try { localStorage.setItem(key, JSON.stringify({ ...persisted.current, view: camera.current })); } catch { /* optional */ }
  }, [key]);
  useEffect(() => {
    const timer = window.setTimeout(persist, 220);
    return () => clearTimeout(timer);
  }, [size, view, settings, persist]);
  useLayoutEffect(() => {
    const node = root.current!;
    let last = initial.size;
    function measure() {
      const next = { width: node.clientWidth, height: node.clientHeight };
      if (!next.width || !next.height) return;
      const v = camera.current;
      const adjusted = last && !autoFit.current
        ? { ...v, x: v.x + (next.width - last.width) / 2, y: v.y + (next.height - last.height) / 2 }
        : fit(scene.current, next);
      camera.current = adjusted; setView(adjusted); setSize(next); last = next;
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    function wheel(e: WheelEvent) {
      if ((e.target as Element).closest('[data-board-control]')) return;
      e.preventDefault(); interrupt();
      if (e.timeStamp - wheelTime.current > 250) remember();
      wheelTime.current = e.timeStamp;
      const r = node.getBoundingClientRect();
      update(wheelView(camera.current, { x: e.clientX - r.x, y: e.clientY - r.y }, e, r.height));
    }
    node.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pagehide', persist);
    return () => {
      observer.disconnect(); node.removeEventListener('wheel', wheel); window.removeEventListener('pagehide', persist);
      cancelAnimationFrame(raf.current); raf.current = 0; persist();
    };
    // BoardStage keys this component by project and board; changing content must not refit.
  }, [key]);
  return { size, view, settings, setSettings, camera, update, previous, remember };
}
