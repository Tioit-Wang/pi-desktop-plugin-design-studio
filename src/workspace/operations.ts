import {cloneHtml,createStaticCopy,insertHtml,listElements,normalizeHtml,patchElement} from '../document'
import {pack,unpack} from '../components/libraries'
import {ancestors,isLocked} from '../editor/logic'
import {framesOf,getFrame,makeFrame,uid,type Project,type Selection} from '../model'
import {needsFrame} from '../prototype/routes'

export function prepare(input:Project) {
  const project=structuredClone(input)
  for(const f of framesOf(project)) f.html=normalizeHtml(f.html)
  return project
}
export function selectionFor(p:Project,s?:Selection):Selection {
  const board=p.boards.find(b=>b.id===s?.boardId)??p.boards[0]
  if(!s||s.boardId!==board.id) return {boardId:board.id,frameId:board.frames.find(f=>!f.hidden)?.id}
  if(s.itemId && board.items.some(i=>i.id===s.itemId))return {boardId:board.id,itemId:s.itemId}
  const f=board.frames.find(f=>f.id===s.frameId)
  if(!f)return {boardId:board.id}
  const ids=s.frameIds?.filter(id=>board.frames.some(f=>f.id===id))
  const nodes=s.elementId?new Set(listElements(f.html).map(n=>n.id)):undefined
  const chosen=s.elementIds?.filter(id=>nodes?.has(id))
  return {boardId:board.id,frameId:f.id,frameIds:ids&&ids.length>1?ids:undefined,elementId:s.elementId&&nodes?.has(s.elementId)?s.elementId:undefined,elementIds:chosen&&chosen.length>1?chosen:undefined}
}
export function addElement(p:Project,sel:Selection,html:string) {
  const f=getFrame(p,sel.frameId)
  if(!f||f.locked)throw Error('请先选择未锁定的画布')
  const nodes=listElements(f.html),existing=new Set(nodes.map(n=>n.id))
  const root=nodes.find(n=>!n.parentId&&n.tag==='main')
  if(root && (isLocked(root)||root.readOnlyReason))throw Error('容器只读或已锁定')
  f.html=insertHtml(f.html,html,root?.id)
  return listElements(f.html).find(n=>!existing.has(n.id))?.id
}
export type Creation='blank'|'copy'|'variant'|'linked'|'static'
export function addFrame(p:Project,sel:Selection,kind:Creation,source?:{project:Project;frameId:string},onSkipped?:(count:number)=>void) {
  const board=p.boards.find(b=>b.id===sel.boardId)!
  const frame=source?getFrame(source.project,source.frameId):getFrame(p,sel.frameId)
  const x=board.frames.reduce((right,f)=>Math.max(right,f.x+f.width+90),0)
  let f=makeFrame(`画布 ${board.frames.length+1}`,undefined,390,844,x)
  if(kind!=='blank') {
    if(!frame)throw Error('请先选择画布')
    f={...structuredClone(frame),id:f.id,name:frame.name+' · '+({copy:'副本',variant:'方案',linked:'关联视口',static:'静态副本'})[kind],x}
    delete f.sectionId;delete f.hidden;delete f.locked;delete f.linkedTo;delete f.variantGroup;delete f.adopted
    if(kind==='linked') {f.linkedTo=frame.linkedTo??frame.id;f.width=frame.width<800?1440:390;f.height=frame.width<800?900:844}
    else if(kind==='static') {
      f.html=createStaticCopy(frame.html)
      delete f.states;delete f.state
    } else {
      const from=source?.project??p, ids=new Map<string,string>()
      f.html=cloneHtml(frame.html,ids)
      if(f.states)for(const key of Object.keys(f.states))f.states[key]=cloneHtml(f.states[key],ids)
      const outgoing=from.links.filter(link=>link.from===frame.id)
      const links=outgoing.flatMap(link=>{
        const external=needsFrame(link.action)&&link.to!==frame.id
        if(external&&from.id!==p.id)return []
        const copy={...link,id:uid('link'),from:f.id,to:external?link.to:f.id}
        if(link.elementId)copy.elementId=ids.get(link.elementId)??link.elementId
        // Key triggers use targetElement as a literal key, not a node ID.
        if(!external&&link.targetElement&&link.trigger!=='key')copy.targetElement=ids.get(link.targetElement)??link.targetElement
        return copy
      })
      if(kind==='variant')f.variantGroup=frame.variantGroup??(frame.variantGroup=uid('variant'))
      p.links.push(...links)
      if(outgoing.length>links.length)onSkipped?.(outgoing.length-links.length)
    }
    if(source&&source.project.id!==p.id){
      const from=source.project, html=[f.html,...Object.values(f.states??{})].join('\n')
      for(const c of from.components)if(html.includes(c.id))unpack(p,pack(from,c.id))
      for(const [name,value] of Object.entries(from.tokens))if(html.includes(`--${name}`)&&!Object.hasOwn(p.tokens,name))p.tokens[name]=value
      for(const a of from.assets)if(html.includes(a.data)||html.includes(a.id)){
        const old=p.assets.find(v=>v.id===a.id)
        if(old&&old.data!==a.data)throw Error(`素材冲突：${a.name}`)
        if(!old)p.assets.push(structuredClone(a))
      }
    }
  }
  board.frames.push(f)
  return f.id
}
export function removeSelection(p:Project,sel:Selection) {
  const board=p.boards.find(b=>b.id===sel.boardId)!
  if(sel.itemId){board.items=board.items.filter(i=>i.id!==sel.itemId);for(const f of board.frames)if(f.sectionId===sel.itemId)delete f.sectionId;return}
  const frame=getFrame(p,sel.frameId)
  if(!frame)throw Error('请先选择对象')
  if(sel.elementId){
    const nodes=listElements(frame.html),path=ancestors(nodes,sel.elementId)
    if(frame.locked||path.some(n=>isLocked(n)||('readOnlyReason' in n && !!n.readOnlyReason)))throw Error('图层已锁定或只读')
    frame.html=patchElement(frame.html,sel.elementId,{remove:true})
    const kept=new Set(listElements(frame.html).map(n=>n.id))
    p.links=p.links.filter(l=>!(l.from===frame.id&&l.elementId&&!kept.has(l.elementId)||l.to===frame.id&&l.targetElement&&!kept.has(l.targetElement)))
    return
  }
  const ids=new Set(sel.frameIds??[frame.id]);board.frames=board.frames.filter(f=>!ids.has(f.id))
  for(const f of framesOf(p))if(f.linkedTo&&ids.has(f.linkedTo))delete f.linkedTo
  p.links=p.links.filter(l=>!ids.has(l.from)&&!ids.has(l.to));p.flows=p.flows.filter(f=>!ids.has(f.start))
  for(const b of p.boards)for(const i of b.items)if(i.targetId&&ids.has(i.targetId))delete i.targetId
}
export const bindings={save:'Mod+s',undo:'Mod+z',redo:'Mod+Shift+z',find:'Mod+k',duplicate:'Mod+d',copy:'Mod+c',paste:'Mod+v',focus:'Mod+\\',select:'v',hand:'h',text:'t',frame:'f',fit:'Shift+1',remove:'Delete'}
export type Command=keyof typeof bindings
export function shortcut(event:Pick<KeyboardEvent,'key'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'isComposing'|'defaultPrevented'>,typing:boolean) {
  if(typing||event.isComposing||event.defaultPrevented||['Shift','Control','Meta','Alt','Process','Dead'].includes(event.key))return ''
  const key=event.shiftKey&&event.key==='!'?'1':event.key.length===1?event.key.toLowerCase():event.key
  return [event.ctrlKey||event.metaKey?'Mod':'',event.altKey?'Alt':'',event.shiftKey?'Shift':'',key].filter(Boolean).join('+')
}
export function bind(keys:typeof bindings,cmd:Command,key:string){
  if(!key||['Escape','Tab','Shift+Tab','Enter',' '].includes(key)||Object.entries(keys).some(([k,v])=>k!==cmd&&v===key))throw Error('快捷键保留或已被占用')
  return {...keys,[cmd]:key}
}
