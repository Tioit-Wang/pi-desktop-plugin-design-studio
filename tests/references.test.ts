import test from 'node:test'
import assert from 'node:assert/strict'
import { makeFrame, makeProject } from '../src/model'
import { createTools } from '../plugin/agent'
import { search } from '../plugin/references'

test('DS-04/29/52 @ 精确名称优先于父节点合并文本；只授予目标读取权限，禁止跨会话重用',async()=>{
  const p=makeProject('周末')
  p.boards[0].frames.push(makeFrame('首页','<main data-ds-id="root">发现<button data-ds-id="cta">探索路线</button></main>'))
  const tools=createTools({list:()=>[p],selection:()=>undefined,save:async()=>{},render:async()=>null})
  const rows=search(tools,[p],'a','探索路线').items
  assert.equal(rows[0].label,'参考 · 探索路线 · cta')
  const ref=rows[0].send.match(/ds:[\w-]+/)![0]
  const read={action:'scope',ref}
  for(const sessionId of ['b','a']){
    const ctx={sessionId,turnId:'turn'}
    tools.started({...ctx,references:[ref]})
    const result=tools.execute('design_query',read,ctx)
    if(sessionId==='b')await assert.rejects(result,/引用已过期/)
    else {
      const scope=await result as {elementIds:string[];writable:boolean}
      assert.deepEqual(scope.elementIds,['cta']);assert.equal(scope.writable,false)
    }
    tools.ended(ctx)
  }
  assert.deepEqual(search(tools,[{...p,archived:true}],'a','首页').items,[])
})
