import test from 'node:test'
import assert from 'node:assert/strict'
import {releaseWarm,schedule,type Level} from '../src/board/schedule'
import {makeFrame} from '../src/model'

test('DS-10 清理仅释放 Warm，不清除选区和可见内容，重复清理幂等',()=>{
  const states=new Map<string,Level>([['a','Active'],['b','Live'],['c','Warm'],['d','Preview'],['e','Suspended']])
  assert.equal(releaseWarm(states),1)
  assert.deepEqual([...states.values()],['Active','Live','Suspended','Preview','Suspended'])
  assert.equal(releaseWarm(states),0)
})

test('DS-10 释放后的离屏画布不因历史最近编辑自动复活，回到视口时重建',()=>{
  const frame={...makeFrame('目标','<p>保留</p>',160,100),x:0,y:0}
  const initial=structuredClone(frame)
  const outside={x:3000,y:0,width:500,height:500}
  const warm=schedule([frame],outside,1,undefined,new Map([[frame.id,'Live']]),[],[frame.id])
  assert.equal(releaseWarm(warm),1)
  const cold=schedule([frame],outside,1,undefined,warm,[],[frame.id])
  assert.equal(cold.get(frame.id),'Suspended')
  assert.equal(schedule([frame],{...outside,x:0},1,undefined,cold).get(frame.id),'Live')
  assert.deepEqual(frame,initial)
})
