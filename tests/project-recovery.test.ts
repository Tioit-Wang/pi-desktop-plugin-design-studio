import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {test,type TestContext} from 'node:test'
import {createTools} from '../plugin/agent'
import {Repository} from '../plugin/repository'
import {loadProject} from '../plugin/projects'
import {makeProject,makeFrame,type Project} from '../src/model'
import {normalizeHtml} from '../src/document'
import type {Update} from '../src/workspace/storage'

function project(){
  const p=makeProject('Test')
  p.boards[0].frames.push({...makeFrame('Home',normalizeHtml('<button data-ds-id="go">ORIGINAL</button>')),id:'home'},
    {...makeFrame('Other',normalizeHtml('<p data-ds-id="text">OTHER</p>')),id:'other'})
  return p
}
function temporary(t:TestContext){
  const dir=fs.mkdtempSync(join(fs.realpathSync(process.env.PI_SCRATCH_DIR||tmpdir()),'studio-recovery-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}))
  return dir
}
const selection=(p:Project)=>({boardId:p.boards[0].id,frameId:'home',elementId:'go'})
const ctx={sessionId:'session',turnId:'turn'}
const edit=(ref:string)=>({ref,revision:0,requestId:'edit',operations:[{action:'patch',frameId:'home',elementId:'go',text:'AI'}]})
for(const order of ['draft','submitted','queried','lazy'] as const)test(`D01: same-clock external edit during ${order} cannot be overwritten`,async()=>{
  let p=project()
  const tools=createTools({list:()=>[p],selection:()=>undefined,render:async()=>{},save:async next=>{p=next}})
  const ref=tools.reference(p,selection(p),'修改',ctx)
  const pinned=tools.reference(p,selection(p),'开发交付',ctx)
  const start=()=>tools.started({...ctx,references:[ref]})
  if(order==='lazy')tools.started(ctx)
  if(order==='submitted'||order==='queried')start()
  if(order==='queried')await tools.execute('design_query',{ref,action:'source'},ctx)
  p.boards[0].frames[0].html=p.boards[0].frames[0].html.replace('ORIGINAL','MANUAL')
  if(order==='draft')start()
  const delivery={...ctx,turnId:'delivery'}
  tools.started({...delivery,references:[pinned]})
  const saved=await tools.execute('design_query',{ref:pinned,action:'source'},delivery)
  assert.match(JSON.stringify(saved),/ORIGINAL/)
  await assert.rejects(tools.execute('design_edit',edit(ref),ctx),/过期|冲突/)
  assert.match(p.boards[0].frames[0].html,/MANUAL/)
  tools.ended(ctx)
  const fresh=tools.reference(p,selection(p),'修改',ctx)
  tools.started({...ctx,references:[fresh]})
  await tools.execute('design_edit',edit(fresh),ctx)
  assert.match(p.boards[0].frames[0].html,/>AI</)
})

test('D01: preserve same-clock non-overlap and pass the exact live save baseline across awaits',async()=>{
  let p=project()
  const tools=createTools({list:()=>[p],selection:()=>undefined,render:async()=>{},async save(next,_label,_activity,base){
    assert.deepEqual(base,p);assert.notEqual(base,p);p=next
  }})
  const ref=tools.reference(p,selection(p),'修改',ctx)
  tools.started({...ctx,references:[ref]})
  p.design='external'
  await tools.execute('design_edit',edit(ref),ctx)
  assert.equal(p.design,'external');assert.equal(p.revision,1)
})

async function fixture(t:TestContext){
  const folder=temporary(t),data=join(folder,'data'),p=project(),events:Update[]=[]
  let granted=true,checks=0
  const repo=new Repository(data,async({kind})=>{
    if(kind==='check')checks++
    return granted?{id:'root',path:folder}:null
  },event=>events.push(event))
  t.after(()=>repo.dispose())
  await repo.create(p,'folder')
  const root=join(folder,'design-studio',p.name)
  return {p,repo,root,events,checks:()=>checks,revoke:()=>{granted=false},page:join(root,'frames/home/index.html')}
}

for(const reason of ['revoked','moved'] as const)test(`D03: ${reason} stops old I/O but retains dirty and failed drafts`,async t=>{
  const {p,repo,events,revoke,root,checks}=await fixture(t)
  const {StudioController}=await import('../src/workspace/controller')
  Object.defineProperty(globalThis,'window',{value:{setTimeout:()=>0},configurable:true})
  t.after(()=>{Reflect.deleteProperty(globalThis,'window')})
  const c=new StudioController(),clean=new StudioController()
  for(const view of [c,clean]){view.receive(events[0]);view.open(p.id)}
  c.commit('draft',v=>{v.name='USER'})
  c.receive({external:true,project:{...p,name:'DISK'}})
  assert.match(c.current!.failed!,/冲突/)
  if(reason==='revoked')revoke();else fs.rmSync(root,{recursive:true})
  await assert.rejects(repo.verify(p.id))
  const lost=events.at(-1)!
  assert.equal(lost.lostAccess,p.id);assert.equal(lost.removed,undefined)
  for(const view of [c,clean])view.receive(lost)
  assert.equal(clean.projects.length,0)
  assert.equal(c.current?.project.name,'USER');assert.equal(c.current?.detached,true)
  await assert.rejects(c.save(),/草稿/)
  await c.forget(p.id)
  c.receive({project:p})
  assert.equal(c.current?.project.name,'USER')
  const count=checks()
  await assert.rejects(repo.verify(p.id),/未载入/)
  assert.equal(checks(),count)
  c.discardDraft(c.current!.project)
  assert.equal(c.projects.length,0)
})

test('D03: clean deliberate removal closes normally',async t=>{
  const {p,repo,events}=await fixture(t)
  const {StudioController}=await import('../src/workspace/controller')
  const c=new StudioController();c.receive(events[0]);c.open(p.id)
  await repo.forget(p.id);c.receive(events.at(-1)!)
  assert.equal(events.at(-1)?.removed,p.id);assert.equal(c.projects.length,0)
})

test('D05: a late removal echo cannot close the initiating client’s reopened tab', async t=>{
  const {p,repo,events}=await fixture(t)
  const {StudioController}=await import('../src/workspace/controller')
  const sender=new StudioController(),other=new StudioController()
  other.receive(events[0]);other.open(p.id)
  await repo.forget(p.id,sender.client)
  const removed=events.at(-1)!
  sender.receive({project:p});sender.open(p.id)
  sender.receive(removed);other.receive(removed)
  assert.equal(sender.current?.project.id,p.id)
  assert.equal(other.current,undefined)
  sender.receive({lostAccess:p.id})
  assert.equal(sender.current,undefined)
})

test('D05: repair only the missing page from a named version; preserve raw healthy files, reopen and name',async t=>{
  const {p,repo,events,page,root}=await fixture(t)
  await repo.snapshot(p.id,'before',false)
  const [version]=await repo.versions(p.id)
  const other=join(root,'frames/other/index.html'),tokens=join(root,'design-system/tokens.json')
  fs.writeFileSync(other,'<p>MANUAL</p>');fs.writeFileSync(tokens,'{ "color" : "red" }')
  fs.unlinkSync(page)
  await assert.rejects(repo.snapshot(p.id,'blocked',false),/只读/)
  const damage=events.at(-1)!.damage!
  assert.equal(damage.frameId,'home')
  await assert.rejects(repo.repair(p.id,'other',version.snapshotId,damage.baseline),/冲突/)
  await assert.rejects(repo.repair(p.id,'home','fake',damage.baseline))
  const repaired=await repo.repair(p.id,'home',version.snapshotId,damage.baseline)
  assert.deepEqual(await loadProject(root),repaired);assert.equal(repaired.revision,1)
  assert.match(fs.readFileSync(page,'utf8'),/ORIGINAL/)
  assert.equal(fs.readFileSync(other,'utf8'),'<p>MANUAL</p>')
  assert.equal(fs.readFileSync(tokens,'utf8'),'{ "color" : "red" }')
  await repo.snapshot(p.id,'after',false,repaired)
  assert.equal((await repo.versions(p.id)).length,2)
  await assert.rejects(repo.repair(p.id,'home',version.snapshotId,damage.baseline),/冲突/)
})

for(const change of ['replaced','another file','invalid','multiple'])test(`D05: reject stale or ambiguous damage: ${change}`,async t=>{
  const {p,repo,events,page,root}=await fixture(t)
  await repo.snapshot(p.id,'before',false)
  const [version]=await repo.versions(p.id)
  fs.unlinkSync(page)
  if(change==='invalid')fs.writeFileSync(page,Buffer.from([255]))
  if(change==='multiple')fs.unlinkSync(join(root,'frames/other/index.html'))
  await assert.rejects(repo.snapshot(p.id,'blocked',false),/只读/)
  const damage=events.at(-1)!.damage!
  if(change==='replaced')fs.writeFileSync(page,'external')
  if(change==='another file')fs.writeFileSync(join(root,'DESIGN.md'),'changed')
  await assert.rejects(repo.repair(p.id,'home',version.snapshotId,damage.baseline),/冲突/)
  if(change==='replaced')assert.equal(fs.readFileSync(page,'utf8'),'external')
  else if(change==='invalid')assert.deepEqual(fs.readFileSync(page),Buffer.from([255]))
  else assert.equal(fs.existsSync(page),false)
})

test('X01: absent projectRoot explains the upgrade without allowing external access or breaking local creation',async t=>{
  const data=temporary(t)
  const {starterProjects}=await import('../src/demos')
  fs.mkdirSync(join(data,'forgotten'))
  for(const starter of starterProjects)fs.writeFileSync(join(data,'forgotten',starter.id),'')
  const {onLoad,onUnload,onPanelInvoke}=await import('../plugin/main')
  Object.defineProperty(globalThis,'pi',{configurable:true,value:{plugin:{getDataPath:async()=>data},events:{on(){}},commands:{register(){}},agent:{registerTool(){}}}})
  t.after(()=>{onUnload();Reflect.deleteProperty(globalThis,'pi')})
  await onLoad()
  const call=(op:string,args:object={})=>onPanelInvoke('design.'+op,args as Parameters<typeof onPanelInvoke>[1])
  await assert.rejects(call('pick'),/升级.*PI-Desktop/)
  const p=project()
  await assert.rejects(call('create',{project:p,destination:'workspace'}),/升级.*PI-Desktop/)
  await assert.rejects(call('references',{projectId:p.id}),/引用.*升级 PI-Desktop/)
  assert.deepEqual(await call('create',{project:p,destination:'local'}),p)
})
