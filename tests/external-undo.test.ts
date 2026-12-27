import {test} from 'node:test'
import assert from 'node:assert/strict'
import {StudioController} from '../src/workspace/controller'
import {blankProject} from '../src/workspace/home/projects'
import {applyChange} from '../src/core'
import type {Project} from '../src/model'

function setup(){
  const c=new StudioController(),base=blankProject('外改')
  c.receive({project:base});c.open(base.id)
  const inserted=applyChange(base,p=>{p.boards[0].frames[0].html='<main data-ds-id="root"><p data-ds-id="text">原文</p></main>'})
  c.receive({project:inserted,label:'添加文字'})
  const external=structuredClone(inserted)
  external.boards[0].frames[0].html=external.boards[0].frames[0].html.replace('原文','磁盘')
  return {c,inserted,external}
}
const body=(p:Project)=>p.boards[0].frames[0].html

test('DS-07/08 an undo echoed with the preceding external label must not consume another undo slot',t=>{
  const {c,external}=setup()
  const old=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{value:{setTimeout:()=>0},configurable:true})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'window',old);else Reflect.deleteProperty(globalThis,'window')})
  c.receive({project:external,label:'外部修改',external:true})
  assert.match(body(c.current!.project),/磁盘/)
  c.undo();const d=c.current!;assert.match(body(d.project),/原文/)
  d.base=structuredClone(d.project)
  c.receive({project:structuredClone(d.base),label:'外部修改'})
  assert.equal(d.undo.length,1);assert.equal(d.redo.length,1)
  c.undo();assert.doesNotMatch(body(d.project),/<p/)
  c.undo(true);assert.match(body(d.project),/原文/)
  c.undo(true);assert.match(body(d.project),/磁盘/)
})
test('DS-08 duplicate watcher snapshots do not reset redo or inflate history',()=>{
  const {c,external}=setup()
  for(let i=0;i<3;i++)c.receive({project:structuredClone(external),label:'外部修改',external:true})
  assert.equal(c.current!.undo.length,2);assert.equal(c.current!.entries.length,2)
})
test('DS-08 equal revision and timestamp still allow a genuine external HTML edit',()=>{
  const {c,external,inserted}=setup()
  assert.equal(external.updatedAt,inserted.updatedAt);assert.equal(external.revision,inserted.revision)
  c.receive({project:external,external:true});assert.match(body(c.current!.project),/磁盘/)
})
test('DS-08 an older non-watcher notification cannot be replayed by its label',()=>{
  const {c,inserted}=setup()
  const next=applyChange(inserted,p=>{p.name='新版'})
  c.receive({project:next,label:'重命名'});c.receive({project:inserted,label:'外部修改'})
  assert.equal(c.current!.project.name,'新版');assert.equal(c.current!.undo.length,2)
})

test('DS-08/44 identical save replies preserve a running preview and edits made in flight',async()=>{
  const {reconcile}=await import('../src/workspace/storage')
  const {inserted,external}=setup()
  const newer=applyChange(inserted,p=>{p.name='后续编辑'})
  assert.equal(reconcile(inserted,inserted,structuredClone(inserted)),inserted)
  assert.equal(reconcile(inserted,newer,structuredClone(inserted)),newer)
  assert.equal(reconcile(inserted,inserted,external),external)
})
