import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CircleCheck, Crosshair, RefreshCw } from 'lucide-react'
import { moveElement, patchElement } from '../document'
import type { Activity, Frame, StudioProps } from '../model'
import { designDocument } from './html'
import { runtimeSource } from './bridge'
import { autoHeight, liveActivity, readMessage, type Inspection, type Update, type Viewport } from './protocol'

export { safeDocument } from './html'

type Props = StudioProps & {frame:Frame; editing:boolean; scale:number; activity?:Activity}
type Command = {projectId:string;frameId:string;reveal?:string;check?:boolean}
const observations = new Map<string,Inspection>()
const changes = new EventTarget()
const identity = (project:string,frame:string)=>JSON.stringify([project,frame])

function issueCommand(detail:Command) {
  changes.dispatchEvent(new CustomEvent('request',{detail}))
}

export function FrameView(props:Props) {
  const {frame,project,selection,board,activity,scale} = props
  const frameId = frame.id
  const id = identity(project.id,frameId)
  const editing = props.editing && !frame.locked && !frame.hidden && (props.mode==='design' || props.mode==='source')
  const iframe = useRef<HTMLIFrameElement>(null)
  const latest = useRef(props)
  const tokens = JSON.stringify(project.tokens)
  const doc = useMemo(()=>{
    const channel = crypto.randomUUID()
    const nonce = crypto.randomUUID().replaceAll('-','')
    return {channel,frameId,...designDocument(frame.html,JSON.parse(tokens),nonce,runtimeSource(channel,frameId))}
  },[frame.html,frameId,project.id,tokens])
  const ids = selection.frameId===frameId && selection.boardId===board.id ? [...new Set([
    ...(selection.elementIds||[]).filter(i=>i!==selection.elementId),...(selection.elementId?[selection.elementId]:[])
  ])].filter(i=>doc.ids.has(i)).slice(-200) : []
  const selected = ids.at(-1)
  const ready = useRef('')
  const previous = useRef<string|undefined>(undefined)
  const saved = useRef<{id:string;scroll:Viewport}>({id,scroll:[]})
  const sync = useRef<(extra?:Partial<Update>)=>void>(()=>{})
  useLayoutEffect(()=>{
    latest.current = props
    sync.current = (extra={})=>{
      if (ready.current!==doc.channel) return
      const update:Update = {channel:doc.channel,frameId,type:'sync',editing,scale,ids,
        activity:liveActivity(activity,project.id,frameId,Date.now()),...extra}
      iframe.current?.contentWindow?.postMessage(update,'*')
    }
  })
  useLayoutEffect(()=>{
    if (saved.current.id!==id) {saved.current={id,scroll:[]};previous.current=undefined}
    let attempts = 0, timer = 0, enabled = false, width = frame.width
    const request = (event:Event)=>{
      const command = (event as CustomEvent<Command>).detail
      if (command.frameId===frameId && command.projectId===project.id) sync.current({check:command.check,reveal:command.reveal})
    }
    const receive = (event:MessageEvent)=>{
      const p = latest.current
      const editable = p.editing && !p.frame.locked && !p.frame.hidden && (p.mode==='design'||p.mode==='source')
      const msg = readMessage(event,iframe.current?.contentWindow ?? null,doc,editable)
      if (!msg) return
      if (msg.type==='ready') {
        ready.current = doc.channel
        sync.current({restore:saved.current.scroll,check:true,reveal:saved.current.scroll.length?undefined:previous.current})
        return
      }
      if (ready.current!==doc.channel) return
      if (msg.type==='inspect') {
        saved.current = {id,scroll:msg.scroll}
        const {elementId,rect,style,issues} = msg
        const detail:Inspection = {frameId,elementId,rect,style,issues}
        if (JSON.stringify(observations.get(id))!==JSON.stringify(detail)) {
          observations.set(id,detail)
          changes.dispatchEvent(new Event('changed'))
          window.dispatchEvent(new CustomEvent('ds:inspect',{detail}))
        }
        if (enabled!==!!p.frame.autoHeight || width!==p.frame.width) {
          attempts=0;enabled=!!p.frame.autoHeight;width=p.frame.width
        }
        clearTimeout(timer)
        if (enabled && !p.frame.locked) {
          const height = autoHeight(msg.height,p.frame.height,attempts)
          if (height!==undefined) timer = window.setTimeout(()=>{
            const current = latest.current
            if (!current.frame.autoHeight || current.frame.locked || current.frame.height===height || current.frame.width!==width) return
            attempts++
            try {
              current.commit('适应内容高度',draft=>{
                const target = draft.boards.find(b=>b.id===current.board.id)?.frames.find(f=>f.id===frameId)
                if (!target?.autoHeight || target.locked || target.html!==frame.html || target.width!==width) throw Error('画布已变化，无法调整高度')
                target.height=height
              })
            } catch (error) {current.notify(error instanceof Error?error.message:'无法调整画布高度')}
          },100)
        }
        return
      }
      if (msg.type==='select') {
        previous.current = msg.ids.at(-1)
        p.select({boardId:p.board.id,frameId,elementId:previous.current,elementIds:msg.ids.length>1?msg.ids:undefined})
        return
      }
      const label = msg.type==='text' ? '原位编辑文字' : msg.type==='move' ? '调整布局顺序' : msg.style.gap ? '调整布局间距' : msg.style.width||msg.style.height ? '调整元素尺寸' : '移动元素'
      try {
        p.commit(label,draft=>{
          const target = draft.boards.find(b=>b.id===p.board.id)?.frames.find(f=>f.id===frameId)
          if (!target || target.locked || target.html!==frame.html) throw Error('画布已发生变化，请重新选择元素')
          target.html = msg.type==='move' ? moveElement(target.html,msg.id,msg.parentId,msg.beforeId) :
            patchElement(target.html,msg.id,msg.type==='text'?{text:msg.text}:{style:msg.style})
        })
      } catch (error) {p.notify(error instanceof Error?error.message:'无法更新元素')}
    }
    window.addEventListener('message',receive)
    changes.addEventListener('request',request)
    return ()=>{
      ready.current=''
      clearTimeout(timer)
      window.removeEventListener('message',receive)
      changes.removeEventListener('request',request)
      observations.delete(id)
    }
  },[doc,id])
  useLayoutEffect(()=>{
    sync.current({reveal:selected!==previous.current?selected:undefined})
    previous.current = selected
  },[doc,editing,scale,JSON.stringify(ids),activity?.time,activity?.agent,activity?.action,activity?.elementId,activity?.frameId,activity?.projectId])
  useLayoutEffect(()=>{sync.current({check:true})},[frame.autoHeight,frame.width,frame.locked])
  return <iframe ref={iframe} title={frame.name} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={doc.source}
    data-testid={`runtime-${frameId}`} tabIndex={editing?0:-1}
    style={{display:'block',width:'100%',height:'100%',border:0,background:'#fff',pointerEvents:editing?'auto':'none'}} />
}

const kinds = {overflow:'溢出',contrast:'对比度',image:'图片',occluded:'遮挡'}
export function Diagnostics({frame,project,board,selection,select}:StudioProps) {
  const frameId = frame?.id || selection.frameId || ''
  const id = identity(project.id,frameId)
  const [snapshot,setSnapshot] = useState(()=>observations.get(id))
  const [ignored,setIgnored] = useState<Set<string>>(()=>new Set())
  useLayoutEffect(()=>{
    const read = ()=>setSnapshot(observations.get(id))
    read()
    changes.addEventListener('changed',read)
    return ()=>changes.removeEventListener('changed',read)
  },[id,frame?.html])
  const detail = snapshot?.frameId===frameId?snapshot:undefined
  const {rect,style} = detail || {}
  const key = (element:string,kind:string)=>`${id}:${element}:${kind}`
  const list = detail?.issues.filter(i=>!ignored.has(key(i.elementId,i.kind))) || []
  const act = (opts:Partial<Command>)=>issueCommand({projectId:project.id,frameId,...opts})
  if (!frameId) return <div className="muted" style={{padding:16}}>请选择要检查的画布</div>
  return <section data-testid="runtime-diagnostics" className="stack" style={{padding:14,height:'100%',overflow:'auto'}}>
    <div className="row" style={{justifyContent:'space-between'}}><strong>画布检查{detail?` · ${list.length}`:''}</strong>
      <button className="btn row" onClick={()=>act({check:true})}><RefreshCw size={14}/>重新检查</button></div>
    {!detail ? <span className="muted">等待画布渲染…</span> : !list.length ? <div className="row muted"><CircleCheck size={16}/>未发现可见问题</div> : null}
    {list.map(i=><div key={key(i.elementId,i.kind)} style={{borderBottom:'1px solid var(--border)',paddingBottom:10}}>
      <div className="row"><b style={{color:'var(--danger)'}}>{kinds[i.kind]}</b><span className="muted" style={{overflow:'hidden',textOverflow:'ellipsis'}}>{i.elementId}</span></div>
      <div style={{lineHeight:1.6,margin:'5px 0'}}>{i.message}</div>
      <div className="row"><button className="btn row" onClick={()=>{select({boardId:board.id,frameId,elementId:i.elementId});act({reveal:i.elementId})}}><Crosshair size={14}/>定位</button>
        <button className="btn muted" onClick={()=>setIgnored(old=>new Set([...old,key(i.elementId,i.kind)]))}>忽略此项</button></div>
    </div>)}
    {!!ignored.size && <button className="btn" onClick={()=>setIgnored(new Set())}>恢复已忽略的问题</button>}
    {detail?.elementId && <><strong>实测 · {detail.elementId}</strong>
      {rect ? <div style={{padding:10,background:'var(--soft)',borderRadius:6,fontVariantNumeric:'tabular-nums'}}>X {Math.round(rect.x)}　Y {Math.round(rect.y)}　{Math.round(rect.width)} × {Math.round(rect.height)} px</div> : <span className="muted">此元素没有可见边界</span>}
      {style && <details><summary style={{cursor:'pointer'}}>计算样式</summary>{Object.entries(style).map(([name,value])=><div key={name} style={{padding:'5px 0',overflowWrap:'anywhere'}}><span className="muted">{name}：</span>{value}</div>)}</details>}
    </>}
    <small className="muted" style={{lineHeight:1.6}}>坐标相对画布可视区。遮挡检查采样可见中心点；对比度仅检测可确定的纯色背景。</small>
  </section>
}
