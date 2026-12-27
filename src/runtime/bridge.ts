import { checkLayout } from './checks'
import type {Issue, Outgoing, Update, Viewport} from './protocol'

// Runs only in srcdoc. Browser pointer coordinates are already in iframe CSS pixels,
// independent of board zoom, scroll position, or the monitor's devicePixelRatio.
function install(channel:string, frameId:string, check:typeof checkLayout) {
  const send = (data:Outgoing)=>parent.postMessage({...data,channel,frameId},'*')
  const key = (node:Element)=>node.getAttribute('data-ds-id')!
  const nodes = Array.from(document.querySelectorAll('[data-ds-id]'))
  const byId = new Map(nodes.map(n=>[key(n),n]))
  const locked = (n:Element)=>!!n.closest('[data-ds-locked=""],[data-ds-locked="true"],[data-ds-locked="1"]')
  const visible = (n:Element)=>n.checkVisibility({opacityProperty:true, visibilityProperty:true}) && !n.closest('[hidden]')
  const layout = (n:Element)=>/flex|grid/.test(getComputedStyle(n).display)
  const host = document.createElement('ds-guides')
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;overflow:hidden!important;display:block!important;contain:strict!important'
  document.documentElement.append(host)
  const overlay = host.attachShadow({mode:'open'})
  let ids:string[] = [], editing = false, unit = 1, activity:Update['activity'], lastTime = 0, expire = 0
  let issues:Issue[] = [], raf = 0, checking = false, last = '', debounce = 0, synced = false
  let input:HTMLElement|undefined, original = '', hover:Element|undefined
  const scrolls = new Set<Element>()
  const styleKeys = `display position box-sizing width height min-width max-width min-height max-height top right bottom left z-index
    margin margin-top margin-right margin-bottom margin-left padding padding-top padding-right padding-bottom padding-left
    border border-radius border-width border-style border-color background-color background-image color opacity box-shadow
    font-family font-size font-weight font-style line-height letter-spacing text-align text-decoration white-space
    overflow overflow-x overflow-y flex flex-direction flex-wrap align-items justify-content gap row-gap column-gap
    grid-template-columns grid-template-rows grid-column grid-row transform cursor visibility`.split(/\s+/)

  function guide(css:string, label?:string) {
    const div = document.createElement('div')
    div.style.cssText = `position:absolute;box-sizing:border-box;pointer-events:none;font:500 ${11*unit}px/1.45 system-ui;white-space:nowrap;${css}`
    if (label) div.textContent = label
    overlay.append(div)
    return div
  }
  function box(r:DOMRect, color:string) {
    return guide(`left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;outline:${unit*1.5}px solid ${color}`)
  }
  function handle(name:string, x:number, y:number, cursor:string, color='#5961ed') {
    const side = 9*unit
    const el = guide(`left:${x-side/2}px;top:${y-side/2}px;width:${side}px;height:${side}px;cursor:${cursor};pointer-events:auto;background:white;border:${1.5*unit}px solid ${color};border-radius:${unit*2}px`)
    el.dataset.dsHandle = name
    el.title = name === 'gap' ? '调整布局间距' : '调整尺寸 · 按 Shift 等比缩放'
  }
  function paint() {
    overlay.replaceChildren()
    if (editing && hover && !drag && !input && !ids.includes(key(hover))) box(hover.getBoundingClientRect(),'#7385ff99')
    for (const id of ids) {
      const n = byId.get(id)
      if (!n || !visible(n)) continue
      const r = n.getBoundingClientRect()
      if (!r.width && !r.height) continue
      box(r,'#5961ed').dataset.dsSelection = id
      if (id !== ids.at(-1) || input || !editing || locked(n)) continue
      const {left:l, right:t, top:y, bottom:b, width:w, height:h} = r
      const label = `${Math.round(w)} × ${Math.round(h)}`
      guide(`left:${Math.max(0,Math.min(l,innerWidth-88*unit))}px;top:${b+22*unit<innerHeight?b+6*unit:y-23*unit}px;background:#4d55de;color:white;border-radius:${4*unit}px;padding:0 ${5*unit}px`,label)
      if (!(n instanceof HTMLElement)) continue
      handle('nw',l,y,'nwse-resize');handle('ne',t,y,'nesw-resize');handle('se',t,b,'nwse-resize');handle('sw',l,b,'nesw-resize')
      if (w>28*unit) {handle('n',l+w/2,y,'ns-resize');handle('s',l+w/2,b,'ns-resize')}
      if (h>28*unit) {handle('w',l,y+h/2,'ew-resize');handle('e',t,y+h/2,'ew-resize')}
      if (layout(n) && n.children.length>=2) {
        const a = n.children[0].getBoundingClientRect(), c = n.children[1].getBoundingClientRect()
        const row = Math.abs(c.x-a.x)>Math.abs(c.y-a.y)
        handle('gap',row?(a.right+c.left)/2:a.left+a.width/2,row?a.top+a.height/2:(a.bottom+c.top)/2,row?'ew-resize':'ns-resize','#da5798')
      }
    }
    if (drag?.drop) box(drag.drop.getBoundingClientRect(),'#0ca381')
    if (!activity || Date.now()-activity.time >= 6000) return
    const n = activity.elementId ? byId.get(activity.elementId) : document.documentElement
    if (!n || !visible(n)) return
    const r = n.getBoundingClientRect()
    const color = `hsl(${[...activity.agent].reduce((s,c)=>(s*31+c.charCodeAt(0))%360,220)} 65% 42%)`
    if (activity.elementId) box(r,color)
    const x = activity.elementId ? r.x+Math.min(14,r.width/2) : 8, y = activity.elementId ? r.y+Math.min(14,r.height/2) : 8
    guide(`left:${x}px;top:${y}px;width:${16*unit}px;height:${20*unit}px;clip-path:polygon(0 0,100% 62%,49% 65%,25% 100%);background:${color}`).dataset.dsCursor = activity.agent
    guide(`left:${x+unit*12}px;top:${y+unit*16}px;border-radius:${unit*5}px;padding:${2*unit}px ${6*unit}px;color:white;background:${color}`,`${activity.agent} · ${activity.action}`)
  }
  function refresh(full=false) {
    checking ||= full
    if (raf) return
    raf = requestAnimationFrame(()=>{
      raf = 0
      paint()
      if (!synced || drag?.active || input) return
      if (checking) {issues = check(nodes); checking = false}
      const n = byId.get(ids.at(-1) || '')
      const r = n && visible(n) ? n.getBoundingClientRect() : undefined
      const css = n && getComputedStyle(n)
      const body = document.body
      const bottom = body.getBoundingClientRect().bottom + scrollY + (parseFloat(getComputedStyle(body).marginBottom)||0)
      const height = Math.max(bottom,document.documentElement.scrollHeight>innerHeight ? document.documentElement.scrollHeight : 0)
      const scroll:Viewport = [['',scrollX,scrollY]]
      for (const el of scrolls) if (scroll.length<128 && (el.scrollTop || el.scrollLeft)) scroll.push([key(el),el.scrollLeft,el.scrollTop])
      const message:Outgoing = {type:'inspect',elementId:n ? key(n) : undefined,issues,height,scroll,
        rect:r ? {x:r.x,y:r.y,width:r.width,height:r.height} : undefined,
        style:css ? Object.fromEntries(styleKeys.map(k=>[k,css.getPropertyValue(k).slice(0,2048)])) : undefined}
      const signature = JSON.stringify(message)
      if (signature!==last) {send(message);last=signature}
    })
  }
  function select(next:string[]) {
    ids = next.slice(-200)
    send({type:'select',ids})
    refresh()
  }
  function finish(save:boolean) {
    if (!input) return
    const n = input
    input = undefined
    // innerText can apply CSS text-transform or collapse existing whitespace.
    const text = n.textContent ?? ''
    n.removeAttribute('contenteditable')
    n.textContent = original
    getSelection()?.removeAllRanges()
    if (save && text !== original) send({type:'text',id:key(n),text})
    refresh()
  }
  function hit(e:MouseEvent) {
    const stack = document.elementsFromPoint(e.clientX,e.clientY).filter(n=>n.hasAttribute('data-ds-id') && !locked(n) && visible(n))
    if (!stack.length) return
    if (e.altKey) {
      const i = stack.findIndex(n=>key(n)===ids.at(-1))
      return stack[(i+1)%stack.length]
    }
    const group = stack[0].closest('[data-ds-group][data-ds-id]')
    return group && !e.ctrlKey && !e.metaKey ? group : stack[0]
  }
  document.addEventListener('dblclick', e=>{
    if (!editing || input || e.target===host) return
    const n = hit(e)
    if (!(n instanceof HTMLElement) || n.children.length || !n.textContent?.trim() || n.matches('input,textarea,select,option,style,script')) return
    e.preventDefault()
    select([key(n)])
    input = n
    original = n.textContent
    n.contentEditable = 'plaintext-only'
    n.focus({preventScroll:true})
    getSelection()?.selectAllChildren(n)
    n.addEventListener('blur',()=>{if (input===n) finish(true)},{once:true})
  },true)
  document.addEventListener('keydown',e=>{
    if (!editing || e.isComposing) return
    if (input) {
      if (e.key==='Escape' || (e.key==='Enter' && !e.shiftKey)) {e.preventDefault();finish(e.key==='Enter')}
      return
    }
    if (e.key==='Escape') {
      if (drag) {end(false);return}
      const p = byId.get(ids.at(-1)||'')?.parentElement?.closest('[data-ds-id]')
      select(p && !locked(p) ? [key(p)] : [])
    }
  },true)
  for (const type of ['dragstart','submit','drop','click','auxclick']) document.addEventListener(type,e=>{if (!input || type!=='click') e.preventDefault()},true)

  function start(n:HTMLElement,e:PointerEvent,handle:string) {
    const c = getComputedStyle(n), r = n.getBoundingClientRect(), p = n.parentElement
    const value = (s:string)=>parseFloat(s)||0
    const parentRect = p?.getBoundingClientRect()
    const sx = p && parentRect && p.offsetWidth ? parentRect.width/p.offsetWidth || 1 : 1
    const sy = p && parentRect && p.offsetHeight ? parentRect.height/p.offsetHeight || 1 : 1
    const horizontal = n.children.length>1 && Math.abs(n.children[1].getBoundingClientRect().x-n.children[0].getBoundingClientRect().x) > Math.abs(n.children[1].getBoundingClientRect().y-n.children[0].getBoundingClientRect().y)
    return {n,handle,p,sx,sy,x:e.clientX,y:e.clientY,pointer:e.pointerId,active:false,css:n.style.cssText,
      width:value(c.width)||r.width/sx,height:value(c.height)||r.height/sy,left:value(c.left),top:value(c.top),
      gap:value(horizontal?c.columnGap:c.rowGap),horizontal,position:c.position,display:c.display,
      flow:!!p && layout(p) && !['absolute','fixed'].includes(c.position),
      patch:{} as Record<string,string>,drop:undefined as Element|undefined,before:undefined as string|undefined}
  }
  let drag:ReturnType<typeof start>|undefined
  document.addEventListener('pointerdown',e=>{
    if (!editing || e.button!==0 || !e.isPrimary) return
    if (input && input.contains(e.target as Node)) return
    finish(true)
    const origin = e.composedPath()[0]
    const handle = origin instanceof HTMLElement && origin.getRootNode()===overlay ? origin.dataset.dsHandle || '' : ''
    const n = handle ? byId.get(ids.at(-1)||'') : hit(e)
    if (!n || locked(n)) {if (!e.shiftKey) select([]);return}
    e.preventDefault()
    const id = key(n)
    if (!handle) select(e.shiftKey ? ids.includes(id) ? ids.filter(v=>v!==id) : [...ids,id] : [id])
    if (n instanceof HTMLElement && (!e.shiftKey || handle)) drag = start(n,e,handle)
  },true)
  const px = (v:number)=>`${Math.round(v*100)/100}px`
  document.addEventListener('pointermove',e=>{
    if (!editing || input) return
    const d = drag
    if (!d) {
      const target = hit(e)
      if (target !== hover) {hover=target;refresh()}
      return
    }
    if (d.pointer!==e.pointerId || (!d.active && Math.hypot(e.clientX-d.x,e.clientY-d.y)<3*unit)) return
    if (!d.active) {d.n.setPointerCapture(e.pointerId);d.active=true}
    const dx = (e.clientX-d.x)/d.sx, dy = (e.clientY-d.y)/d.sy, h = d.handle
    const patch:Record<string,string> = {}
    const shift = (x:number,y:number)=>{
      if (d.position==='static') patch.position = 'relative'
      if (x) patch.left = px(d.left+x)
      if (y) patch.top = px(d.top+y)
    }
    d.n.style.cssText = d.css
    d.drop = undefined
    d.before = undefined
    if (h==='gap') patch.gap = px(Math.max(0,d.gap+(d.horizontal?dx:dy)))
    else if (h) {
      const w = Math.max(1,d.width + (h.includes('w')?-dx:dx)), v = Math.max(1,d.height+(h.includes('n')?-dy:dy))
      const height = e.shiftKey && h.length===2 ? Math.max(1,w*d.height/Math.max(d.width,1)) : v
      if (/[ew]/.test(h)) patch.width = px(w)
      if (/[ns]/.test(h)) patch.height = px(height)
      if (d.display==='inline') patch.display = 'inline-block'
      if (d.flow) patch['flex-shrink']='0'
      if (h.includes('w') || h.includes('n')) shift(h.includes('w')?d.width-w:0,h.includes('n')?d.height-height:0)
    } else {
      const dest = document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.hasAttribute('data-ds-id') && !d.n.contains(el) && !locked(el) && layout(el))
      if (dest && (d.flow || dest!==d.p || e.altKey)) {
        const css = getComputedStyle(dest), row = css.display.includes('grid') || css.flexDirection.startsWith('row')
        const reverse = css.display.includes('flex') && css.flexDirection.endsWith('reverse')
        d.drop = dest
        const before = Array.from(dest.children).find(el=>{
          if (el===d.n || !key(el) || !visible(el)) return false
          const r = el.getBoundingClientRect()
          if (css.display.includes('grid') && (e.clientY<r.top || e.clientY>r.bottom)) return e.clientY<r.top
          return (row ? e.clientX<r.x+r.width/2 : e.clientY<r.y+r.height/2)!==reverse
        })
        d.before = before ? key(before) : undefined
        d.n.style.setProperty('translate',`${px(dx)} ${px(dy)}`)
        d.n.style.setProperty('opacity','.65')
      } else shift(dx,dy)
    }
    d.patch = patch
    for (const [k,v] of Object.entries(patch)) d.n.style.setProperty(k,v)
    refresh()
  },true)
  function end(commit:boolean) {
    const d = drag
    drag = undefined
    if (!d?.active) return
    d.n.style.cssText = d.css
    if (commit && editing) {
      if (d.drop) send({type:'move',id:key(d.n),parentId:key(d.drop),beforeId:d.before})
      else if (Object.keys(d.patch).length) send({type:'geometry',id:key(d.n),style:d.patch})
    }
    refresh()
  }
  document.addEventListener('pointerup',e=>{if (drag?.pointer===e.pointerId) end(true)},true)
  document.addEventListener('pointercancel',()=>end(false),true)
  document.addEventListener('pointerleave',()=>{hover=undefined;refresh()})
  addEventListener('blur',()=>{end(false);finish(true)})
  addEventListener('scroll',e=>{
    if (e.target instanceof Element && key(e.target)) scrolls.add(e.target)
    refresh()
    clearTimeout(debounce);debounce=window.setTimeout(()=>refresh(true),120)
  },true)
  const observer = new ResizeObserver(()=>refresh(true))
  observer.observe(document.body)
  addEventListener('resize',()=>refresh(true))
  addEventListener('load',()=>refresh(true),true)
  document.fonts.ready.then(()=>refresh(true))
  addEventListener('message',e=>{
    const data:Update = e.data
    if (e.source!==parent || !data || data.type!=='sync' || data.channel!==channel || data.frameId!==frameId ||
        !Array.isArray(data.ids) || data.ids.length>200 || !data.ids.every(id=>byId.has(id)) || typeof data.editing!=='boolean' || !Number.isFinite(data.scale) ||
        (data.check!==undefined && typeof data.check!=='boolean') || (data.reveal!==undefined && typeof data.reveal!=='string') ||
        (data.restore!==undefined && (!Array.isArray(data.restore) || data.restore.length>128 || !data.restore.every(s=>Array.isArray(s) && s.length===3 && typeof s[0]==='string' && Number.isFinite(s[1]) && Number.isFinite(s[2]))))) return
    synced = true
    ids = data.ids
    editing = data.editing
    unit = 1/Math.max(.1, data.scale)
    if (!editing) {end(false);finish(false);hover=undefined}
    if (!data.activity || (Number.isFinite(data.activity.time) && data.activity.time>=lastTime && typeof data.activity.agent==='string' && typeof data.activity.action==='string')) {
      activity = data.activity
      clearTimeout(expire)
      if (activity) {lastTime=activity.time;expire=window.setTimeout(()=>refresh(),Math.max(0,6001+lastTime-Date.now()))}
    }
    if (Array.isArray(data.restore)) for (const [id,x,y] of data.restore) {
      if (id) byId.get(id)?.scrollTo({left:x,top:y,behavior:'instant'})
      else window.scrollTo({left:x,top:y,behavior:'instant'})
    }
    if (data.reveal) byId.get(data.reveal)?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    if (data.check) last = ''
    refresh(data.check || !!data.restore)
  })
  send({type:'ready'})
}

export function runtimeSource(channel:string, frameId:string) {
  // esbuild's keepNames dev transform can wrap local functions in __name().
  const args = [channel,frameId].map(s=>JSON.stringify(s).replaceAll('<','\\u003c')).join(',')
  return `(()=>{const __name=f=>f;addEventListener('DOMContentLoaded',()=>(${install.toString()})(${args},${checkLayout.toString()}),{once:true})})()`
}
