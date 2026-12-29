import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import {
  ArrowUpRight,
  Clipboard,
  CodeXml,
  Copy,
  CopyPlus,
  Download,
  FilePlus2,
  Focus,
  Frame as FrameIcon,
  Hand,
  History,
  House,
  Images,
  Layers3,
  LayoutGrid,
  Link2,
  MessageSquare,
  Monitor,
  MousePointer2,
  Palette,
  PanelLeft,
  PanelRight,
  PenTool,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Shapes,
  SquareDashed,
  StickyNote,
  SunMoon,
  Trash2,
  Type,
  Undo2,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import { getFrame, makeBoard, type Project, type Selection, type StudioProps } from '../../model'
import { BoardStage } from '../../board'
import { Draw } from './Draw'
import { SourcePane } from './SourcePane'
import { Inspector, Layers } from '../../editor'
import { ComponentsPanel, SystemPanel } from '../../components'
import { AssetsPanel, TemplatesPanel, StylesPanel } from '../../resources'
import { Player, PrototypePanel } from '../../prototype'
import { Diagnostics } from '../../runtime'
import { ExportPanel, ImportPanel } from '../../exchange'
import { Home } from '../home'
import { HistoryPanel } from '../history'
import { ReferenceMenu } from '../references'
import { present } from '../session'
import { bridge, host, pref, remember } from '../storage'
import type { StudioController } from '../controller'
import { addFrame, addElement, removeSelection, type Creation } from '../operations'
import { SearchPanel, useCommands, type Actions } from '../commands'
import { revealScrollbars } from './scrollbars'
import './scrollbars.css'
import './shell.css'

const modes = [
  ['design', '设计', PenTool],
  ['prototype', '原型', Workflow],
  ['source', '源码', CodeXml],
  ['preview', '预览', Play],
] as const
const tools = [
  ['select', '选择', MousePointer2],
  ['hand', '抓手', Hand],
  ['frame', '绘制画布', FrameIcon],
  ['section', '分区', SquareDashed],
  ['note', '便签', StickyNote],
  ['text', '画板文字', Type],
  ['arrow', '箭头', ArrowUpRight],
  ['comment', '批注', MessageSquare],
  ['image', '参考图', Images],
  ['palette', '色板', Palette],
] as const
const elements = {
  text: ['文字', '<p style="font:16px/1.6 system-ui;margin:12px 0">双击编辑文字</p>'],
  heading: ['标题', '<h2 style="font:600 24px/1.4 system-ui">欢迎登录</h2>'],
  input: [
    '输入框',
    '<input aria-label="账号" placeholder="邮箱或手机号" style="box-sizing:border-box;padding:12px;width:100%;border-radius:8px;border:1px solid #cbd0df">',
  ],
  password: [
    '密码框',
    '<input type="password" aria-label="密码" placeholder="请输入密码" style="box-sizing:border-box;padding:12px;width:100%;border-radius:8px;border:1px solid #cbd0df">',
  ],
  button: [
    '按钮',
    '<button type="button" style="padding:12px 24px;border:none;border-radius:8px;background:var(--primary,#5847d6);color:white">登录</button>',
  ],
  box: [
    '容器',
    '<div style="display:flex;gap:12px;padding:16px;min-height:92px;border:1px solid #cbd0df;border-radius:12px"></div>',
  ],
  rect: ['矩形', '<div style="width:144px;height:96px;background:#a69aec;border-radius:12px"></div>'],
  circle: ['圆形', '<div style="width:96px;height:96px;background:#40857d;border-radius:50%"></div>'],
  line: ['分隔线', '<hr style="border:0;border-top:1px solid #cbd0df">'],
}
const boardAction = (detail: string) => window.dispatchEvent(new CustomEvent('ds:board', { detail }))
function Icon({
  icon: Glyph,
  name,
  run,
  id,
  disabled,
  active,
}: {
  icon: LucideIcon
  name: string
  run: () => void
  id?: string
  disabled?: boolean
  active?: boolean
}) {
  return (
    <button
      className="icon"
      aria-pressed={active}
      disabled={disabled}
      data-testid={id}
      aria-label={name}
      title={name}
      onClick={run}
    >
      <Glyph size={16} />
    </button>
  )
}
function Modal({
  name,
  children,
  close,
  large = false,
}: {
  name: string
  children: ReactNode
  close: () => void
  large?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={name}
      className={'ws-modal' + (large ? ' ws-large' : '')}
      onCancel={close}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        if (
          e.target === ref.current &&
          (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        )
          close()
      }}
    >
      {children}
    </dialog>
  )
}
type Clip = { project: Project; frameId: string }
type Panel = 'layers' | 'resources' | 'assets' | 'inspector' | ''
export function Studio({ controller: c }: { controller: StudioController }) {
  useStore(c.store, (s) => s.version)
  useEffect(() => revealScrollbars(document), [])
  const [theme, setTheme] = useState(() => pref<string>('theme', 'auto')),
    [importing, showImport] = useState(false),
    [clip, copy] = useState<Clip>()
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)'),
      update = () => setDark(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  const [base, setBase] = useState('system'),
    [detached, detach] = useState(false)
  useEffect(() => {
    if (!bridge) return
    let changed = false
    const stopTheme = bridge.on('appearance:changed', (v) => {
      changed = true
      setBase(v?.base)
    })
    const stopDock = bridge.on('view:placement', (v) => detach(v?.placement === 'detached'))
    void host<{ base: string }>('app.getAppearance')
      .then((v) => {
        if (!changed) setBase(v.base)
      })
      .catch(() => {})
    return () => {
      changed = true
      stopTheme()
      stopDock()
    }
  }, [])
  const cycle = () => {
    const next = theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto'
    setTheme(next)
    remember('theme', next)
    c.notify(
      '工作台外观 · ' +
        (next === 'auto' ? (bridge ? '跟随宿主' : '跟随系统') : next === 'light' ? '浅色' : '深色'),
    )
  }
  return (
    <div
      className="ws-root"
      data-theme={
        theme === 'auto' ? (base === 'dark' || base === 'light' ? base : dark ? 'dark' : 'light') : theme
      }
    >
      {!c.ready ? (
        <div className="ws-loading" role="status">
          正在读取本地工程…
        </div>
      ) : c.current ? (
        <Workspace key={c.active} c={c} clip={clip} copy={copy} theme={cycle} detached={detached} />
      ) : (
        <Home
          projects={c.projects}
          create={c.create}
          open={c.open}
          pick={c.pick}
          notify={c.notify}
          theme={cycle}
          importFile={() => showImport(true)}
          forget={c.forget}
          rename={(id, name) =>
            c.mutate(id, '重命名项目', (p) => {
              p.name = name
            })
          }
          archive={(id, archived) => {
            if (
              c.mutate(id, archived ? '归档工程' : '恢复工程', (p) => {
                p.archived = archived
              }) &&
              archived
            )
              c.close(id)
          }}
        />
      )}
      {importing && (
        <Modal name="导入项目" close={() => showImport(false)}>
          <ImportPanel onOpen={c.create} notify={c.notify} onClose={() => showImport(false)} />
        </Modal>
      )}
      {c.message && (
        <div className="ws-toast" role="status">
          {c.message}
        </div>
      )}
    </div>
  )
}
function Workspace({
  c,
  clip,
  copy,
  theme,
  detached,
}: {
  detached: boolean
  c: StudioController
  clip?: Clip
  copy: (v: Clip) => void
  theme: () => void
}) {
  const d = c.current!,
    { project, selection, mode } = d,
    board = project.boards.find((b) => b.id === selection.boardId)!,
    frame = getFrame(project, selection.frameId)
  const [tool, setTool] = useState('select'),
    [modal, open] = useState(''),
    [focus, setFocus] = useState(false),
    [panel, show] = useState<Panel>(''),
    [resource, tab] = useState('组件'),
    [diagnose, check] = useState(false)
  const [cacheEpoch, setCacheEpoch] = useState(0)
  const [left, toggleLeft] = useState(() => pref('left', true)),
    [right, toggleRight] = useState(() => pref('right', true)),
    [narrow, resize] = useState(() => innerWidth < 1000)
  const [menu, context] = useState<{ x: number; y: number }>()
  const close = () => open(''),
    isLeft = !focus && (narrow ? panel === 'layers' : left),
    isRight = !focus && (narrow ? panel === 'inspector' : right)
  const drawer = panel === 'resources' || panel === 'assets'
  function toggle(p: Panel) {
    setFocus(false)
    if (!narrow && (p === 'layers' || p === 'inspector')) {
      show('')
      const isLayers = p === 'layers',
        next = !(isLayers ? left : right)
      if (!drawer || next) {
        ;(isLayers ? toggleLeft : toggleRight)(next)
        remember(isLayers ? 'left' : 'right', next)
      }
    } else show(panel === p ? '' : p)
  }
  function go(s: Selection) {
    c.select(s)
    show('')
    requestAnimationFrame(() => boardAction('locate'))
  }
  function create(kind: Creation, source?: Clip) {
    let frameId = ''
    let skipped = 0
    if (
      c.mutate(
        project.id,
        '新增画布 · ' +
          { blank: '空白', copy: '副本', static: '静态', linked: '关联视口', variant: '方案' }[kind],
        (p) => {
          frameId = addFrame(p, selection, kind, source, count => { skipped = count })
        },
      )
    ) {
      go({ boardId: board.id, frameId })
      if (skipped) c.notify(`已粘贴画布，未复制 ${skipped} 条指向原工程其他画布的交互`)
    }
  }
  function insert(html: string) {
    let elementId: string | undefined
    if (
      c.mutate(project.id, '插入元素', (p) => {
        elementId = addElement(p, selection, html)
      })
    )
      c.select({ boardId: board.id, frameId: frame?.id, elementId })
  }
  const props: StudioProps = {
    project,
    selection,
    board,
    frame,
    mode,
    insert,
    commit: c.commit,
    select: c.select,
    notify: c.notify,
    setMode: (m) => {
      show('')
      check(false)
      setTool('select')
      c.setMode(m)
    },
    reference: (role) => window.dispatchEvent(new CustomEvent('ds:reference', { detail: role })),
  }
  const actions: Actions = {
    save: () =>
      void c
        .save()
        .then(() => c.notify(d.temporary ? '演示数据仅在本次打开期间保留' : '工程已保存'))
        .catch(c.fail),
    undo: () => c.undo(),
    redo: () => c.undo(true),
    find: () => open('search'),
    duplicate: () => create('copy'),
    copy: () => {
      if (frame) {
        copy({ project, frameId: frame.id })
        c.notify(`已复制「${frame.name}」，可切换工程粘贴`)
      }
    },
    paste: () => {
      if (clip) create('copy', clip)
    },
    focus: () => {
      show('')
      setFocus(!focus)
    },
    select: () => setTool('select'),
    hand: () => setTool('hand'),
    frame: () => setTool('frame'),
    fit: () => boardAction('fit'),
    text: () => insert(elements.text[1]),
    remove: () => c.commit('删除选区', (p) => removeSelection(p, selection)),
  }
  const disabled = {
    undo: !d.undo.length,
    redo: !d.redo.length,
    copy: !frame,
    paste: !clip,
    duplicate: !frame,
    text: !frame || frame.locked,
    remove:
      (!frame && !selection.itemId) ||
      frame?.locked ||
      board.items.find((i) => i.id === selection.itemId)?.locked,
  }
  useCommands(actions, !modal && mode !== 'preview', disabled)
  useEffect(() => {
    const change = () => resize(innerWidth < 1000)
    window.addEventListener('resize', change)
    return () => window.removeEventListener('resize', change)
  }, [])
  useEffect(() => {
    show('')
  }, [narrow])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        e.isComposing ||
        modal ||
        (e.target as Element)?.closest?.('input,textarea,select,[contenteditable],.cm-editor,dialog')
      )
        return
      if (menu || panel || tool !== 'select' || focus) {
        e.preventDefault()
        e.stopPropagation()
        if (menu) context(undefined)
        else if (panel) show('')
        else if (tool !== 'select') setTool('select')
        else setFocus(false)
      }
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  })
  useLayoutEffect(() => {
    document
      .querySelector('.ws-tab[aria-current=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [])
  if (mode === 'preview')
    return (
      <Player
        {...props}
        onPresent={() => {
          try {
            void Promise.resolve(present(project)).catch(c.fail)
          } catch (e) {
            c.fail(e)
          }
        }}
      />
    )
  return (
    <div className="ws-editor">
      <header className="ws-top">
        <Icon name="项目首页" id="home" icon={House} run={() => c.open('')} />
        <nav aria-label="工程标签" className="ws-tabs">
          {c.tabs.map((id) => {
            const p = c.projects.find((p) => p.id === id)
            return (
              p && (
                <div className="ws-tab" key={id} aria-current={id === c.active}>
                  <button title={p.name} onClick={() => c.open(id)}>
                    {p.name}
                  </button>
                  <Icon icon={X} name={'关闭 ' + p.name} run={() => c.close(id)} />
                </div>
              )
            )
          })}
        </nav>
        <small className="ws-save" title={d.failed}>
          {d.failed ? '保存失败' : d.pending ? '保存中…' : d.temporary ? '演示数据' : '已保存'}
        </small>
        <Icon icon={Save} id="save" name="保存工程" run={actions.save} />
        <Icon icon={History} id="history" name="版本历史" run={() => open('history')} />
        <Icon icon={Search} name="搜索命令或画布" run={actions.find} />
        <Icon icon={SunMoon} name="切换工作台主题" run={theme} />
        {bridge && (
          <Icon
            icon={Monitor}
            name={detached ? '停靠回工作面板' : '移出为独立窗口'}
            run={() =>
              void bridge!
                .invoke('view.setPlacement', { placement: detached ? 'docked' : 'detached' })
                .catch(c.fail)
            }
          />
        )}
        <ReferenceMenu controller={c} />
        <button aria-label="导出" className="btn primary" data-testid="export" onClick={() => open('export')}>
          <Download size={15} />
          <span>导出</span>
        </button>
      </header>
      <div className="ws-bar">
        <div className="row">
          {(
            [
              ['layers', '图层', Layers3],
              ['resources', '资源', Shapes],
              ['assets', '素材', Images],
            ] as const
          ).map(([id, name, Glyph]) => (
            <button
              key={id}
              title={name}
              aria-label={name}
              data-testid={id}
              aria-pressed={id === 'layers' ? isLeft && !drawer : panel === id}
              onClick={() => toggle(id)}
            >
              <Glyph size={16} />
              <span>{name}</span>
            </button>
          ))}
        </div>
        <nav aria-label="编辑模式">
          {modes.map(([id, name, Glyph]) => (
            <button
              key={id}
              aria-label={name}
              title={name}
              data-testid={'mode-' + id}
              aria-pressed={mode === id}
              onClick={() => props.setMode(id)}
            >
              <Glyph size={15} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="row">
          <Icon name="撤销" id="undo" icon={Undo2} disabled={disabled.undo} run={actions.undo} />
          <Icon name="重做" id="redo" icon={Redo2} disabled={disabled.redo} run={actions.redo} />
          <Icon name="专注模式" icon={Focus} active={focus} run={actions.focus} />
          <Icon name="属性面板" icon={PanelRight} active={isRight} run={() => toggle('inspector')} />
        </div>
      </div>
      <div className="ws-body">
        {isLeft && !drawer && (
          <aside className="ws-side ws-left">
            <div className="ws-head">
              <select
                aria-label="当前画板"
                className="field"
                value={board.id}
                onChange={(e) => c.select({ boardId: e.target.value })}
              >
                {project.boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <Icon
                icon={Plus}
                name="添加画板"
                run={() => {
                  const next = makeBoard('画板 ' + (project.boards.length + 1))
                  if (c.mutate(project.id, '添加画板', (p) => p.boards.push(next)))
                    c.select({ boardId: next.id })
                }}
              />
              <Icon icon={PanelLeft} name="收起图层" run={() => toggle('layers')} />
            </div>
            <div className="ws-head">
              <strong>画布</strong>
              <Icon id="new-frame" name="新建画布" icon={FilePlus2} run={() => create('blank')} />
              <Icon
                id="duplicate-frame"
                name="独立副本"
                icon={Copy}
                disabled={!frame}
                run={actions.duplicate}
              />
              <Icon
                id="variant-frame"
                name="复制方案"
                icon={CopyPlus}
                disabled={!frame}
                run={() => create('variant')}
              />
              <Icon
                id="linked-frame"
                name="关联视口"
                icon={Link2}
                disabled={!frame}
                run={() => create('linked')}
              />
              <Icon
                id="static-copy"
                name="生成静态副本"
                icon={LayoutGrid}
                disabled={!frame}
                run={() => create('static')}
              />
            </div>
            <Layers {...props} />
          </aside>
        )}
        {drawer && (
          <aside className="ws-side ws-drawer">
            <div className="ws-head">
              {panel === 'resources' ? (
                ['组件', '设计系统', '模板', '风格'].map((t) => (
                  <button key={t} aria-pressed={resource === t} onClick={() => tab(t)}>
                    {t}
                  </button>
                ))
              ) : (
                <strong>素材库</strong>
              )}
              <Icon icon={X} name="关闭抽屉" run={() => show('')} />
            </div>
            {panel === 'assets' ? (
              <AssetsPanel {...props} />
            ) : resource === '组件' ? (
              <ComponentsPanel {...props} />
            ) : resource === '模板' ? (
              <TemplatesPanel {...props} onCreate={c.create} />
            ) : resource === '风格' ? (
              <StylesPanel {...props} />
            ) : (
              <SystemPanel {...props} />
            )}
          </aside>
        )}
        <main className={'ws-center' + (mode === 'source' ? ' ws-split' : '')}>
          <div
            className="ws-stage"
            onContextMenu={(e) => {
              if ((e.target as Element).closest('input,textarea,[contenteditable],[data-board-control]'))
                return
              e.preventDefault()
              const id = (e.target as Element)
                .closest('[data-testid^="frame-"]')
                ?.getAttribute('data-testid')
                ?.slice(6)
              if (id && id !== frame?.id) c.select({ boardId: board.id, frameId: id })
              context({ x: e.clientX, y: e.clientY })
            }}
          >
            {frame && tool.startsWith('draw-') && (
              <Draw
                key={frame.id}
                frame={frame}
                kind={tool.slice(5)}
                cancel={() => setTool('select')}
                finish={(html) => {
                  insert(html)
                  setTool('select')
                }}
              />
            )}
            <BoardStage
              {...props}
              cacheEpoch={cacheEpoch}
              tool={tool.startsWith('draw-') ? 'select' : tool}
              setTool={setTool}
              activities={c.activities}
            />
            {mode === 'design' && (
              <div className="ws-float" role="group" aria-label="绘制工具">
                {tools.map(([id, name, icon]) => (
                  <Icon
                    key={id}
                    id={'tool-' + id}
                    icon={icon}
                    name={name}
                    active={tool === id}
                    run={() => setTool(id)}
                  />
                ))}
                <i />
                <Icon icon={Type} id="add-text" name="插入文字" run={actions.text} disabled={disabled.text} />
                <Icon
                  icon={Plus}
                  id="add-element"
                  name="插入元素"
                  disabled={disabled.text}
                  run={() => open('insert')}
                />
              </div>
            )}
          </div>
          {mode === 'source' && <SourcePane key={frame?.id} {...props} />}
        </main>
        {isRight && (
          <aside className="ws-side ws-right">
            <div className="ws-head">
              <button aria-pressed={!diagnose} onClick={() => check(false)}>
                {mode === 'prototype' ? '交互' : '属性'}
              </button>
              <button data-testid="diagnostics" aria-pressed={diagnose} onClick={() => check(true)}>
                检查
              </button>
              <Icon name="删除选区" icon={Trash2} disabled={disabled.remove} run={actions.remove} />
              <Icon name="收起属性" icon={PanelRight} run={() => toggle('inspector')} />
            </div>
            {diagnose ? (
              <Diagnostics {...props} />
            ) : mode === 'prototype' ? (
              <PrototypePanel {...props} />
            ) : (
              <Inspector {...props} />
            )}
          </aside>
        )}
      </div>
      {menu && (
        <div
          className="ws-mask"
          onMouseDown={() => context(undefined)}
          onContextMenu={(e) => {
            e.preventDefault()
            context(undefined)
          }}
        >
          <div
            className="ws-menu"
            style={{
              left: Math.max(4, Math.min(menu.x, innerWidth - 204)),
              top: Math.max(4, Math.min(menu.y, innerHeight - 232)),
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {(
              [
                ['copy', '复制画布', Copy],
                ['paste', '粘贴画布', Clipboard],
                ['duplicate', '独立副本', CopyPlus],
                ['remove', '删除选区', Trash2],
                ['fit', '适应全部', Focus],
                ['find', '搜索命令', Search],
              ] as const
            ).map(([cmd, name, G]) => (
              <button
                key={cmd}
                disabled={cmd in disabled && disabled[cmd as keyof typeof disabled]}
                onClick={() => {
                  context(undefined)
                  actions[cmd]()
                }}
              >
                <G size={15} />
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      {modal === 'search' && (
        <Modal name="搜索" close={close}>
          <SearchPanel project={project} actions={actions} go={go} close={close} disabled={disabled} />
        </Modal>
      )}
      {modal === 'insert' && (
        <Modal name="插入元素" close={close}>
          <div className="ws-head">
            <strong>插入元素</strong>
            <Icon name="取消插入" icon={X} run={close} />
          </div>
          <div className="ws-elements">
            {Object.entries(elements).map(([key, [name, html]]) => (
              <button
                className="btn"
                key={key}
                data-testid={'insert-' + key}
                onClick={() => {
                  close()
                  insert(html)
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="row">
            {['rect', 'circle'].map((kind, i) => (
              <button
                key={kind}
                className="btn"
                onClick={() => {
                  close()
                  setTool('draw-' + kind)
                  boardAction('locate')
                }}
              >
                拖绘{i ? '椭圆' : '矩形'}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === 'history' && (
        <Modal name="版本历史" large close={close}>
          <HistoryPanel
            {...props}
            controller={c}
            entries={d.entries}
            baseline={d.baseline}
            snapshot={c.snapshot}
            setBaseline={c.baseline}
            undoSpecific={(entry) => c.undo(false, entry)}
            onClose={close}
          />
          <div className="row ws-clean">
            <button className="btn" onClick={() => setCacheEpoch(n => n + 1)}>
              清理离屏画布缓存
            </button>
            <button className="btn" onClick={c.cleanup}>清理过期操作</button>
          </div>
        </Modal>
      )}
      {modal === 'export' && (
        <Modal name="导出工程" close={close}>
          <ExportPanel {...props} baseline={d.baseline} onClose={close} />
        </Modal>
      )}
    </div>
  )
}
