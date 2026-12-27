import { useEffect, useState } from 'react'
import { Search, Keyboard, X } from 'lucide-react'
import { bind, bindings, shortcut, type Command } from './operations'
import { remember, pref } from './storage'
import type { Project, Selection } from '../model'

export type Actions = Record<Command, () => void>
const names: Record<Command, string> = {
  save: '保存工程',
  undo: '撤销',
  redo: '重做',
  find: '搜索命令或画布',
  duplicate: '复制为独立画布',
  copy: '复制画布',
  paste: '粘贴画布',
  focus: '专注模式',
  select: '选择',
  hand: '抓手',
  text: '插入文字',
  frame: '绘制画布',
  fit: '适应全部',
  remove: '删除选区',
}
const load = () => ({ ...bindings, ...pref('bindings', {}) })
const keys = Object.keys(names) as Command[]
type Disabled = Partial<Record<Command, boolean>>
export function useCommands(run: Actions, enabled: boolean, disabled: Disabled = {}) {
  useEffect(() => {
    if (!enabled) return
    function key(e: KeyboardEvent) {
      const token = shortcut(
        e,
        !!(e.target as Element)?.closest?.('input,textarea,select,[contenteditable],.cm-editor,dialog'),
      )
      if (!token) return
      const bindings = load(),
        cmd = keys.find((k) => bindings[k] === token)
      if (cmd && !disabled[cmd]) {
        e.preventDefault()
        run[cmd]()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [run, enabled, disabled])
}
export function SearchPanel({
  actions,
  project,
  go,
  close,
  disabled = {},
}: {
  disabled?: Disabled
  actions: Actions
  project: Project
  go: (s: Selection) => void
  close: () => void
}) {
  const [query, setQuery] = useState(''),
    [index, setIndex] = useState(0),
    [editing, setEditing] = useState(false),
    [map, setMap] = useState(load),
    [warning, warn] = useState('')
  const rows = [
    ...project.boards.flatMap((b) =>
      b.frames.map((f) => ({
        name: `${b.name} / ${f.name}`,
        key: f.id,
        disabled: false,
        action: () => go({ boardId: b.id, frameId: f.id }),
      })),
    ),
    ...keys.map((k) => ({ name: names[k], key: map[k], disabled: disabled[k], action: actions[k] })),
  ].filter((r) => (r.name + ' ' + r.key).toLowerCase().includes(query.trim().toLowerCase()))
  function run(i: number) {
    const row = rows[i]
    if (row && !row.disabled) {
      close()
      row.action()
    }
  }
  return (
    <div className="ds-command stack">
      <div className="row">
        <Search size={16} />
        <input
          className="field"
          autoFocus
          placeholder="搜索命令或画布"
          aria-label="搜索命令或画布"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || editing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              run(index)
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const next = Math.max(0, Math.min(rows.length - 1, index + (e.key === 'ArrowUp' ? -1 : 1)))
              setIndex(next)
              document.getElementById('ds-result-' + next)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
        <button className="icon" title="设置快捷键" onClick={() => setEditing(!editing)}>
          <Keyboard />
        </button>
        <button className="icon" aria-label="关闭搜索" onClick={close}>
          <X />
        </button>
      </div>
      <div className="ds-scroll">
        {editing ? (
          <>
            <p>点击右侧输入框，按下新的快捷键。</p>
            {keys.map((cmd) => (
              <label className="row" key={cmd}>
                {names[cmd]}
                <input
                  className="field"
                  readOnly
                  aria-label={names[cmd] + '快捷键'}
                  value={map[cmd]}
                  onKeyDown={(e) => {
                    const token = shortcut(e.nativeEvent, false)
                    if (!token || e.key === 'Tab' || e.key === 'Escape') return
                    e.preventDefault()
                    e.stopPropagation()
                    try {
                      const next = bind(map, cmd, token)
                      setMap(next)
                      remember('bindings', next)
                      warn('')
                    } catch (e) {
                      warn(String(e))
                    }
                  }}
                />
              </label>
            ))}
            <button
              className="btn"
              onClick={() => {
                setMap(bindings)
                remember('bindings', bindings)
                warn('')
              }}
            >
              恢复默认
            </button>
          </>
        ) : (
          rows.map((r, i) => (
            <button
              key={i}
              disabled={r.disabled}
              id={'ds-result-' + i}
              aria-pressed={index === i}
              onClick={() => run(i)}
            >
              {r.name}
              <kbd>{r.key}</kbd>
            </button>
          ))
        )}
        {!editing && !rows.length && <p className="muted">未找到命令或画布</p>}
      </div>
      {warning && <div role="alert">{warning}</div>}
    </div>
  )
}
