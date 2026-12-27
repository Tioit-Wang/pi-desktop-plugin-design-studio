import {memo,useEffect,useMemo,useRef,useState,type MouseEvent} from 'react'
import {ArrowDown,ArrowUp,Box,ChevronDown,ChevronRight,Eye,EyeOff,Frame as FrameIcon,Group,Image,Layers3,Lock,MousePointer2,Search,Type,Ungroup,Unlock,X} from 'lucide-react'
import {getFrame,uid,type Frame,type StudioProps} from '../model'
import {listElements,moveElement,patchElement} from '../document'
import {ancestors,container,groupSource,isGroup,isHidden,isLocked,moveBefore,selectedRoots,ungroupSource,visibility,type LayerNode} from './logic'
import {Icon,Pick} from './controls'

export const itemNames={section:'分区',note:'便签',text:'文字',image:'图片',arrow:'箭头',comment:'评论',palette:'色板'}
export const layerName=(n:LayerNode)=>n.attrs['data-ds-name']||n.name||n.text||n.tag
const symbol=(n:LayerNode)=>isGroup(n)?<Group/>:/^(h[1-6]|label|span|p|a|strong|em)$/.test(n.tag)?<Type/>:/^(img|svg|picture)$/.test(n.tag)?<Image/>:n.tag==='button'?<MousePointer2/>:<Box/>
const many=(e:MouseEvent)=>e.ctrlKey||e.metaKey||e.shiftKey
function toggle(ids:string[],id:string) {return ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]}
function LockButton({locked,run}:{locked?:boolean;run:()=>void}) {
  return <Icon title={locked?'解锁':'锁定'} active={!!locked} run={run}>{locked?<Lock/>:<Unlock/>}</Icon>
}
function EyeButton({hidden,run}:{hidden?:boolean;run:()=>void}) {
  return <Icon title={hidden?'显示':'隐藏'} active={!!hidden} run={run}>{hidden?<EyeOff/>:<Eye/>}</Icon>
}
function Branch({frame:f,studio:p,query}:{frame:Frame;studio:StudioProps;query:string}) {
  const {selection:s,select,commit,notify}=p
  const active=s.frameId===f.id,frameIds=s.frameIds??(s.frameId?[s.frameId]:[])
  const [open,expand]=useState(active),[collapsed,fold]=useState<string[]>([])
  const rows=useRef<HTMLDivElement>(null)
  const nodes=useMemo(()=>open||active||query?listElements(f.html):[],[f.html,open,active,!!query])
  const path=useMemo(()=>ancestors(nodes,active?s.elementId:undefined),[nodes,s.elementId,active])
  const chosen=active?selectedRoots(nodes,s.elementIds?.length?s.elementIds:s.elementId?[s.elementId]:[]):[]
  const ids=chosen.map(n=>n.id),first=chosen[0]
  const parents=new Set(nodes.map(n=>n.parentId))
  const frozen=new Set<string>(),matched=query?new Set<string>():undefined
  for(const n of nodes) {
    if(n.readOnlyReason||isLocked(n)||(n.parentId&&frozen.has(n.parentId))) frozen.add(n.id)
    if(matched&&`${layerName(n)} ${n.tag} ${n.id} ${n.text} ${n.attrs.class||''}`.toLowerCase().includes(query)) matched.add(n.id)
  }
  if(matched) for(let i=nodes.length-1;i>=0;i--) {
    const n=nodes[i];if(n.parentId&&matched.has(n.id)) matched.add(n.parentId)
  }
  useEffect(()=>{if(active){expand(true);fold(old=>old.filter(id=>!path.slice(0,-1).some(n=>n.id===id)))}},[active,s.elementId])
  useEffect(()=>{if(active&&open&&s.elementId) rows.current?.querySelector('[data-primary="true"]')?.scrollIntoView({block:'nearest'})},[s.elementId,active,open,collapsed])
  const pick=(id?:string,selected?:string[])=>select({boardId:s.boardId,frameId:f.id,elementId:id,elementIds:selected&&selected.length>1?selected:undefined})
  const locked=(n:LayerNode)=>f.locked||frozen.has(n.id)
  const blocked=chosen.some(locked)
  const update=(label:string,html:string)=>{
    if(f.locked) throw Error('画布已锁定')
    commit(label,d=>{const frame=getFrame(d,f.id)!;if(frame.html!==f.html) throw Error('画布已更新，请重新操作');frame.html=html})
  }
  const run=(fn:()=>void)=>{try{fn()}catch(e){notify((e as Error).message)}}
  const move=(n:LayerNode,target:LayerNode,into=false,after=false)=>run(()=>{
    if(locked(n)||locked(target)) throw Error('请先解锁图层')
    if(n===target||ancestors(nodes,target.id).includes(n)) throw Error('不能移入自身或后代')
    if(into&&!container(target)) throw Error('该元素不能包含子图层')
    const html=into?moveElement(f.html,n.id,target.id):moveBefore(f.html,n,after?target.end:target.start)
    update(into?'移动到新父级':'重排图层',html);pick(n.id)
  })
  const siblings=first?nodes.filter(n=>n.parentId===first.parentId):[],idx=siblings.indexOf(first)
  const group=()=>run(()=>{
    if(!first||blocked) return
    if(chosen.length===1&&isGroup(first)) {
      const children=nodes.filter(n=>n.parentId===first.id).map(n=>n.id)
      update('取消编组',ungroupSource(f.html,first));pick(children[0]||first.parentId,children)
    } else {
      const id=uid('group');update('编组图层',groupSource(f.html,nodes,ids,id));pick(id)
    }
  })
  function key(e:React.KeyboardEvent) {
    if(!active||!first||e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement) return
    if(e.key==='Escape'||e.key==='ArrowLeft') {e.stopPropagation();e.preventDefault();pick(first.parentId)}
    if(e.key==='ArrowRight') {const child=nodes.find(n=>n.parentId===first.id);if(child) pick(child.id)}
    if((e.metaKey||e.ctrlKey)&&e.key==='g') {e.preventDefault();group()}
  }
  if(query&&!matched?.size&&!f.name.toLowerCase().includes(query)) return null
  let skipDepth=Infinity
  return <div ref={rows} onKeyDown={key} className="de-branch">
    <div className="de-layer de-frame" data-active={frameIds.includes(f.id)&&(!active||!first)} data-hidden={!!f.hidden}>
      <Icon title={open?'收起画布':'展开画布'} run={()=>expand(!open)}>{open?<ChevronDown/>:<ChevronRight/>}</Icon>
      <button className="de-name" data-testid={`layer-frame-${f.id}`} title={f.name} onClick={e=>{
        if(many(e)) {const next=toggle(frameIds,f.id);select({boardId:s.boardId,frameId:next.at(-1),frameIds:next})}
        else {pick();expand(true)}
      }}><FrameIcon/><span>{f.name}</span></button>
      <LockButton locked={f.locked} run={()=>commit('切换画布锁定',d=>{getFrame(d,f.id)!.locked=!f.locked})}/>
      <EyeButton hidden={f.hidden} run={()=>commit('切换画布可见性',d=>{getFrame(d,f.id)!.hidden=!f.hidden})}/>
    </div>
    {first&&<div className="de-layer-actions">
      <Icon title={chosen.length===1&&isGroup(first)?'取消编组':'编组'} disabled={blocked} run={group}>{chosen.length===1&&isGroup(first)?<Ungroup/>:<Group/>}</Icon>
      <Icon title="上移图层" disabled={blocked||idx<=0||ids.length!==1} run={()=>move(first,siblings[idx-1])}><ArrowUp/></Icon>
      <Icon title="下移图层" disabled={blocked||idx>=siblings.length-1||ids.length!==1} run={()=>move(first,siblings[idx+1],false,true)}><ArrowDown/></Icon>
      {!blocked&&ids.length===1?<Pick label="换父级" value="" options={{'':'换父级',...Object.fromEntries(nodes.filter(n=>container(n)&&n.id!==first.parentId&&(n.start<first.start||n.start>=first.end)&&!locked(n)).map(n=>[n.id,`${layerName(n)} · ${n.id}`]))}} change={id=>move(first,nodes.find(n=>n.id===id)!,true)}/>:<span>{blocked?'已锁定':`已选 ${ids.length}`}</span>}
    </div>}
    {(open||query)&&nodes.map(n=>{
      if(matched?.size&&!matched.has(n.id)) return null
      if(n.depth>skipDepth) return null
      const closed=!query&&collapsed.includes(n.id);skipDepth=closed?n.depth:Infinity
      const chosenHere=ids.includes(n.id),lockedHere=isLocked(n),hidden=isHidden(n)
      return <div key={n.id} className="de-layer" style={{paddingLeft:Math.min(60,6+10*n.depth)}} data-active={chosenHere} data-primary={active&&s.elementId===n.id} data-hidden={hidden}
        draggable={!f.locked&&!lockedHere} onDragStart={e=>{e.dataTransfer.setData('application/x-ds-layer',JSON.stringify([f.id,n.id]));e.dataTransfer.effectAllowed='move'}}
        onDragOver={e=>{if(!e.dataTransfer.types.includes('application/x-ds-layer')) return;e.preventDefault();const bounds=e.currentTarget.getBoundingClientRect();const y=(e.clientY-bounds.top)/bounds.height;e.currentTarget.dataset.drop=y<.28?'before':y>.72?'after':container(n)?'into':'before'}}
        onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)) delete e.currentTarget.dataset.drop}}
        onDrop={e=>{e.preventDefault();const mode=e.currentTarget.dataset.drop;delete e.currentTarget.dataset.drop;run(()=>{const [frameId,id]=JSON.parse(e.dataTransfer.getData('application/x-ds-layer'));const source=nodes.find(x=>x.id===id);if(frameId!==f.id||!source) throw Error('仅可在当前画布中重排');move(source,n,mode==='into',mode==='after')})}}>
        {parents.has(n.id)?<Icon title={closed?'展开子层':'收起子层'} run={()=>fold(toggle(collapsed,n.id))}>{closed?<ChevronRight/>:<ChevronDown/>}</Icon>:<i/>}
        <button className="de-name" data-testid={`layer-${n.id}`} title={`${layerName(n)} · <${n.tag}> #${n.id}`} aria-pressed={chosenHere} onClick={e=>{
          if(!many(e)) return pick(n.id)
          const next=selectedRoots(nodes,toggle(ids,n.id)).map(n=>n.id);pick(next.includes(n.id)?n.id:next.at(-1),next)
        }}>{symbol(n)}<span>{layerName(n)}</span></button>
        <LockButton locked={lockedHere} run={()=>run(()=>update('切换图层锁定',patchElement(f.html,n.id,{attrs:{'data-ds-locked':lockedHere?null:'true'}})))}/>
        <EyeButton hidden={hidden} run={()=>run(()=>{if(locked(n)) throw Error('图层已锁定');update('切换图层可见性',patchElement(f.html,n.id,visibility(n)))})}/>
      </div>
    })}
  </div>
}
// Selection and project objects are replaced on every edit. Inactive rows
// only consume the frame's layer fields and the frame selection (Ctrl-click).
const FrameBranch=memo(Branch,(a,b)=>{
  const x=a.frame,y=b.frame,p=a.studio,q=b.studio,s=p.selection,t=q.selection
  if(a.query!==b.query||x.id!==y.id||x.name!==y.name||x.html!==y.html||x.locked!==y.locked||x.hidden!==y.hidden||
    p.select!==q.select||p.commit!==q.commit||p.notify!==q.notify||p.project.id!==q.project.id||
    s.boardId!==t.boardId||s.frameId!==t.frameId||s.frameIds!==t.frameIds)return false
  return t.frameId!==y.id||(s.elementId===t.elementId&&s.elementIds===t.elementIds)
})
export function Layers(p:StudioProps) {
  const [filter,search]=useState(''),query=filter.trim().toLowerCase()
  const {board,selection,select,commit}=p
  return <div className="de-root de-layers">
    <div className="de-search"><Search/><input aria-label="搜索图层" placeholder="搜索图层、标签或 ID" value={filter} onChange={e=>search(e.target.value)}/>{filter&&<Icon title="清空搜索" run={()=>search('')}><X/></Icon>}</div>
    <div className="de-scroll">
      <button className="de-board" onClick={()=>select({boardId:board.id})}><Layers3/><span>{board.name}</span><small>{board.frames.length} 个画布</small></button>
      {board.frames.map(frame=><FrameBranch key={frame.id} studio={p} frame={frame} query={query}/>)}
      {board.items.filter(a=>(itemNames[a.kind]+a.text).toLowerCase().includes(query)).map(a=><div key={a.id} className="de-layer de-item" data-active={selection.itemId===a.id}>
        <button className="de-name" data-testid={`layer-item-${a.id}`} onClick={()=>select({boardId:board.id,itemId:a.id})}><Box/><span>{itemNames[a.kind]} · {a.kind==='image'?'':a.text}</span></button>
        <LockButton locked={a.locked} run={()=>commit('切换对象锁定',d=>{d.boards.find(b=>b.id===board.id)!.items.find(i=>i.id===a.id)!.locked=!a.locked})}/>
      </div>)}
      {!board.frames.length&&!board.items.length&&<div className="de-empty">在画板中创建画布或辅助对象</div>}
    </div>
  </div>
}
