import type {Shape, Signal, engine} from './engine'

/** Runs only inside the opaque-origin iframe. Nothing here has access to the editor. */
export function bridge(channel:string, frame:string, rules:ReturnType<typeof engine>) {
  const send=(signal:Signal)=>parent.postMessage({channel,frame,signal},'*')
  const rows=new WeakMap<Element,unknown>()
  const source=new WeakMap<Element,Element>()
  const dynamic=new Map<Text,string>()
  const all=(root:ParentNode,selector:string)=>Array.from(root.querySelectorAll<HTMLElement>(selector))
  const display=(v:unknown)=>v==null?'':typeof v==='object'?JSON.stringify(v):String(v)
  function render(data:Record<string,unknown>) {
    // A repeat container's children are one row. Clone nodes, never interpolate into HTML or attributes.
    for(const node of all(document,'[data-ds-repeat]')) {
      if(node.parentElement?.closest('[data-ds-repeat]')) continue
      if(!source.has(node)) source.set(node,node.cloneNode(true) as Element)
      const items=rules.lookup(data,node.dataset.dsRepeat!)
      node.replaceChildren()
      if(Array.isArray(items)) for(const item of items.slice(0,500)) {
        const template=source.get(node)!.cloneNode(true) as Element
        for(const el of Array.from(template.children)) rows.set(el,item)
        node.append(...Array.from(template.childNodes))
      }
    }
    function scope(node:Element) {
      for(let n:Element|null=node;n;n=n.parentElement) if(rows.has(n)) return {...data,item:rows.get(n)}
      return data
    }
    for(const node of all(document,'[data-ds-if],[data-ds-bind]')) {
      const ctx=scope(node), {dsIf,dsBind}=node.dataset
      if(dsIf) node.hidden=!rules.condition(ctx,dsIf)
      if(!dsBind) continue
      const v=rules.lookup(ctx,dsBind)
      if(node instanceof HTMLInputElement && node.type==='checkbox') node.checked=Boolean(v)
      else if(node instanceof HTMLInputElement || node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement) {
        if(node.value!==display(v) && node.type!=='file') node.value=display(v)
      } else if(!node.matches('script,style')) node.textContent=display(v)
    }
    for(const text of dynamic.keys()) if(!text.isConnected) dynamic.delete(text)
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
    for(let n=walker.nextNode();n;n=walker.nextNode()) {
      const text=n as Text, el=text.parentElement!
      if(el.closest('script,style,textarea,[data-ds-bind]')) continue
      if(!dynamic.has(text) && text.data.includes('{{')) dynamic.set(text,text.data)
      const raw=dynamic.get(text)
      if(raw) text.data=raw.replace(/\{\{\s*([\w.-]+)\s*\}\}/g,(_,key)=>display(rules.lookup(scope(el),key)))
    }
  }
  function shapes() {
    const out:Record<string,Shape>=Object.create(null)
    for(const el of all(document,'[data-ds-id]').slice(0,200)) {
      const {x,y,width,height}=el.getBoundingClientRect()
      if(width && height) out[el.dataset.dsId!]={x,y,width,height}
    }
    return out
  }
  let handlers:{trigger:string;elementId?:string}[]=[]
  window.addEventListener('message',e=>{
    const msg=e.data
    if(e.source!==parent || !msg || msg.channel!==channel || msg.frame!==frame) return
    if(msg.scroll) all(document,'[data-ds-id]').find(n=>n.dataset.dsId===msg.scroll)?.scrollIntoView({behavior:'smooth'})
    if(msg.context) render(msg.context)
    if(msg.handlers) {
      handlers=msg.handlers
      requestAnimationFrame(()=>send({trigger:'configured',ids:[]}))
    }
    if(msg.smart && msg.duration>0) {
      let matched=false
      for(const el of all(document,'[data-ds-id]').slice(0,200)) {
        const id=el.dataset.dsId!, old=Object.hasOwn(msg.smart,id)?msg.smart[id]:undefined
        const transform=rules.match(old,el.getBoundingClientRect())
        if(!transform) continue
        matched=true
        el.animate([{transformOrigin:'0 0',transform},
          {transformOrigin:'0 0',transform:getComputedStyle(el).transform}],{duration:msg.duration,easing:'ease-out'})
      }
      if(!matched) document.body.animate([{opacity:0},{opacity:1}],{duration:msg.duration})
    }
  })
  let down=0, ignoreClick=false, pending=0
  function handle(e:Event) {
    const target=e.target
    if(!(target instanceof Element) || !e.isTrusted) return
    const chain=e.composedPath().filter((n):n is HTMLElement=>n instanceof Element && n.hasAttribute('data-ds-id'))
    const ids=chain.map(n=>n.dataset.dsId!)
    const has=(trigger:string)=>handlers.some(h=>h.trigger===trigger && (!h.elementId || ids.includes(h.elementId)))
    let trigger=e.type
    if(e instanceof PointerEvent && e.type==='pointerdown') {down=e.clientX;ignoreClick=false;trigger='press'}
    if(e instanceof PointerEvent && e.type==='pointerup') {
      const dx=e.clientX-down, swipe=dx>0?'swipeRight':'swipeLeft'
      if(Math.abs(dx)>45 && has(swipe)){trigger=swipe;ignoreClick=true}else trigger='release'
    }
    if(e.type==='pointerover' || e.type==='pointerout') {
      trigger=e.type==='pointerover'?'hover':'leave'
      const other=(e as PointerEvent).relatedTarget
      const owner=chain.find(n=>handlers.some(h=>h.trigger===trigger && h.elementId===n.dataset.dsId))
      if(other instanceof Node && (owner??document.documentElement).contains(other)) return
    }
    if(e.type==='keydown') trigger='key'
    const control=target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement||target instanceof HTMLSelectElement
    const binding=control && trigger==='input'?target.dataset.dsBind:undefined
    if(e.type==='click' && ignoreClick){ignoreClick=false;return}
    if(!has(trigger) && !binding && !(e instanceof KeyboardEvent && e.key==='Escape')) return
    const value=control?(target instanceof HTMLInputElement && target.type==='checkbox'?target.checked:target.value):undefined
    let item:unknown
    for(let n:Element|null=target;n;n=n.parentElement) if(rows.has(n)){item=rows.get(n);break}
    const signal:Signal={trigger,ids,value,binding,item,key:e instanceof KeyboardEvent?e.key:undefined}
    // Native handlers run first. A cancelled event belongs to the page, not the prototype.
    if(e.defaultPrevented) return
    if(trigger==='submit') e.preventDefault()
    if(trigger==='click' || trigger==='dblclick') clearTimeout(pending)
    const emit=()=>send({...signal,shapes:trigger==='input'?undefined:shapes()})
    if(trigger==='click' && has('dblclick')) pending=window.setTimeout(emit,300)
    else emit()
  }
  function init() {
    for(const t of ['click','dblclick','pointerover','pointerout','pointerdown','pointerup','keydown','input','change','submit']) window.addEventListener(t,handle)
    send({trigger:'ready',ids:[]})
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true})
  else init()
}
