import { engine } from '../prototype/engine'
import { bootstrap, snapshot } from '../prototype/export'
import { mount, playerCSS } from '../prototype/player'
import { PresentationSync, type Cursor, type Presentation } from './sync'
import { revealScrollbars } from '../workspace/shell/scrollbars'

type Bridge = { invoke(channel: 'design.presentation', cursor: Cursor): Promise<Presentation> }
const bridge = (window as Window & { pluginBridge?: Bridge }).pluginBridge
const style = document.createElement('style')
style.textContent = `${playerCSS}
:root{--bg:#edeff5;--panel:white;--border:#dfe2ed;--text:#232836;--muted:#626b81;--accent:#5847d6;--tint:#eeebff;--danger:#ac3b35;color-scheme:light}
@media(prefers-color-scheme:dark){:root{--bg:#16171c;--panel:#21232b;--border:#393c47;--text:#eef0f6;--muted:#b1b7c9;--accent:#beb4ff;--tint:#383355;--danger:#ff9d93;color-scheme:dark}}
html,body,#root{margin:0;height:100%;overflow:hidden;box-sizing:border-box}
body{font:13px/1.5 system-ui,sans-serif;background:var(--panel);color:var(--text)}
html:has(meta[name="pi-plugin-chrome"]:is([content="v2"],[content="v3"])) body{padding-top:var(--pi-plugin-titlebar-height,0px)}
#root{display:flex;flex-direction:column;position:relative}
#root>header{display:flex;align-items:center;gap:12px;padding:8px 14px 2px}
#root strong{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#root [role=status]{font-size:12px;color:var(--muted)}
#root [data-state=paused]{color:var(--accent)}#root [data-state=error]{color:var(--danger)}
#root main{flex:1;min-height:0;background:var(--bg)}
#root .ds-player.dsp-focus{position:absolute}
#root .ds-player header{padding:8px 12px;max-height:45%;overflow:auto}
#root .dsp-stage{background-image:radial-gradient(var(--border) 1px,transparent 1px);background-size:18px 18px}
#root .dsp-focus .dsp-stage{background-image:none}
#root :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
`
document.head.append(style)
window.addEventListener('pagehide', revealScrollbars(document), { once: true })
const root = document.getElementById('root')!
const heading = document.createElement('header'), title = document.createElement('strong')
const status = document.createElement('span'), stage = document.createElement('main')
status.setAttribute('role', 'status')
status.dataset.testid = 'presentation-sync'
title.textContent = '原型演示'
status.textContent = '正在读取演示工程…'
heading.append(title, status)
root.replaceChildren(heading, stage)

let player: ReturnType<typeof mount> | undefined
let timer: number | undefined, closed = false, failed = false
const sync = new PresentationSync(({ project, flowId }, restart) => {
  const next = snapshot(project, flowId)
  if (restart || !player) {
    player?.dispose()
    player = mount(stage, next, engine, bootstrap(), { onPause })
  } else player.update(next)
  title.textContent = project.name
  document.title = `${project.name} · 原型演示`
})

function showStatus() {
  const { project, paused, pending } = sync.status
  status.dataset.state = failed ? 'error' : paused ? 'paused' : 'live'
  const message = failed ? '演示同步中断，正在重试…' :
    paused ? pending ? '已暂停 · 有更新待同步' : '已暂停同步' : '同步中'
  const label = project ? `版本 ${project.revision} · ${message}` : message
  if (status.textContent !== label) status.textContent = label
}

function onPause(paused: boolean) {
  try { sync.setPaused(paused) } catch { failed = true }
  showStatus()
}

async function poll(host: Bridge) {
  try {
    await sync.refresh(cursor => host.invoke('design.presentation', cursor))
    failed = false
  } catch { failed = true }
  if (closed) return
  showStatus()
  timer = window.setTimeout(() => poll(host), failed ? 2000 : document.hidden ? 1200 : 400)
}

window.addEventListener('pagehide', () => {
  closed = true
  clearTimeout(timer)
  sync.dispose()
  player?.dispose()
  player = undefined
}, { once: true })
if (bridge) void poll(bridge)
else status.textContent = '请从 PI-Desktop 设计工坊打开独立演示'
