import {createStore} from 'zustand/vanilla'
import {applyChange,validateProject} from '../core'
import {undoEntry,redoEntry,type HistoryEntry} from '../core/history'
import {indexPublished} from '../components/libraries'
import {syncPresentation} from '../prototype/export'
import {type Project,type Activity,type Selection,type Mode} from '../model'
import {bridge,host,loadSheets,persist,pref,remember,reconcile,retain,type Sheet,type Update} from './storage'
import {prepare,selectionFor} from './operations'
import type {Destination} from './home/projects'

type DocumentState=Sheet & {undo:HistoryEntry[];redo:HistoryEntry[];base:Project;failed?:string;pending:boolean;temporary?:boolean}
const error=(e:unknown)=>e instanceof Error?e.message:String(e)
const same=(a:Project,b:Project)=>a.revision===b.revision&&a.updatedAt===b.updatedAt
export class StudioController {
  readonly store=createStore(()=>({version:0}))
  readonly client=crypto.randomUUID()
  cursor=0
  private documents=new Map<string,DocumentState>()
  private queue=new Map<string,Promise<void>>()
  private changes=new Map<string,number>()
  private toast?:number
  active='';tabs:string[]=[];message='';activities:Activity[]=[];ready=false
  get current(){return this.documents.get(this.active)}
  get projects(){return Array.from(this.documents.values(),d=>d.project)}
  private update(){this.store.setState(s=>({version:s.version+1}))}
  notify=(text:string)=>{
    this.message=text;this.update();clearTimeout(this.toast)
    this.toast=window.setTimeout(()=>{this.message='';this.update()},3600)
  }
  fail=(e:unknown)=>this.notify(error(e))
  private attach(project:Project,cached?:Sheet,temporary=false){
    const ui=pref<{selection?:Selection;mode?:Mode}>(project.id,{})
    const entries=cached?.entries??[], selection=selectionFor(project,temporary?undefined:ui.selection??cached?.selection)
    const mode=temporary?'design':ui.mode??cached?.mode??'design'
    this.documents.set(project.id,{project,base:project,entries,baseline:cached?.baseline,selection,mode,undo:entries.filter(e=>!e.named).slice(-100),redo:[],pending:false,temporary})
    indexPublished(project)
  }
  private async versions(id:string){
    const d=this.documents.get(id);if(!d)return
    const rows=await host<{name:string;at:number;delivery:boolean;project:Project}[]>('design.versions',{id})
    if(this.documents.get(id)!==d)return
    const entries=rows.map(({name:label,at,project})=>({label,at,before:project,after:project,named:true}))
    d.entries=[...entries,...d.entries];d.baseline??=rows.findLast(r=>r.delivery)?.project;this.update()
  }
  async init(){
    try{
      if(import.meta.env.DEV){
        const q=new URLSearchParams(location.search)
        const example=q.has('benchmark')?(await import('../../scripts/bench/fixtures')).benchmarkProject(Number(q.get('benchmark'))):q.has('sample')?(await import('./fixtures')).example():null
        if(example){this.attach(prepare(example),undefined,true);this.open(example.id);return}
      }
      if(bridge){
        const {projects,messages,cursor}=await host<{projects:Project[];messages:string[];cursor:number}>('design.list')
        this.cursor=cursor
        for(const project of projects){this.attach(validateProject(project));void this.versions(project.id).catch(this.fail)}
        if(messages.length)this.notify(messages.join('；'))
      }else{
        const starters=import.meta.env.DEV?(await import('../demos')).starterProjects:[]
        for(const cached of await loadSheets(starters))this.attach(cached.project,cached)
      }
      this.tabs=pref<string[]>('tabs',[]).filter(id=>this.documents.has(id))
    }catch(e){this.fail(e)}finally{this.ready=true;this.update()}
  }
  open=(id:string)=>{
    if(id&&!this.documents.has(id))return
    this.active=id
    if(id&&!this.tabs.includes(id))this.tabs=[...this.tabs,id]
    remember('tabs',this.tabs);this.update();this.publish()
  }
  close=(id:string)=>{
    this.tabs=this.tabs.filter(x=>x!==id)
    this.open(this.active===id?this.tabs.at(-1)??'':this.active)
  }
  private publish(){
    const d=this.current
    if(d&&!d.temporary)remember(d.project.id,{selection:d.selection,mode:d.mode})
    if(bridge)void host('design.selection',{client:this.client,projectId:this.active,selection:d?.selection,tabs:this.tabs}).catch(this.fail)
  }
  create=async(input:Project,destination:Destination='local')=>{
    try{
      const p=validateProject(prepare(input))
      if(this.documents.has(p.id))throw Error('该工程已打开，请使用独立副本')
      if(!bridge&&destination!=='local')throw Error('外部目录需在 PI-Desktop 中授权')
      const project=bridge?await host<Project|null>('design.create',{project:p,destination}):p
      if(!project)return
      this.attach(project);this.open(project.id)
      if(!bridge)await this.save(project.id)
    }catch(e){this.fail(e)}
  }
  pick=async()=>{try{const p=await host<Project|null>('design.pick');if(p){this.attach(p);this.open(p.id);await this.versions(p.id)}}catch(e){this.fail(e)}}
  forget=async(id:string)=>{try{
    const d=this.documents.get(id);if(!d)return
    if(d.pending||d.failed)await this.save(id)
    if(bridge)await host('design.forget',{id});else if(!d.temporary)await persist(id,undefined,d.base)
    this.drop(id)
  }catch(e){this.fail(e)}}
  private drop(id:string){
    clearTimeout(this.changes.get(id));this.changes.delete(id)
    const d=this.documents.get(id);if(d)indexPublished({...d.project,data:{}})
    this.documents.delete(id);this.close(id)
  }
  select=(selection:Selection)=>{
    const d=this.current;if(!d)return
    d.selection=selectionFor(d.project,selection);this.update();this.publish()
  }
  setMode=(mode:Mode)=>{const d=this.current;if(d){d.mode=mode;this.update();this.publish()}}
  mutate=(id:string,label:string,change:(draft:Project)=>void)=>{
    const d=this.documents.get(id);if(!d)return false
    try{this.record(d,applyChange(d.project,change),label);return true}catch(e){this.fail(e);return false}
  }
  commit=(label:string,change:(draft:Project)=>void)=>{this.mutate(this.active,label,change)}
  private record(d:DocumentState,after:Project,label:string,actor?:string,record=true){
    const entry={label,before:d.project,after,at:Date.now(),actor}
    d.project=after;d.selection=selectionFor(after,d.selection)
    if(record){d.entries=[...d.entries,entry];d.undo=[...d.undo.slice(-99),entry];d.redo=[]}
    indexPublished(after);syncPresentation(after);this.update()
    if(this.current===d)this.publish()
    if(!actor)this.schedule(d)
  }
  undo=(redo=false,specific?:HistoryEntry)=>{
    const d=this.current;if(!d)return
    const from=redo?d.redo:d.undo, to=redo?d.undo:d.redo, entry=specific??from.at(-1);if(!entry)return
    try{
      const next=(redo?redoEntry:undoEntry)(d.project,entry)
      if(!specific){from.pop();to.push(entry)}
      this.record(d,next,(redo?'重做 · ':'撤销 · ')+entry.label,undefined,!!specific)
    }catch(e){this.fail(e)}
  }
  snapshot=(label:string,delivery:boolean)=>{
    const d=this.current;if(!d||!label.trim())return
    const p=d.project
    const entry={label,before:p,after:p,at:Date.now(),named:true}, previous=d.baseline
    d.entries=[...d.entries,entry]
    if(delivery)d.baseline=p
    this.update();void this.save(p.id).then(()=>bridge?host('design.snapshot',{id:p.id,name:label,delivery,expected:p}):undefined).catch(e=>{
      d.entries=d.entries.filter(v=>v!==entry);if(delivery&&d.baseline===p)d.baseline=previous;this.fail(e)
    })
  }
  baseline=(project:Project)=>{const d=this.current;if(d){d.baseline=project;this.schedule(d);this.update()}}
  cleanup=async()=>{
    const d=this.current;if(!d)return
    const before=d.entries.length;d.entries=retain(d.entries,d.baseline);d.undo=d.undo.filter(e=>d.entries.includes(e));this.update()
    try{await this.save(d.project.id);if(bridge)await host('design.cleanup');this.notify(`已清理 ${before-d.entries.length} 条过期操作，保留命名和交付版本`)}catch(e){this.fail(e)}
  }
  private schedule(d:DocumentState){
    const id=d.project.id;if(d.temporary)return
    d.pending=true;clearTimeout(this.changes.get(id))
    this.changes.set(id,window.setTimeout(()=>void this.save(id).catch(this.fail),bridge?100:0))
  }
  save=(id=this.active)=>{
    clearTimeout(this.changes.get(id));this.changes.delete(id)
    const run=async()=>{
      const d=this.documents.get(id);if(!d||d.temporary)return
      const {project,entries,baseline,selection,mode,base}=d
      try{
        if(bridge){
          if(!same(base,project)){
            const remote=await host<Project>('design.save',{project,base,client:this.client,label:entries.at(-1)?.label??'保存'})
            if(this.documents.get(id)!==d||d.base!==base)return
            const next=reconcile(project,d.project,remote)
            d.base=next===project?project:remote;d.project=next
            if(!same(remote,next))this.schedule(d)
          }
        }else{await persist(id,{project,entries,baseline,selection,mode},base);d.base=project}
        d.failed=undefined;d.pending=!same(d.base,d.project)
      }catch(e){d.failed=error(e);d.pending=true;throw e}finally{this.update()}
    }
    const next=(this.queue.get(id)??Promise.resolve()).then(run)
    this.queue.set(id,next.catch(()=>{}));return next
  }
  receive=(event:Update)=>{
    if(event.message)this.notify(event.message)
    if(event.removed)this.drop(event.removed)
    const p=event.project;if(!p)return
    const d=this.documents.get(p.id);if(!d){this.attach(validateProject(p));this.update();return}
    if(event.activity)this.activities=[...this.activities.filter(a=>a.agent!==event.activity!.agent&&Date.now()-a.time<6000),event.activity]
    // A save echo can carry the previous history label, even “外部修改”.
    // Only a watcher can change HTML without advancing the manifest revision.
    const duplicate=event.external
      ? same(d.base,p)&&JSON.stringify(d.base)===JSON.stringify(p)
      : same(d.base,p)||same(d.project,p)||p.revision<d.base.revision
    if(duplicate){if(event.activity)this.update();return}
    try{
      const next=reconcile(d.base,d.project,p);d.base=p
      this.record(d,next,event.label??'外部修改',event.activity?.agent??'外部')
      if(!same(next,p))this.schedule(d)
    }catch(e){d.failed=error(e);this.fail(e)}
  }
}
