import {createStore} from 'zustand/vanilla'
import {applyChange,validateProject} from '../core'
import {undoEntry,redoEntry,type HistoryEntry} from '../core/history'
import {indexPublished} from '../components/libraries'
import {syncPresentation} from '../prototype/export'
import {type Project,type Activity,type Selection,type Mode} from '../model'
import {bridge,host,loadSheets,persist,pref,remember,reconcile,retain,type Sheet,type Update,type Damage} from './storage'
import {prepare,selectionFor} from './operations'
import {copyProject,type Destination} from './home/projects'

type DocumentState=Sheet & {undo:HistoryEntry[];redo:HistoryEntry[];base:Project;failed?:string;pending:boolean;temporary?:boolean;detached?:boolean;damage?:Damage;repairing?:boolean}
const draftWarning='原目录已断开，未保存草稿仅保留在内存中。请打开版本历史另存副本或放弃草稿。'
const readOnly='工程文件损坏或缺失，当前只读，请打开版本历史检查修复选项'
const hasDraft=(d:DocumentState)=>d.pending||!!(d.failed&&d.failed!==readOnly)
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
  private attach(project:Project,cached?:Sheet,temporary=false,damage?:Damage){
    const ui=pref<{selection?:Selection;mode?:Mode}>(project.id,{})
    const entries=cached?.entries??[], selection=selectionFor(project,temporary?undefined:ui.selection??cached?.selection)
    const mode=temporary?'design':ui.mode??cached?.mode??'design'
    this.documents.set(project.id,{project,base:project,entries,baseline:cached?.baseline,selection,mode,undo:entries.filter(e=>!e.named).slice(-100),redo:[],pending:false,temporary,damage})
    indexPublished(project)
  }
  private async versions(id:string){
    const d=this.documents.get(id);if(!d||d.detached)return
    const rows=await host<{snapshotId:string;name:string;at:number;delivery:boolean;project:Project}[]>('design.versions',{id})
    if(this.documents.get(id)!==d||d.detached)return
    const entries=rows.map(({snapshotId,name:label,at,project})=>({snapshotId,label,at,before:project,after:project,named:true}))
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
        const {projects,messages,cursor,damages}=await host<{projects:Project[];messages:string[];cursor:number;damages?:Record<string,Damage>}>('design.list')
        this.cursor=cursor
        for(const project of projects){this.attach(validateProject(project),undefined,false,damages?.[project.id]);void this.versions(project.id).catch(this.fail)}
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
    if(d&&!d.temporary&&!d.detached)remember(d.project.id,{selection:d.selection,mode:d.mode})
    const tabs=this.tabs.filter(id=>!this.documents.get(id)?.detached)
    if(bridge)void host('design.selection',{client:this.client,projectId:d?.detached?'':this.active,selection:d?.detached?undefined:d?.selection,tabs}).catch(this.fail)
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
  pick=async()=>{try{
    const excluded=[...this.documents.values()].filter(d=>d.detached).map(d=>d.project.id)
    const p=await host<Project|null>('design.pick',{excluded})
    if(!p)return
    const existing=this.documents.get(p.id)
    if(existing?.detached||existing?.failed||existing?.pending)throw Error('请先在版本历史中处理未保存草稿')
    if(!existing)this.attach(p)
    this.open(p.id);await this.versions(p.id)
  }catch(e){this.fail(e)}}
  forget=async(id:string)=>{try{
    const d=this.documents.get(id);if(!d)return
    if(d.detached)throw Error(draftWarning)
    if(hasDraft(d))await this.save(id)
    if(this.documents.get(id)!==d||d.detached||hasDraft(d))throw Error('仍有未保存草稿，未移除工程')
    if(bridge)await host('design.forget',{id,client:this.client});else if(!d.temporary)await persist(id,undefined,d.base)
    if(this.documents.get(id)===d)this.disconnect(id)
  }catch(e){this.fail(e)}}
  private disconnect(id:string){
    const d=this.documents.get(id);if(!d)return
    if(!hasDraft(d)&&!d.detached){this.drop(id);return}
    clearTimeout(this.changes.get(id));this.changes.delete(id)
    d.detached=true;d.failed=draftWarning
    indexPublished({...d.project,data:{}})
    this.activities=this.activities.filter(a=>a.projectId!==id)
    this.notify(draftWarning);this.publish()
  }
  discardDraft=(expected:Project)=>{
    const d=this.documents.get(expected.id)
    if(!d?.detached||d.project!==expected)throw Error('草稿已变更，请重新确认')
    this.drop(expected.id)
  }
  saveDraftCopy=async(expected:Project)=>{
    const d=this.documents.get(expected.id)
    if(!d||d.project!==expected||(!d.detached&&!d.failed))throw Error('草稿已变更，请重新确认')
    const copy=copyProject(expected,this.projects)
    const saved=await host<Project|null>('design.create',{project:copy,destination:'local'})
    if(!saved||saved.id!==copy.id)throw Error('另存失败，已保留草稿')
    if(!this.documents.has(saved.id))this.attach(saved)
    if(this.documents.get(expected.id)===d&&d.detached&&d.project===expected)this.drop(expected.id)
    this.open(saved.id);this.notify('草稿已另存为独立本地工程，原目录未写入')
  }
  repair=async(expected:Project,frameId:string,snapshotId:string,baseline:string)=>{
    const d=this.current
    if(!d||d.detached||d.pending||d.repairing||d.project!==expected||d.damage?.baseline!==baseline||d.damage.frameId!==frameId)throw Error('工程状态已变更，请重新检查')
    d.repairing=true;this.update()
    try{
      const project=await host<Project>('design.repair',{id:expected.id,frameId,snapshotId,baseline})
      if(this.documents.get(expected.id)!==d||d.detached||d.project!==expected||d.damage?.baseline!==baseline)return
      this.receive({project,external:true,label:'修复缺失画布'})
      this.notify('缺失画布已修复，可为当前版本命名')
    }finally{d.repairing=false;this.update()}
  }
  private blocked(d:DocumentState){
    if(d.detached){this.notify(draftWarning);return true}
    if(d.damage||d.repairing){if(!d.pending)d.failed=readOnly;this.notify(readOnly);return true}
    return false
  }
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
    const d=this.documents.get(id);if(!d||this.blocked(d))return false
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
    const d=this.current;if(!d||this.blocked(d))return
    const from=redo?d.redo:d.undo, to=redo?d.undo:d.redo, entry=specific??from.at(-1);if(!entry)return
    try{
      const next=(redo?redoEntry:undoEntry)(d.project,entry)
      if(!specific){from.pop();to.push(entry)}
      this.record(d,next,(redo?'重做 · ':'撤销 · ')+entry.label,undefined,!!specific)
    }catch(e){this.fail(e)}
  }
  snapshot=(label:string,delivery:boolean)=>{
    const d=this.current;if(!d||!label.trim()||this.blocked(d))return
    const p=d.project
    const entry={label,before:p,after:p,at:Date.now(),named:true}, previous=d.baseline
    d.entries=[...d.entries,entry]
    if(delivery)d.baseline=p
    this.update();void this.save(p.id).then(async()=>{
      if(!bridge||this.documents.get(p.id)!==d||d.detached)return
      const snapshotId=await host<string>('design.snapshot',{id:p.id,name:label,delivery,expected:p})
      if(!d.detached&&this.documents.get(p.id)===d){Object.assign(entry,{snapshotId});this.update()}
    }).catch(e=>{
      d.entries=d.entries.filter(v=>v!==entry);if(delivery&&d.baseline===p)d.baseline=previous;this.fail(e)
    })
  }
  baseline=(project:Project)=>{const d=this.current;if(d&&!this.blocked(d)){d.baseline=project;this.schedule(d);this.update()}}
  cleanup=async()=>{
    const d=this.current;if(!d||this.blocked(d))return
    const before=d.entries.length;d.entries=retain(d.entries,d.baseline);d.undo=d.undo.filter(e=>d.entries.includes(e));this.update()
    try{await this.save(d.project.id);if(bridge)await host('design.cleanup');this.notify(`已清理 ${before-d.entries.length} 条过期操作，保留命名和交付版本`)}catch(e){this.fail(e)}
  }
  private schedule(d:DocumentState){
    const id=d.project.id;if(d.temporary||d.detached||d.damage)return
    d.pending=true;clearTimeout(this.changes.get(id))
    this.changes.set(id,window.setTimeout(()=>void this.save(id).catch(this.fail),bridge?100:0))
  }
  save=(id=this.active)=>{
    clearTimeout(this.changes.get(id));this.changes.delete(id)
    const d=this.documents.get(id)
    const run=async()=>{
      if(!d||d.temporary||this.documents.get(id)!==d)return
      if(d.detached)throw Error(draftWarning)
      if(d.damage)throw Error(readOnly)
      const {project,entries,baseline,selection,mode,base}=d
      try{
        if(bridge){
          if(!same(base,project)){
            const remote=await host<Project>('design.save',{project,base,client:this.client,label:entries.at(-1)?.label??'保存'})
            if(this.documents.get(id)!==d||d.base!==base||d.detached||d.damage)return
            const next=reconcile(project,d.project,remote)
            d.base=next===project?project:remote;d.project=next
            if(!same(remote,next))this.schedule(d)
          }
        }else{await persist(id,{project,entries,baseline,selection,mode},base);d.base=project}
        d.failed=undefined;d.pending=!same(d.base,d.project)
      }catch(e){if(!d.detached&&this.documents.get(id)===d){d.failed=error(e);d.pending=true}throw e}finally{this.update()}
    }
    const next=(this.queue.get(id)??Promise.resolve()).then(run)
    this.queue.set(id,next.catch(()=>{}));return next
  }
  receive=(event:Update)=>{
    if(event.message)this.notify(event.message)
    // The initiating client already disconnects the exact document on reply.
    // A delayed removal echo must not close a newly authorized same-ID tab.
    if(event.removed && event.removedBy===this.client)return
    const closed=event.lostAccess??event.removed
    if(closed){this.disconnect(closed);return}
    const p=event.project;if(!p)return
    const d=this.documents.get(p.id);if(!d){this.attach(validateProject(p),undefined,false,event.damage);this.update();return}
    if(d.detached)return
    if(!event.external&&p.revision<d.base.revision)return
    if(d.damage||event.damage){
      d.damage=event.damage
      clearTimeout(this.changes.get(p.id));this.changes.delete(p.id)
      if(hasDraft(d)){
        d.pending=true;d.failed='磁盘工程已变更，已保留未保存草稿，请在版本历史中另存副本';this.update();return
      }
      // Placeholders and repair acknowledgements are not undoable edits.
      d.project=d.base=p;d.failed=undefined;d.selection=selectionFor(p,d.selection)
      indexPublished(p);this.update();return
    }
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
