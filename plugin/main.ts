import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { validateProject } from '../src/core'
import { starterProjects } from '../src/demos'
import { Repository } from './repository'
import { createTools, toolDefinitions } from './agent'
import { search, selectionMarks } from './references'
import type { Context } from './agent/scope'
import type { Args } from './agent/schema'
import type { Project, Selection } from '../src/model'
import type { Update } from '../src/workspace/storage'

interface Host {
  plugin: { getDataPath(): Promise<string> }
  fs?: { projectRoot?: ConstructorParameters<typeof Repository>[1] }
  commands: { register(command: {id:string; title:string; run:()=>Promise<void>}): Promise<void> }
  agent: { registerTool(tool: typeof toolDefinitions[number] & {execute(args:Args,ctx:Context):Promise<unknown>}):Promise<void> }
  session: { getActive():Promise<{sessionId:string}|null> }
  ui: { revealView(input:{viewId:string}):Promise<void>; openPanel():Promise<void> }
  events: { on(name:string,fn:(payload:Context & {references?:string[]})=>void):void }
}
declare const pi:Host

type Request = {id:string; request:Args; claimed:boolean; finish:(value?:unknown)=>void}
const renders=new Map<string,Request>()
const events:{cursor:number;event:Update}[]=[]
const clients=new Map<string,{tabs:string[];seen:number}>()
let repo:Repository, tools:ReturnType<typeof createTools>,cursor=0
let presentation:{projectId:string;flowId?:string;sequence:number}|undefined
let sequence=0
function publish(event:Update){
  const closed=event.lostAccess??event.removed
  if(closed){
    tools.invalidate(closed)
    if(presentation?.projectId===closed)presentation=undefined
    for(const row of events)if(row.event.project?.id===closed)row.event={}
    for(const r of renders.values())if(r.request.projectId===closed)r.finish()
    for(const client of clients.values())client.tabs=client.tabs.filter(id=>id!==closed)
  }
  events.push({cursor:++cursor,event})
  if(events.length>64)events.shift()
}
function render(request:Args){
  if(renders.size>=4)throw Error('截图队列已满')
  return new Promise((resolve,reject)=>{
    const id=randomUUID(), timer=setTimeout(()=>finish(),12000)
    function finish(value?:unknown){
      clearTimeout(timer);renders.delete(id)
      if(value)resolve(value);else reject(Error('当前画布不可见或已变更'))
    }
    renders.set(id,{id,request,claimed:false,finish})
  })
}
const open=()=>pi.ui.revealView({viewId:'studio'})
async function session(){
  if(typeof pi.session?.getActive!=='function')throw Error('当前宿主不支持会话引用，请升级 PI-Desktop')
  const active=await pi.session.getActive()
  if(!active?.sessionId)throw Error('请先选择一个会话')
  return active.sessionId
}
export async function onLoad(){
  repo=new Repository(await pi.plugin.getDataPath(),async arg=>{
    if(typeof pi.fs?.projectRoot!=='function')throw Error('当前宿主不支持工程目录授权，请升级 PI-Desktop 或使用本地工程')
    return pi.fs.projectRoot(arg)
  },publish)
  tools=createTools({list:()=>repo.list(),selection:()=>undefined,render,
    async save(next,label,activity,base){
      await repo.save(next,base,label,activity)
    }})
  // Never grant a turn access on the strength of model-supplied token text alone.
  pi.events.on('session:referencesSubmitted',event=>{
    if(Array.isArray(event.references)&&event.references.length)tools.started(event)
  })
  pi.events.on('session:turnEnded',tools.ended)
  await pi.commands.register({id:'designStudio.open',title:'设计工坊：打开',run:open})
  for(const def of toolDefinitions)await pi.agent.registerTool({...def,async execute(args,ctx){
    const id=tools.target(args?.ref)
    if(id)await repo.verify(id,true)
    return tools.execute(def.name,args,ctx)
  }})
  await repo.init(starterProjects)
}
export function onUnload(){
  for(const r of renders.values())r.finish()
  repo?.dispose();events.length=0;clients.clear();presentation=undefined
}
export async function onRendererCall(method:string,input:{sessionId:string;query:string}){
  if(method!=='design.items'||typeof input?.query!=='string'||input.sessionId!==await session())return {items:[]}
  const ids=new Set<string>()
  for(const [key,c] of clients){
    if(Date.now()-c.seen>5000)clients.delete(key)
    else for(const id of c.tabs)ids.add(id)
  }
  const projects:Project[]=[]
  for(const id of ids){try{projects.push(await repo.verify(id))}catch{/* Closed or revoked. */}}
  return search(tools,projects,input.sessionId,input.query)
}
type Input={id:string;projectId:string;project:Project;base:Project;expected:Project;destination:Parameters<Repository['create']>[1];
  frameId:string;snapshotId:string;baseline:string;excluded?:string[];
  client:string;tabs:string[];selection:Selection;label:string;name:string;delivery:boolean;cursor:number;active:string;visible:boolean;
  revision:number;updatedAt:number;flowId?:string;result?:unknown}
export async function onPanelInvoke(channel:string,a:Input){
  // Older hosts forward unknown built-in channels to the plugin. Never
  // emulate a trusted append or a placement change in that fallback.
  if(channel==='composer.appendReference')throw Error('当前宿主不支持会话引用，请升级 PI-Desktop')
  if(channel==='view.setPlacement')throw Error('当前宿主不支持窗口移出与停靠，请升级 PI-Desktop')
  switch(channel){
    case 'design.open':return open()
    case 'design.list':{
      for(const p of repo.list())await repo.verify(p.id).catch(()=>undefined)
      return {projects:repo.list(),damages:repo.damages(),cursor,messages:events.flatMap(e=>e.event.message?[e.event.message]:[]).slice(-3)}
    }
    case 'design.create':return repo.create(a.project,a.destination)
    case 'design.pick':return repo.pick(a?.excluded)
    case 'design.repair':return repo.repair(a.id,a.frameId,a.snapshotId,a.baseline)
    case 'design.save':return repo.save(a.project,a.base,a.label)
    case 'design.forget':return repo.forget(a.id,a.client)
    case 'design.versions':return repo.versions(a.id)
    case 'design.snapshot':return repo.snapshot(a.id,a.name,a.delivery,a.expected)
    case 'design.cleanup':return repo.cleanup()
    case 'design.selection':{
      if(typeof a.client==='string'&&Array.isArray(a.tabs))clients.set(a.client,{tabs:a.tabs,seen:Date.now()})
      return
    }
    case 'design.references':{
      const sessionId=await session(),p=await repo.verify(a.projectId,true)
      if(p.archived||p.revision!==a.revision||p.updatedAt!==a.updatedAt||!a.expected||!isDeepStrictEqual(p,validateProject(a.expected)))throw Error('工程已更新，请重新选择')
      return selectionMarks(tools,p,a.selection,sessionId)
    }
    case 'design.events':{
      const client=clients.get(a.client)
      if(client)client.seen=Date.now()
      const r=a.visible&&a.active?[...renders.values()].find(r=>!r.claimed&&r.request.projectId===a.active):undefined
      if(r)r.claimed=true
      return {cursor,events:events.filter(e=>e.cursor>a.cursor).map(e=>e.event),render:r&&{id:r.id,request:r.request}}
    }
    case 'design.rendered':return renders.get(a.id)?.finish(a.result)
    case 'design.present':{
      const p=await repo.verify(a.projectId)
      if(a.flowId&&!p.flows.some(f=>f.id===a.flowId))throw Error('流程不存在')
      presentation={projectId:p.id,flowId:a.flowId,sequence:++sequence}
      return pi.ui.openPanel()
    }
    case 'design.presentation':{
      const state=presentation
      if(!state)throw Error('演示工程已关闭')
      const p=await repo.verify(state.projectId)
      return {...state,project:a.revision===p.revision&&a.projectId===p.id?undefined:p}
    }
    default:throw Error('不支持的设计工坊操作')
  }
}
