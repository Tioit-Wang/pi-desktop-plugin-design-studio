import { useLayoutEffect, useRef } from 'react'
import { EditorView } from 'codemirror'
import { SourceEditor } from '../../editor'
import type { StudioProps } from '../../model'
import { pref, remember } from '../storage'

// Personal editor position only. CodePane owns draft validation and synchronisation.
export function SourcePane(props: StudioProps) {
  const root = useRef<HTMLDivElement>(null)
  const key = `caret:${props.project.id}:${props.frame?.id}`
  useLayoutEffect(() => {
    const dom = root.current?.querySelector<HTMLElement>('.cm-content')
    const view = dom && EditorView.findFromDOM(dom)
    if (!view) return
    const saved = pref<{ anchor: number; head: number; top: number; id?: string } | null>(key, null)
    if (
      saved &&
      saved.id === props.selection.elementId &&
      [saved.anchor, saved.head].every((i) => Number.isInteger(i) && i >= 0 && i <= view.state.doc.length)
    ) {
      view.dispatch({ selection: { anchor: saved.anchor, head: saved.head } })
      view.scrollDOM.scrollTop = saved.top
    }
    const save = () => {
      const { anchor, head } = view.state.selection.main
      remember(key, { anchor, head, top: view.scrollDOM.scrollTop, id: root.current?.dataset.element })
    }
    window.addEventListener('pagehide', save)
    return () => {
      save()
      window.removeEventListener('pagehide', save)
    }
  }, [key, props.frame?.locked])
  return (
    <div ref={root} data-element={props.selection.elementId} className="ws-source">
      <SourceEditor {...props} />
    </div>
  )
}
