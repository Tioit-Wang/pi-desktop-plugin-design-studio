import test from 'node:test'
import assert from 'node:assert/strict'
import {getFrame,makeFrame,makeProject} from '../src/model'
import {listElements} from '../src/document'
import {addFrame} from '../src/workspace/operations'
import {snapshot} from '../src/prototype/export'
import {engine} from '../src/prototype/engine'

function fixture(){
  const p=makeProject('copy'), f=makeFrame('source','<button data-ds-id="button">next</button>')
  f.states={open:f.html+'<p data-ds-id="target">end</p>'}
  p.boards[0].frames.push(f)
  const link={from:f.id,to:f.id,transition:'none',duration:0,trigger:'click',elementId:'button'}
  p.links.push({...link,id:'open',action:'state',value:'open'},
    {...link,id:'scroll',to:'stale',trigger:'dblclick',action:'scroll',targetElement:'target'},
    {...link,id:'self',action:'navigate',elementId:'target'})
  return {p,f,sel:{boardId:p.boards[0].id,frameId:f.id}}
}

test('D04 copies play independently with shared and state-only IDs, linked/static unchanged',()=>{
  const {p,f,sel}=fixture(), before=structuredClone(p.links)
  for(const kind of ['copy','variant'] as const){
    const id=addFrame(p,sel,kind), copy=getFrame(p,id)!
    const [button,target]=listElements(copy.states!.open)
    assert.notEqual(button.id,'button');assert.notEqual(target.id,'target')
    assert.equal(listElements(copy.html)[0].id,button.id)
    const links=p.links.filter(l=>l.from===id)
    assert.equal(links.length,3)
    assert.ok(links.every(l=>l.to===id))
    assert.equal(new Set(p.links.map(l=>l.id)).size,p.links.length)
    p.flows.push({id,name:'copy',start:id})
    const run=engine(snapshot(p,id)).start(id)
    run.dispatch({trigger:'click',ids:[button.id]})
    assert.equal(run.states.get(id),'open')
    assert.equal(run.dispatch({trigger:'dblclick',ids:[button.id]}).visual?.targetElement,target.id)
    assert.equal(run.dispatch({trigger:'click',ids:[target.id]}).visual?.to,id)
    links[0].value='changed'
    assert.deepEqual(p.links.slice(0,3),before)
  }
  const linked=getFrame(p,addFrame(p,sel,'linked'))!, still=getFrame(p,addFrame(p,sel,'static'))!
  assert.equal(linked.linkedTo,f.id);assert.equal(linked.html,f.html);assert.equal(still.states,undefined)
  assert.ok(!p.links.some(l=>l.from===still.id||l.from===linked.id))
})

test('D04 cross-project internal actions copy; external routes cannot bind by ID coincidence',()=>{
  const {p,f,sel}=fixture(), dest=makeProject('dest'), source={project:p,frameId:f.id}
  const target={boardId:dest.boards[0].id}
  const id=addFrame(dest,target,'copy',source)
  assert.equal(dest.links.filter(l=>l.from===id&&l.to===id).length,3)
  p.links.push({...p.links[2],id:'external',to:id})
  let skipped=0
  const paste=addFrame(dest,target,'copy',source,count=>{skipped=count})
  assert.equal(skipped,1)
  assert.equal(dest.links.filter(l=>l.from===paste&&l.to===paste).length,3)
  assert.ok(!dest.links.some(l=>l.from===paste&&l.to===id))
  p.boards[0].frames.push({...makeFrame('other'),id})
  const same=addFrame(p,sel,'copy')
  assert.ok(p.links.some(l=>l.from===same&&l.to===id))
})
