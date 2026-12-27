import test from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {makeProject,makeFrame,makeBoard,type Link} from '../src/model'
import {engine} from '../src/prototype/engine'
import {bootstrap,snapshot,standalonePrototype} from '../src/prototype/export'

function sample() {
  const p=makeProject('示例')
  p.boards[0].frames.push({...makeFrame('首页','<button data-ds-id="buy">加入购物车</button>'),id:'a',states:{空:'<p>空状态</p>',错误:'<p>错误</p>'}})
  p.boards.push({...makeBoard(),frames:[{...makeFrame('详情'),id:'b'},{...makeFrame('弹窗'),id:'c'}]})
  p.flows=[{id:'one',name:'购物',start:'a',data:{count:0}},{id:'two',name:'支付',start:'b'}]
  p.data={cart:[],pages:{a:{query:'默认'}},count:100}
  return p
}
const click={trigger:'click',ids:['buy','outer']}
const link=(action:string,props:Partial<Link>={}):Link=>({from:'a',id:'action',elementId:'buy',action,to:'b',trigger:'click',transition:'fade',duration:250,...props})

test('DS-41 元素跨板跳转和返回；忽略断链、错误事件、普通箭头与孤立来源',()=>{
  const p=sample()
  p.boards[0].items.push({kind:'arrow',id:'arrow',x:0,y:0,width:30,height:1,text:'',targetId:'b'})
  p.links=[link('navigate',{to:'gone'}),link('navigate',{trigger:'hover'}),link('navigate',{from:'absent'})]
  const run=engine(snapshot(p)).start()
  assert.equal(run.dispatch(click).visual,undefined)
  assert.equal(run.current(),'a')
  assert.equal(run.dispatch({...click,trigger:'hover'}).visual?.to,'b')
  assert.equal(run.current(),'b')
  assert.ok(run.apply(link('back',{from:'b'}),click))
  assert.equal(run.current(),'a')
  assert.equal(run.apply(link('back'),click),false)
})

test('DS-42 购物流程组合数据和条件，页面作用域、状态、输入及重启隔离',()=>{
  const p=sample()
  p.links=[link('set',{value:'count += 1'}),link('set',{value:'cart += $item'}),link('navigate',{value:JSON.stringify({when:'count >= 2',value:''})})]
  const api=engine(snapshot(p)), run=api.start('one')
  assert.deepEqual(run.context().page,{query:'默认'})
  run.dispatch({trigger:'input',ids:[],binding:'page.query',value:'新品'})
  assert.ok(run.apply(link('state',{value:'空'}),click))
  assert.ok(!run.apply(link('state',{value:'失效'}),click))
  assert.equal(run.context().state,'空')
  assert.ok(run.apply(link('state',{value:'错误'}),click))
  assert.equal(run.context().state,'错误')
  run.dispatch({...click,item:{name:'背包'}})
  assert.equal(run.current(),'a')
  run.dispatch({...click,item:{name:'帐篷'}})
  assert.equal(run.current(),'b')
  assert.deepEqual(run.context().page,{})
  assert.deepEqual(run.context().cart,[{name:'背包'},{name:'帐篷'}])
  assert.deepEqual(run.context('a').page,{query:'新品'})
  assert.equal(api.start('two').context().count,100)
  assert.deepEqual(api.start('one').context().cart,[])
  assert.deepEqual(p.data.cart,[])
  assert.equal(api.start('one').context().state,'')
})

test('DS-42 条件不是脚本，拒绝原型链写入和非法算术',()=>{
  const api=engine(snapshot(sample())),run=api.start()
  for(const path of ['__proto__.injected','page.constructor.prototype.injected','page.__proto__.x','cart.9999999']) {
    assert.equal(run.dispatch({trigger:'input',ids:[],binding:path,value:'x'}).changed,false)
  }
  assert.equal(api.condition(run.context(),'alert(1)'),false)
  assert.equal(api.lookup(run.context(),'constructor'),undefined)
  assert.equal(run.apply(link('set',{value:'count += NaN'}),click),false)
  assert.equal(run.context().count,0)
})

test('DS-43 选最近触发源、单一视觉动作、重复浮层防护和逐层关闭',()=>{
  const p=sample()
  p.links=[link('navigate',{elementId:'outer'}),link('overlay'),link('navigate',{to:'c'})]
  const run=engine(snapshot(p)).start()
  assert.equal(run.dispatch(click).visual?.action,'overlay')
  assert.deepEqual(run.layers(),['a','b'])
  assert.ok(run.apply(link('overlay',{from:'b',to:'c'}),click))
  assert.ok(!run.apply(link('overlay',{from:'c'}),click))
  assert.ok(run.apply(link('close',{from:'c'}),click))
  assert.deepEqual(run.layers(),['a','b'])
  assert.ok(run.apply(link('back',{from:'b'}),click))
  assert.ok(!run.apply(link('close'),click))
  assert.deepEqual(run.layers(),['a'])
})

test('DS-43 智能匹配计算平移缩放，缺失、零面积或相同几何回退淡入',()=>{
  const api=engine(snapshot(sample())),rect={x:10,y:12,width:100,height:40}
  assert.equal(api.match({x:15,y:20,width:50,height:120},rect),'translate(5px,8px) scale(0.5,3)')
  assert.equal(api.match(undefined,rect),undefined)
  assert.equal(api.match(rect,rect),undefined)
  assert.equal(api.match(rect,{...rect,width:0}),undefined)
})

test('DS-43 默认文档禁执行用户 JS，授权副本仍阻止外链和危险导航；离线 JSON 不逃逸',()=>{
  const p=sample(),attack='</script><script>window.COMPROMISED=1</script>'
  p.boards[0].frames[0].html=`<p onclick="evil()">ok</p>${attack}<script src="https://invalid.test/x.js"></script><iframe src="https://invalid.test/"/>`
  p.flows[0].name=attack
  p.design='私有工作台说明'
  const doc=snapshot(p).screens[0].pages['']
  assert.match(doc.safe,/script-src 'nonce-/)
  assert.doesNotMatch(doc.safe,/COMPROMISED|onclick|invalid.test/)
  assert.match(doc.authorized!,/COMPROMISED/)
  assert.doesNotMatch(doc.authorized!,/invalid.test|onclick/)
  const file=standalonePrototype(p,'two')
  assert.doesNotMatch(file,/私有工作台说明|allow-same-origin|<script>window.COMPROMISED/)
  const scripts=Array.from(file.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))
  assert.equal(scripts.length,2)
  assert.equal(JSON.parse(scripts[0][1]).flowId,'two')
  assert.doesNotThrow(()=>new Script(scripts[1][1]))
  assert.doesNotThrow(()=>new Script(bootstrap()))
})

test('DS-44 设备方向、安全区、画布回退、流程与空工程',()=>{
  const api=engine(snapshot(sample()))
  assert.deepEqual(api.viewport('phone',true,{width:1,height:1},true),{width:844,height:390,inset:[0,47,34,47]})
  assert.deepEqual(api.viewport('bad',false,{width:500,height:400},true),{width:500,height:400,inset:[0,0,0,0]})
  assert.equal(api.start('two').current(),'b')
  assert.equal(api.start('missing').current(),'a')
  assert.equal(engine(snapshot(makeProject('空'))).start().current(),'')
})
