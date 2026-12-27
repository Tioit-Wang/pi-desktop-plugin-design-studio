import test from 'node:test'
import assert from 'node:assert/strict'
import {readMessage} from '../src/runtime/protocol'
import {checkedFiles,bytes,unzip,zip,text,MAX_FILES,uniqueName} from '../src/exchange/archive'
import {slices} from '../src/exchange/capture'
import {makeFrame,makeProject} from '../src/model'
import {captureProject} from '../src/workspace/capture'

const sender={} as Window
const context={channel:'fresh',frameId:'art',ids:new Set(['one','two','three','fixed']),locked:new Set(['fixed'])}
function read(data:object,editing=true){
  return readMessage({source:sender,origin:'null',data:{channel:'fresh',frameId:'art',...data}},sender,context,editing)
}
const report={type:'inspect',elementId:'one',rect:{x:-1.5,y:-500,width:3,height:0},scroll:[['',0,500]],issues:[],height:3200}
test('DS-18 stale document cannot use the same WindowProxy after replacement',()=>{
  assert.ok(read({type:'ready'}));assert.equal(read({type:'ready',channel:'previous'}),undefined)
  assert.equal(read({type:'ready',frameId:'other'}),undefined)
})
test('DS-18 read-only views admit measurements but no edits or selections',()=>{
  assert.ok(read(report,false));for(const event of [{type:'text',id:'one',text:'x'},{type:'select',ids:['one']},{type:'move',id:'one',parentId:'two'},{type:'geometry',id:'one',style:{left:'0px'}}])assert.equal(read(event,false),undefined)
})
test('DS-19 fractional and clipped geometry remains valid; unbounded measurements do not',()=>{
  assert.ok(read(report));for(const rect of [{x:Infinity},{y:NaN},{height:-1},{width:1e9},{extra:true}])assert.equal(read({...report,rect:{...report.rect,...rect}}),undefined)
})
test('DS-19 nested scrolling only references current nodes, with a bounded snapshot',()=>{
  const scroll=Array.from({length:128},()=>['two',-2.5,300]);assert.ok(read({...report,scroll}))
  assert.equal(read({...report,scroll:[...scroll,['',0,0]]}),undefined)
  assert.equal(read({...report,scroll:[['deleted',0,2]]}),undefined)
})
test('DS-19 diagnostics reject unrecognized categories and oversized detail',()=>{
  const issue={kind:'image',elementId:'one',message:'x'.repeat(512)}
  assert.ok(read({...report,issues:[issue]}));for(const patch of [{kind:'other'},{message:issue.message+'x'},{elementId:'gone'},{url:'unknown'}])assert.equal(read({...report,issues:[{...issue,...patch}]}),undefined)
})
test('DS-19 measurement styles admit exactly 100 named values and no arbitrary nested payload',()=>{
  const style=Object.fromEntries(Array.from({length:100},(_,i)=>['a'+'x'.repeat(i%50)+(i<50?'a':'b'),'1px']))
  assert.ok(read({...report,style}));assert.equal(read({...report,style:{...style,color:'red'}}),undefined)
  assert.equal(read({...report,style:{color:{value:'red'}}}),undefined)
})
test('DS-22 selection is atomic when a locked, duplicate or stale ID is present',()=>{
  assert.deepEqual(read({type:'select',ids:['two','one']}),{type:'select',ids:['two','one']})
  for(const id of ['one','fixed','gone'])assert.equal(read({type:'select',ids:['one',id]}),undefined)
})
test('DS-23 valid sibling movement does not grant reparenting into a locked container',()=>{
  const move={type:'move',id:'one',parentId:'two',beforeId:'three'};assert.deepEqual(read(move),move)
  for(const patch of [{parentId:'one'},{parentId:'fixed'},{beforeId:'two'},{beforeId:'one'},{beforeId:'gone'}])assert.equal(read({...move,...patch}),undefined)
})
test('DS-23 negative offsets are geometry, negative dimensions and excess precision are not',()=>{
  const send=(style:object)=>read({type:'geometry',id:'one',style});assert.ok(send({left:'-1.333px',top:'-12px',width:'0px'}))
  for(const key of ['width','height','gap','row-gap','column-gap'])assert.equal(send({[key]:'-1px'}),undefined)
  for(const top of ['2.0001px','9999999px','calc(10px)','1px;display:none'])assert.equal(send({top}),undefined)
})
test('DS-23 oversize text rejected without silently truncating Unicode',()=>{
  const text='🍵'.repeat(50000);assert.deepEqual(read({type:'text',id:'one',text}),{type:'text',id:'one',text})
  assert.equal(read({type:'text',id:'one',text:text+'x'}),undefined)
})
const project=makeProject('pixel guard'),frame=makeFrame('sheet','<p>Hello</p>',200,160)
project.boards[0].frames.push(frame)
test('DS-05 element and explicit crop resolutions cannot be combined',async()=>{
  await assert.rejects(captureProject(project,frame.id,1,'id',true,{x:0,y:0,width:1,height:1}),/截图区域无效/)
})
test('DS-05 right and bottom edges are inclusive but not extendible',async()=>{
  const region={x:199,y:159,width:1,height:1}
  await assert.rejects(captureProject(project,frame.id,1,undefined,true,region),/宿主截图不可用/)
  for(const delta of [{x:200},{y:160},{height:NaN},{width:Infinity},{x:-1}])await assert.rejects(captureProject(project,frame.id,1,undefined,true,{...region,...delta}),/截图区域无效/)
})
test('DS-05 fractional preview scale never bypasses the export scale whitelist',async()=>{
  await assert.rejects(captureProject(project,frame.id,.5),/倍率/)
  await assert.rejects(captureProject(project,frame.id,.5,undefined,true),/宿主截图不可用/)
  for(const n of [0.249,2.01,Infinity,NaN])await assert.rejects(captureProject(project,frame.id,n,undefined,true),/倍率/)
})
test('DS-46 fractional dimensions round once, adjacent strips cover every scanline exactly once',()=>{
  assert.throws(()=>slices(800,41000,4),/超限/)
  for(const [w,h,scale] of [[.5,8192.1,1],[3000.2,11000.9,2],[800,12500,4]]){
    let y=0;for(const part of slices(w,h,scale)){
      assert.equal(part.top,y);assert.equal(part.width,Math.ceil(w*scale));assert.ok(part.height*part.width<=24000000);y+=part.height
    }assert.equal(y,Math.ceil(h*scale))
  }
})
test('DS-46 reject over-budget pixel area even when each axis fits',()=>{
  assert.throws(()=>slices(12000,14000,1),/超限/);assert.equal(slices(1000,160000,1).at(-1)?.top,155648)
})
test('DS-45 NFC and case aliases cannot overwrite an imported asset',()=>{
  const data=bytes('data');assert.throws(()=>checkedFiles([['cafe\u0301/logo.svg',data],['CAFÉ/LOGO.svg',data]]),/重复/)
})
test('DS-45 archive reader respects Uint8Array offsets, preserves empty files and Chinese paths',()=>{
  const data=zip(new Map([['工程/界面.html',bytes('<p>雪</p>')],['empty',bytes('')]]));const full=new Uint8Array(data.length+8);full.set(data,3)
  const files=unzip(full.subarray(3,3+data.length));assert.equal(text(files.get('工程/界面.html')!),'<p>雪</p>');assert.equal(files.get('empty')?.length,0)
})
test('DS-45 file-count ceiling enforced before adding an extra entry',()=>{
  const rows=Array.from({length:MAX_FILES},(_,i):[string,Uint8Array]=>[`${i}.txt`,bytes('')]);assert.equal(checkedFiles(rows).size,MAX_FILES)
  assert.throws(()=>checkedFiles([...rows,['next',bytes('x')]]),/过多/)
})
test('DS-47 export names cannot collide with reserved devices or Unicode aliases',()=>{
  const taken=new Set<string>();assert.equal(uniqueName('CON','jpg',taken),'_CON.jpg');assert.equal(uniqueName('cafe\u0301','png',taken),'café.png');assert.equal(uniqueName('CAFÉ','png',taken),'CAFÉ-2.png')
})
