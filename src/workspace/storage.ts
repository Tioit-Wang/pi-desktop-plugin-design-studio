import {mergeProjects,validateProject} from '../core'
import type {HistoryEntry} from '../core/history'
import type {Project,Selection,Mode,Activity} from '../model'

export type Sheet={project:Project;entries:HistoryEntry[];baseline?:Project;selection:Selection;mode:Mode}
export type Starter={id:string;create:()=>Project}
export interface Damage {baseline:string;frameId?:string}
export interface Update {project?:Project;activity?:Activity;removed?:string;removedBy?:string;lostAccess?:string;damage?:Damage;message?:string;label?:string;external?:boolean}
type Bridge={invoke:(channel:string,args:unknown)=>Promise<unknown>;on:(event:string,cb:(value:any)=>void)=>()=>void}
export const bridge=(globalThis as {pluginBridge?:Bridge}).pluginBridge
export async function host<T>(channel:string,args:unknown={}):Promise<T>{
  if(!bridge)throw Error('此操作需要在 PI-Desktop 中打开设计工坊')
  return await bridge.invoke(channel,args) as T
}
export function pref<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem('ds.ui.'+key)??'null')??fallback}catch{return fallback}}
export function remember(key:string,value:unknown){try{localStorage.setItem('ds.ui.'+key,JSON.stringify(value))}catch{/* Optional preferences only. */}}
let connection:Promise<IDBDatabase>|undefined
async function database(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('pi.design.studio.local',2)
    request.onupgradeneeded=()=>{
      const db=request.result
      if(!db.objectStoreNames.contains('sheets'))db.createObjectStore('sheets')
      if(!db.objectStoreNames.contains('meta'))db.createObjectStore('meta')
    }
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(Error('本地数据库升级被其他页面阻塞，请关闭其他设计工坊页面后重试'))
    request.onsuccess=()=>resolve(request.result)
  }).catch(error=>{connection=undefined;throw error})
}
function validSheet(s:Sheet){try{validateProject(s.project);return Array.isArray(s.entries)}catch{return false}}
export async function loadSheets(starters:readonly Starter[]=[]):Promise<Sheet[]>{
  const db=await database()
  if(!starters.length)return new Promise((resolve,reject)=>{
    const req=db.transaction('sheets').objectStore('sheets').getAll()
    req.onsuccess=()=>resolve(req.result.filter(validSheet))
    req.onerror=()=>reject(req.error)
  })
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['sheets','meta'],'readwrite'),store=tx.objectStore('sheets'),marks=tx.objectStore('meta')
    const all=store.getAll(),keys=store.getAllKeys(),flag=marks.get('starters')
    let result:Sheet[]=[]
    const created:Sheet[]=[]
    let remaining=3
    const settle=()=>{
      if(--remaining)return
      const existing=new Set(keys.result as string[])
      const raw=flag.result
      const seeded=new Set<string>(Array.isArray(raw)?raw.filter((id:unknown):id is string=>typeof id==='string'):raw?.version===1?starters.map(s=>s.id):[])
      let changed=false
      for(const starter of starters){
        if(seeded.has(starter.id))continue
        if(existing.has(starter.id)){seeded.add(starter.id);changed=true;continue}
        try{
          const project=validateProject(starter.create())
          if(project.id!==starter.id)throw Error('示例项目标识不匹配')
          const board=project.boards[0],frame=board.frames.find(f=>!f.hidden)
          const sheet:Sheet={project,entries:[],selection:{boardId:board.id,frameId:frame?.id},mode:'design'}
          store.put(sheet,starter.id);created.push(sheet);existing.add(starter.id)
        }catch{/* Leave unmarked so a failed factory can retry next launch; isolate others. */continue}
        seeded.add(starter.id);changed=true
      }
      if(changed)marks.put([...seeded],'starters')
      result=[...all.result.filter(validSheet),...created]
    }
    all.onsuccess=keys.onsuccess=flag.onsuccess=settle
    tx.oncomplete=()=>resolve(result)
    tx.onerror=()=>reject(tx.error)
    tx.onabort=()=>reject(tx.error??Error('初始化本地工程失败'))
  })
}
export async function persist(id:string,sheet?:Sheet,expected?:Project){
  const db=await database()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('sheets','readwrite'),store=tx.objectStore('sheets')
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??Error('其他窗口已修改此工程，请另存副本'))
    const read=store.get(id)
    read.onsuccess=()=>{
      const old=read.result?.project as Project|undefined
      if(old&&expected&&(old.revision!==expected.revision||old.updatedAt!==expected.updatedAt)){tx.abort();return}
      if(sheet)store.put(sheet,id);else store.delete(id)
    }
  })
}
export function reconcile(base:Project,local:Project,remote:Project){
  // Persistence returns a structured clone. Keep the live document when
  // nothing changed so a save acknowledgement cannot restart a prototype
  // or replace an interactive component iframe while the user is typing.
  if(base.revision===remote.revision&&base.updatedAt===remote.updatedAt&&JSON.stringify(base)===JSON.stringify(remote))return local
  if(base===local)return remote
  const result=mergeProjects(base,local,remote)
  if(result.conflicts.length)throw Error('版本冲突，已保留本地草稿：'+result.conflicts.join('、'))
  return result.project
}
export function retain(entries:HistoryEntry[],baseline?:Project,now=Date.now()){
  const cutoff=now-30*86400000
  return entries.filter(e=>e.named||e.at>=cutoff||e.before.updatedAt===baseline?.updatedAt||e.after.updatedAt===baseline?.updatedAt)
}
