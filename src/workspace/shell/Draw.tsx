import { useState, type PointerEvent } from 'react'
import type { Frame } from '../../model'

type Point = { x: number; y: number }
function box(a: Point, b: Point) {
  return {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}
export function Draw({
  frame,
  kind,
  finish,
  cancel,
}: {
  frame: Frame
  kind: string
  finish: (html: string) => void
  cancel: () => void
}) {
  const [start, setStart] = useState<Point>(),
    [end, setEnd] = useState<Point>()
  function point(e: PointerEvent) {
    const rect = e.currentTarget.parentElement
      ?.querySelector<HTMLElement>('.dsb-frame[data-level="Active"] iframe')
      ?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return
    return {
      x: Math.round(Math.max(0, Math.min(frame.width, ((e.clientX - rect.left) * frame.width) / rect.width))),
      y: Math.round(
        Math.max(0, Math.min(frame.height, ((e.clientY - rect.top) * frame.height) / rect.height)),
      ),
    }
  }
  const pos = (e: PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const [origin, setOrigin] = useState<Point>()
  return (
    <div
      className="ws-draw"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const p = point(e)
        if (!p || p.x <= 0 || p.x >= frame.width || p.y <= 0 || p.y >= frame.height) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setOrigin(pos(e))
        setStart(p)
      }}
      onPointerMove={(e) => {
        if (start) setEnd(pos(e))
      }}
      onPointerCancel={cancel}
      onPointerUp={(e) => {
        const p = point(e)
        if (!start || !p) return
        const { left, top, width, height } = box(start, p)
        const css = `position:absolute;box-sizing:border-box;left:${left}px;top:${top}px;width:${Math.max(8, width)}px;height:${Math.max(8, height)}px;${kind === 'circle' ? 'border-radius:50%;' : ''}background:#9384ed`
        finish(`<div style="${css}"></div>`)
      }}
    >
      {origin && end && <i style={{ ...box(origin, end), borderRadius: kind === 'circle' ? '50%' : 0 }} />}
      <span>在所选画布内拖动绘制 · Esc 取消</span>
    </div>
  )
}
