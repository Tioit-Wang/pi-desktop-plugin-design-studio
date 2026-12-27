import { inspect, slices } from '../exchange/capture'
import { getFrame, type Frame, type Project } from '../model'
import { safeDocument } from '../runtime/html'
import type { Rect } from '../runtime/protocol'

type Capture = {dataUrl:string;source:'live'|'rerender';elementId?:string;width:number;height:number}
type Bridge = {invoke:(method:'view.captureRegion',region:Rect)=>Promise<unknown>}
const wait = (ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
let queue = Promise.resolve(), nextCapture = 0

// Observe the runtime's own viewport measurements. Never send a sync command:
// it would change the user's selection, overlays and possibly scroll position.
type Snapshot = {source:string;id?:string;rect?:Rect;occluded:boolean}
const views = new WeakMap<HTMLIFrameElement,Snapshot>()
if (typeof window !== 'undefined') window.addEventListener('message',event=>{
  const m = event.data
  if (event.origin!=='null' || !event.source || m?.type!=='inspect' || typeof m.channel!=='string' || !/^[\da-f-]{36}$/i.test(m.channel)) return
  const iframe = Array.from(document.querySelectorAll<HTMLIFrameElement>('.dsb-sheet > iframe')).find(f=>f.contentWindow===event.source)
  if (!iframe || iframe.dataset.testid!==`runtime-${m.frameId}` || !iframe.srcdoc.includes(JSON.stringify(m.channel))) return
  views.delete(iframe)
  if (!Array.isArray(m.scroll) || !Array.isArray(m.scroll[0]) || m.scroll[0].length!==3 || m.scroll[0][0]!=='' || !m.scroll[0].slice(1).every(Number.isFinite) || !Array.isArray(m.issues)) return
  // This is getBoundingClientRect *after* document and nested scrolling, not
  // the static inspect() offset. Do not subtract the scroll a second time.
  const r = m.rect
  if (r && ![r.x,r.y,r.width,r.height].every(Number.isFinite)) return
  views.set(iframe,{source:iframe.srcdoc,id:m.elementId,rect:r,occluded:m.issues.some((i:{elementId:string;kind:string})=>i?.elementId===m.elementId && i.kind==='occluded')})
})

function visible(frame:Frame,elementId?:string) {
  if (frame.hidden || document.hidden || document.querySelector('.dsb-follow')) return
  const iframe = Array.from(document.querySelectorAll<HTMLIFrameElement>('.dsb-sheet > iframe')).find(f=>f.dataset.testid===`runtime-${frame.id}`)
  const art = iframe?.closest<HTMLElement>('[data-frame-id]')
  if (!iframe || !art || art.dataset.frameId!==frame.id || art.dataset.editing!=='false' ||
      iframe.clientWidth!==Math.round(frame.width) || iframe.clientHeight!==Math.round(frame.height)) return
  const snap = views.get(iframe)
  if (!snap || snap.source!==iframe.srcdoc || snap.id!==elementId || (elementId && snap.occluded)) return
  const r = elementId ? snap.rect : {x:0,y:0,width:frame.width,height:frame.height}
  if (!r || r.x<0 || r.y<0 || r.x+r.width>frame.width || r.y+r.height>frame.height) return
  const box = iframe.getBoundingClientRect(), sx = box.width/frame.width, sy = box.height/frame.height
  const x = Math.ceil(box.x+r.x*sx), y = Math.ceil(box.y+r.y*sy)
  const width = Math.floor(box.x+(r.x+r.width)*sx)-x, height = Math.floor(box.y+(r.y+r.height)*sy)-y
  if (x<0 || y<0 || width<1 || height<1 || x+width>innerWidth || y+height>innerHeight || width>4096 || height>4096 || width*height>8388608) return
  // Hit tests alone miss pointer-events:none guides and small floating UI.
  for (const node of document.body.querySelectorAll('*')) {
    if (node.contains(iframe)) {
      const style = getComputedStyle(node)
      if (style.opacity!=='1' || style.visibility!=='visible' || style.clipPath!=='none' || style.filter!=='none') return
      continue
    }
    const b = node.getBoundingClientRect()
    if (b.width && b.height && b.left<x+width && b.top<y+height && b.right>x && b.bottom>y) return
  }
  for (const px of [x+.5,x+width/2,x+width-.5]) for (const py of [y+.5,y+height/2,y+height-.5]) {
    const target = document.elementFromPoint(px,py)
    if (target!==iframe && target!==art && target!==iframe.parentElement) return
  }
  return {iframe,snap,r,region:{x,y,width,height}}
}

async function shoot(bridge:Bridge,region:Rect,valid:()=>boolean) {
  if (nextCapture>performance.now()) await wait(nextCapture-performance.now())
  if (!valid()) return
  let value:Partial<Capture>|undefined
  try { value = await bridge.invoke('view.captureRegion',region) as Partial<Capture> }
  finally { nextCapture = performance.now()+260 }
  if (!valid()) return
  if (value?.source!=='live' || value.width!==region.width || value.height!==region.height || typeof value.dataUrl!=='string' || !value.dataUrl.startsWith('data:image/png;base64,')) throw Error('宿主截图无效')
  const img = new Image()
  img.src = value.dataUrl
  await img.decode()
  if (img.naturalWidth!==region.width || img.naturalHeight!==region.height) throw Error('宿主截图尺寸不符')
  return img
}

function paint() {
  return new Promise<void>((resolve,reject)=>{
    const timer = setTimeout(()=>reject(Error('截图区域不可见')),3000)
    requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve()}))
  })
}

async function render(bridge:Bridge,frame:Frame,tokens:Project['tokens'],r:Rect,scale:number,ctx:CanvasRenderingContext2D) {
  // A manual popover sits above editor dialogs without reparenting live frames.
  const stage = document.createElement('div'), iframe = document.createElement('iframe')
  stage.popover = 'manual'
  stage.style.cssText = 'all:initial;display:block;position:fixed;inset:0;overflow:hidden;background:white;isolation:isolate'
  iframe.setAttribute('sandbox','')
  iframe.tabIndex = -1
  iframe.style.cssText = `all:initial;position:absolute;left:0;top:0;pointer-events:none;background:white;transform-origin:0 0;width:${Math.max(frame.width,Math.ceil(r.x+r.width))}px;height:${Math.max(frame.height,Math.ceil(r.y+r.height))}px`
  iframe.srcdoc = safeDocument(frame.html,tokens,false).replace('</head>','<style>*,*::before,*::after{animation-play-state:paused!important;transition:none!important}</style></head>')
  const {width,height} = ctx.canvas
  try {
    await new Promise<void>((resolve,reject)=>{
      const timer = setTimeout(()=>reject(Error('截图页面加载超时')),8000)
      iframe.onload = ()=>{clearTimeout(timer);resolve()}
      stage.append(iframe);(document.querySelector('dialog:modal') ?? document.body).append(stage)
    })
    stage.showPopover()
    const viewport = stage.getBoundingClientRect()
    // Leave rounding room at the far edge. Host checks both CSS and zoomed DIPs.
    const edge = Math.floor(2048/Math.max(1,window.devicePixelRatio))
    const dx = Math.min(edge,Math.floor(viewport.width)-1), dy = Math.min(edge,Math.floor(viewport.height)-1)
    if (dx<1 || dy<1 || Math.ceil(width/dx)*Math.ceil(height/dy)>512) throw Error('截图区域过小，请放大窗口或降低倍率')
    for (let y=0;y<height;y+=dy) for (let x=0;x<width;x+=dx) {
      const region = {x:0,y:0,width:Math.min(dx,width-x),height:Math.min(dy,height-y)}
      iframe.style.transform = `translate(${-x-r.x*scale}px,${-y-r.y*scale}px) scale(${scale})`
      await paint()
      const image = await shoot(bridge,region,()=>!document.hidden && stage.matches(':popover-open') &&
        document.elementFromPoint(0,0)===stage && document.elementFromPoint(region.width-.5,region.height-.5)===stage)
      if (!image) throw Error('截图区域被遮挡或窗口尺寸变化')
      ctx.drawImage(image,x,y)
    }
  } finally { iframe.onload=null;stage.remove() }
}

async function run(project:Project,frame:Frame,scale:number,elementId:string|undefined,live:boolean,crop?:Rect):Promise<Capture> {
  const bridge = (globalThis as {pluginBridge?:Bridge}).pluginBridge
  if (!bridge?.invoke) throw Error('宿主截图不可用')
  if (live) await paint() // let pending scroll/resize reports reach the parent first
  const view = live && !crop ? visible(frame,elementId) : undefined
  if (view) {
    const img = await shoot(bridge,view.region,()=>{
      const now = visible(frame,elementId)
      return now?.iframe===view.iframe && now.snap===view.snap && JSON.stringify(now.region)===JSON.stringify(view.region)
    })
    if (img) return output(view.r,'live',ctx=>ctx.drawImage(img,0,0,ctx.canvas.width,ctx.canvas.height))
  }
  const r = crop ?? (elementId===undefined ? {x:0,y:0,width:frame.width,height:frame.height} : await inspect(frame,project.tokens,elementId))
  return output(r,'rerender',ctx=>render(bridge,frame,project.tokens,r,scale,ctx))

  async function output(rect:Rect,source:Capture['source'],draw:(ctx:CanvasRenderingContext2D)=>void|Promise<void>) {
    const parts = slices(rect.width*scale,rect.height*scale,1)
    if (parts.length!==1) throw Error('截图尺寸超限，请降低倍率或导出局部')
    const {width,height} = parts[0], canvas = document.createElement('canvas')
    canvas.width=width;canvas.height=height
    try {
      const ctx = canvas.getContext('2d')
      if (!ctx) throw Error('无法创建截图画布')
      await draw(ctx)
      const dataUrl = canvas.toDataURL('image/png')
      if (!dataUrl.startsWith('data:image/png;base64,')) throw Error('截图编码失败')
      return {dataUrl,source,width,height,...(elementId ? {elementId} : {})}
    } finally {canvas.width=canvas.height=0}
  }
}

export async function captureProject(project:Project,frameId:string,scale:number,elementId?:string,live=false,crop?:Rect):Promise<Capture> {
  const frame = getFrame(project,frameId)
  if (!frame) throw Error('画布不存在')
  if (![1,2,3,4].includes(scale) && !(live && Number.isFinite(scale) && scale>=.25 && scale<=2)) throw Error('截图倍率无效')
  if (crop && (elementId || ![crop.x,crop.y,crop.width,crop.height].every(Number.isFinite) || crop.x<0 || crop.y<0 || crop.width<1 || crop.height<1 || crop.x+crop.width>frame.width || crop.y+crop.height>frame.height)) throw Error('截图区域无效')
  if (elementId!==undefined && !/^[\w-]{1,256}$/.test(elementId)) throw Error('元素标识无效')
  const task = queue.then(()=>run(project,frame,scale,elementId,live,crop))
  queue = task.then(()=>{},()=>{})
  return task
}
