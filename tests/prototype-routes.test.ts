import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {Connections} from '../src/board/Links'
import {starterProjects} from '../src/demos'
import {makeFrame,makeProject,type Project,type Link} from '../src/model'
import {engine} from '../src/prototype/engine'
import {snapshot} from '../src/prototype/export'
import {needsFrame,startSelection} from '../src/prototype/routes'

function render(p:Project,index=0){
  const noop=()=>{}
  return renderToStaticMarkup(createElement(Connections,{project:p,frames:p.boards[index].frames,view:{x:0,y:0,zoom:.25},start:noop,remove:noop,choose:noop,cancel:noop}))
}
const action=(action:string,to=''):Link=>({id:action,from:'home',action,to,trigger:'click',transition:'none',duration:0})
for(const kind of ['back','close','restart','state','set','toggle','scroll'])test(`${kind}: no route for an empty or stale to`,()=>{
  const p=makeProject(kind);p.boards[0].frames.push({...makeFrame(),id:'home'})
  assert(!needsFrame(kind))
  for(const to of ['','old','home']){p.links=[action(kind,to)];assert.doesNotMatch(render(p),/目标缺失|data-testid="wire-/)}
})
for(const kind of ['navigate','overlay'])test(`${kind}: distinguish unresolved and cross-board destinations`,()=>{
  const p=makeProject(kind);p.boards[0].frames.push({...makeFrame(),id:'home'})
  p.links=[action(kind,'gone')];assert.match(render(p),/目标缺失/);assert.equal(startSelection(p,'gone'),undefined)
  p.boards.push({id:'other',name:'跨板',frames:[{...makeFrame('已恢复'),id:'gone'}],items:[]})
  assert.doesNotMatch(render(p),/目标缺失/);assert.match(render(p),/已恢复/)
})
for(const starter of starterProjects)test(`${starter.id}: every displayed route and flow agrees with the player`,()=>{
  const p=starter.create(), api=engine(snapshot(p))
  for(const f of p.flows){
    const run=api.start(f.id), selection=startSelection(p,f.start)
    assert(selection);assert.equal(run.current(),selection.frameId)
    assert(p.boards.find(b=>b.id===selection.boardId)?.frames.some(frame=>frame.id===f.start))
    assert.equal(run.active?.device,f.device)
  }
  for(const [index,board] of p.boards.entries()){
    const html=render(p,index);assert.doesNotMatch(html,/目标缺失/)
    const ids=Array.from(html.matchAll(/data-testid="wire-([^"]+)"/g),m=>m[1])
    const routes=p.links.filter(l=>board.frames.some(f=>f.id===l.from)&&['navigate','overlay'].includes(l.action))
    assert.deepEqual(ids.sort(),routes.map(l=>l.id).sort())
    for(const link of routes)assert(api.screen(link.to),link.id)
  }
})

for(const kind of ['navigate','overlay'])test(`one click updates data and executes one ${kind} route`,()=>{
  const p=makeProject(kind)
  p.boards[0].frames.push({...makeFrame('入口','<button data-ds-id="buy">购买</button>'),id:'home'},{...makeFrame(),id:'target'})
  p.flows=[{id:'purchase',name:'购买',start:'home'}]
  p.data={count:0}
  p.links=[{...action(kind,'target'),elementId:'buy',value:JSON.stringify({when:'count == 1',value:''})},
    {...action('set','stale'),elementId:'buy',value:'count += 1'}]
  assert.deepEqual(render(p).match(/wire-\w+/g),['wire-'+kind])
  const run=engine(snapshot(p)).start('purchase')
  assert.equal(run.dispatch({trigger:'click',ids:['buy']}).visual?.to,'target')
  assert.equal(run.context().count,1)
  assert.equal(p.data.count,0)
})

test('trimmed checks required text without rewriting input or evaluating expressions',()=>{
  const {condition}=engine(snapshot(makeProject('表单')))
  for(const text of ['', '  ', '\t\n　', null, 0, {}, undefined, '  SF123  ']){
    const ctx={form:{text}},valid=text==='  SF123  '
    assert.equal(condition(ctx,'trimmed(form.text)'),valid)
    assert.equal(condition(ctx,'!trimmed(form.text)'),!valid)
    assert.equal(ctx.form.text,text)
  }
  for(const invalid of ['!trimmed(__proto__.name)','trimmed(form.text())','trimmed(form.text) || true'])
    assert.equal(condition({},invalid),false)
})
