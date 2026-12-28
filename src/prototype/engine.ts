import type {Flow, Link} from '../model'

export interface Screen {
  id:string; name:string; width:number; height:number; state?:string
  pages:Record<string, {safe:string; authorized?:string; channel:string}>
}
export interface Snapshot {
  id:string; screens:Screen[]; flows:Flow[]; data:Record<string,unknown>; links:Link[]; flowId?:string
}
export interface Shape { x:number; y:number; width:number; height:number }
export interface Signal {
  trigger:string; ids:string[]; value?:string|boolean; binding?:string; key?:string; item?:unknown
  shapes?:Record<string,Shape>
}

// This factory and the player are also embedded verbatim in the offline file. No imports at runtime.
export function engine(project:Snapshot) {
  const triggers = {click:'单击',dblclick:'双击',hover:'悬停',leave:'移出',press:'按下',release:'松开',
    swipeLeft:'左滑',swipeRight:'右滑',input:'输入',change:'更改',submit:'提交',key:'按键',delay:'延时',load:'进入页面'}
  const actions = {navigate:'跳转画布',back:'返回',overlay:'打开浮层',close:'关闭浮层',scroll:'滚动到元素',
    state:'切换页面状态',set:'更新模拟数据',toggle:'切换布尔值',restart:'重新开始'}
  const transitions = {none:'即时',fade:'淡入',slide:'从右推入',left:'从左推入',up:'向上滑入',down:'向下滑入',zoom:'缩放',smart:'智能动画'}
  const devices:Record<string,[string,number,number,number,number]> = {
    frame:['画布原寸',0,0,0,0], phone:['手机',390,844,47,34], android:['Android',412,915,24,24],
    tablet:['平板',820,1180,24,20], desktop:['桌面',1440,900,0,0]}
  const screen = (id?:string) => project.screens.find(f=>f.id===id)
  const flow = (id?:string) => project.flows.find(f=>f.id===id) ?? project.flows[0]
  function viewport(device:string, landscape:boolean, f:Pick<Screen,'width'|'height'>, safe:boolean) {
    const [,w,h,top,bottom] = Object.hasOwn(devices,device)?devices[device]:devices.frame
    const pair = [w||f.width,h||f.height]
    if (landscape) pair.reverse()
    const [width,height] = pair
    const inset = safe ? (landscape?[0,top,bottom,top]:[top,0,bottom,0]) : [0,0,0,0]
    return {width,height,inset}
  }
  function options(link:Link) {
    const raw = link.value || ''
    if(raw.startsWith('{')) try {
      const o = JSON.parse(raw)
      if(typeof o.when==='string' && typeof o.value==='string') return {when:o.when,value:o.value}
    } catch { /* plain text */ }
    return {when:'',value:raw}
  }
  function validPath(path:string) {
    return path.length<=256 && path.split('.').every(k=>/^[\w-]+$/.test(k) && !['__proto__','constructor','prototype'].includes(k))
  }
  function lookup(obj:unknown,path:string):unknown {
    if (!validPath(path)) return
    for(const k of path.split('.')) {
      if(!obj || typeof obj!=='object' || !Object.hasOwn(obj,k)) return
      obj=(obj as Record<string,unknown>)[k]
    }
    return obj
  }
  function literal(text:string,context:Record<string,unknown>):unknown {
    const value=text.trim()
    if(value.startsWith('$')) return lookup(context,value.slice(1))
    try { return JSON.parse(value) } catch { return value }
  }
  function condition(context:Record<string,unknown>,expr:string) {
    if(!expr.trim()) return true
    const trimmed=/^(!?)trimmed\(([\w.-]+)\)$/.exec(expr.trim())
    if(trimmed) {
      if(!validPath(trimmed[2])) return false
      const value=lookup(context,trimmed[2])
      const present=typeof value==='string' && value.trim().length>0
      return trimmed[1] ? !present : present
    }
    const m=/^(!?)([\w.-]+)\s*(?:(==|!=|>=|<=|>|<)\s*(.+))?$/.exec(expr.trim())
    if(!m || !validPath(m[2])) return false
    const a=lookup(context,m[2]), b=literal(m[4]||'',context)
    let result=Boolean(a)
    switch(m[3]) {
      case '==': result=a===b; break
      case '!=': result=a!==b; break
      case '>': result=Number(a)>Number(b); break
      case '<': result=Number(a)<Number(b); break
      case '>=': result=Number(a)>=Number(b); break
      case '<=': result=Number(a)<=Number(b); break
    }
    return m[1]?!result:result
  }
  function start(id?:string) {
    const active=flow(id), first=screen(active?.start) ?? project.screens[0]
    const data:Record<string,unknown>=structuredClone({...project.data,...active?.data})
    const pages=new Map<string,Record<string,unknown>>()
    const states=new Map(project.screens.map(f=>[f.id,f.state && Object.hasOwn(f.pages,f.state)?f.state:'']))
    const history:string[]=[], overlays:string[]=[]
    let base=first?.id||''
    const current=()=>overlays.at(-1)??base
    function context(id=current()):Record<string,unknown> {
      if(!pages.has(id)) {
        const seed=lookup(data,`pages.${id}`)
        pages.set(id,seed && typeof seed==='object' && !Array.isArray(seed)?structuredClone(seed as Record<string,unknown>):{})
      }
      return {...data,page:pages.get(id),state:states.get(id)||''}
    }
    function set(path:string,value:unknown) {
      if(!validPath(path) || ['page','state','pages'].includes(path.split('.')[0]) && !path.startsWith('page.')) return false
      if(value && typeof value==='object') try {if(JSON.stringify(value).length>1048576) return false} catch {return false}
      const keys=path.split('.')
      let target=data
      if(keys[0]==='page'){keys.shift();context();target=pages.get(current())!}
      const last=keys.pop()!
      for(const key of keys) {
        if(!Object.hasOwn(target,key)) target[key]={}
        const next=target[key]
        if(!next || typeof next!=='object' || Array.isArray(next)) return false
        target=next as Record<string,unknown>
      }
      target[last]=structuredClone(value)
      return true
    }
    function apply(link:Link,event:Signal) {
      const from=current(), {value,when}=options(link)
      const ctx={...context(),input:event.value,item:event.item}
      if(link.from!==from || !condition(ctx,when)) return false
      switch(link.action) {
        case 'navigate':
          if(!screen(link.to)) return false
          if(link.to!==base) history.push(base)
          if(history.length>256) history.shift()
          overlays.length=0; base=link.to; break
        case 'overlay':
          if(!screen(link.to) || overlays.includes(link.to) || overlays.length>=8 || link.to===base) return false
          overlays.push(link.to); break
        case 'back':
          if(overlays.length) overlays.pop()
          else if(history.length) base=history.pop()!
          else return false
          break
        case 'close': if(!overlays.pop()) return false; break
        case 'state':
          if(value && !Object.hasOwn(screen(from)?.pages??{},value)) return false
          states.set(from,value); break
        case 'toggle': return set(value,!lookup(ctx,value))
        case 'set': {
          const parts=/^([\w.-]+)\s*(\+=|-=|=)\s*([\s\S]*)$/.exec(value.trim())
          if(!parts) return false
          const [,path,op,raw]=parts, old=lookup(ctx,path), next=literal(raw,ctx)
          if(op==='=') return set(path,next)
          if(op==='+=' && Array.isArray(old)) return old.length<1000 && set(path,[...old,next])
          const n=Number(old??0)+(op==='-='?-1:1)*Number(next)
          return Number.isFinite(n) && set(path,n)
        }
        case 'scroll': return !!link.targetElement
        case 'restart': break
        default:return false
      }
      return true
    }
    // Closest element wins over a frame handler. Run data actions first, at most one visual action.
    function dispatch(event:Signal, timerId?:string) {
      const from=current(), links=project.links.filter(l=>l.from===from && l.trigger===event.trigger &&
        (!timerId||l.id===timerId) && (l.trigger!=='key'||!l.targetElement||l.targetElement===event.key))
      const owner=[...event.ids,''].find(id=>links.some(l=>(l.elementId||'')===id))
      const found=links.filter(l=>(l.elementId||'')===owner)
      let changed=!!event.binding && event.trigger==='input' && set(event.binding,event.value)
      const isData=(l:Link)=>l.action==='set'||l.action==='toggle'
      for(const l of found.filter(isData)) changed=apply(l,event)||changed
      const visual=found.find(l=>!isData(l)&&apply(l,event))
      return {changed,visual}
    }
    return {active,context,states,history,overlays,current,layers:()=>[base,...overlays],dispatch,apply}
  }
  function match(old:Shape|undefined,rect:Shape) {
    if(!old || !rect.width || !rect.height || !old.width || !old.height) return
    const dx=old.x-rect.x,dy=old.y-rect.y
    if([dx,dy,old.width-rect.width,old.height-rect.height].every(d=>Math.abs(d)<0.5)) return
    return `translate(${dx}px,${dy}px) scale(${old.width/rect.width},${old.height/rect.height})`
  }
  return {start,screen,options,lookup,condition,triggers,actions,transitions,devices,viewport,match}
}
