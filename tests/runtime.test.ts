import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {runInNewContext} from 'node:vm'
import {checkLayout} from '../src/runtime/checks'
import {parse, type DefaultTreeAdapterTypes as Tree} from 'parse5'
import {designDocument,safeDocument} from '../src/runtime/html'
import {runtimeSource} from '../src/runtime/bridge'
import {autoHeight,liveActivity,readMessage} from '../src/runtime/protocol'

function elements(source:string) {
  const list:Tree.Element[]=[]
  function walk(parent:Tree.ParentNode) {
    for (const n of parent.childNodes) if ('tagName' in n) {list.push(n);walk(n)}
  }
  walk(parse(source))
  return list
}
const attr = (n:Tree.Element,name:string)=>n.attrs.find(a=>a.name===name)?.value

test('DS-18 默认预览：解析文档而非正则剥标签，禁止外联、事件、危险导航与嵌套上下文',()=>{
  const html = `<html lang="zh"><head title=">test"><base href="https://example.invalid"><meta http-equiv="refresh" content="0;url=https://example.invalid">
    <link rel="preload" href="https://example.invalid"><style>@import 'https://example.invalid';a{color:var(--primary);background:url("https://example.invalid/bg")}</style></head>
    <body onload="alert(1)"><script>unsafe()</script><iframe srcdoc="bad"></iframe><object data="bad"></object>
    <form action="/upload"><input type="file"><button formaction="/u">ok</button></form><a href="jav&#x61;script:bad()" target="_top" ping="/log">X</a>
    <svg><a xlink:href="https://example.invalid"><set attributeName="href" to="bad"/></a><foreignObject><iframe></iframe></foreignObject></svg>
    <img src="file:///private" srcset="//example.invalid" OnError="unsafe()"><img src="data:text/html,hello"></body></html>`
  const output=safeDocument(html,{primary:'#123456',bad:'</style><script>bad()</script>','x:0;body{':'1'})
  assert.equal(output,safeDocument(html,{primary:'#123456'}))
  assert.match(output,/script-src 'none'/)
  assert.match(output,/default-src 'none'/)
  assert.match(output,/form-action 'none'/)
  assert.match(output,/--primary:#123456/)
  assert.doesNotMatch(output,/example\.invalid|file:|data:text|unsafe\(|<script|<iframe|<object|<base|<link|<set |<foreignobject|http-equiv="refresh"/i)
  const all=elements(output)
  assert.equal(attr(all[0],'lang'),'zh')
  assert.ok(!all.some(n=>n.attrs.some(a=>/^(on|action|formaction|target|ping|href|src)/i.test(a.name))))
  assert.equal(attr(all.find(n=>n.tagName==='input')!,'type'),'text')
})

test('DS-18 数据图片、SVG 局部引用保留；只有显式授权的无桥预览能包含原生脚本',()=>{
  const html='<script>document.title="local"</script><script src="/a.js">bad()</script><script type="speculationrules">{}</script><img src="data:image/png;base64,AQ=="><svg><use href="#shape"/></svg>'
  const result=safeDocument(html,{},true)
  assert.match(result,/data:image\/png;base64,AQ==/)
  assert.match(result,/href="#shape"/)
  assert.match(result,/document.title="local"/)
  assert.doesNotMatch(result,/bad\(|speculationrules|postMessage|\/a\.js/)
  assert.match(result,/connect-src 'none'/)
  assert.doesNotMatch(safeDocument(html,{}),/document.title/)
})

test('DS-18 设计态只运行 nonce 绑定的受控逻辑，重解析后脚本完整且可编译',()=>{
  const nonce='0123456789abcdef',code=runtimeSource('channel','home')
  const doc=designDocument('<script nonce="0123456789abcdef">bad()</script><div data-ds-id="a" data-ds-locked><span data-ds-id="b"></span></div><p data-ds-id="b"></p>',{},nonce,code)
  const scripts=elements(doc.source).filter(n=>n.tagName==='script')
  assert.equal(scripts.length,1)
  assert.equal(attr(scripts[0],'nonce'),nonce)
  assert.ok(doc.source.includes(`script-src 'nonce-${nonce}'`))
  assert.doesNotMatch(doc.source,/bad\(\)/)
  assert.deepEqual([...doc.ids],['a','b'])
  assert.deepEqual([...doc.locked],['a','b'])
  const text=scripts[0].childNodes[0]
  assert.ok('value' in text)
  assert.equal(text.value,code)
  assert.doesNotThrow(()=>new Script(text.value))
  assert.throws(()=>designDocument('',{},'bad"',code))
})

const channel='private', frameId='home', source={} as Window
const ctx={channel,frameId,ids:new Set(['a','b','c']),locked:new Set(['c'])}
function receive(data:Record<string,unknown>,editing=true,origin='null',sender=source) {
  return readMessage({origin,source:sender,data:{channel,frameId,...data}},source,ctx,editing)
}
test('DS-18 / DS-23 必须匹配来源窗口、独立源、通道、目标和写权限；拒绝额外字段与 CSS 注入',()=>{
  const text={type:'text',id:'a',text:'<b>纯文本</b>'}
  assert.deepEqual(receive(text),text)
  assert.equal(receive(text,false),undefined)
  assert.equal(receive(text,true,'https://host'),undefined)
  assert.equal(receive(text,true,'null',{} as Window),undefined)
  for (const patch of [{channel:'other'},{frameId:'other'},{id:'absent'},{id:'c'},{text:4},{html:'x'},{type:'callHost'}]) assert.equal(receive({...text,...patch}),undefined)
  for (const style of [{width:'url(bad)'},{height:'-1px'},{position:'fixed'},{opacity:'0'},{top:'0px;left:1px'}]) assert.equal(receive({type:'geometry',id:'a',style}),undefined)
  assert.ok(receive({type:'geometry',id:'a',style:{width:'20.5px',top:'-10px',position:'relative',gap:'10px'}}))
  assert.ok(receive({type:'move',id:'a',parentId:'b',beforeId:'c'}))
  assert.equal(receive({type:'move',id:'a',parentId:'a'}),undefined)
  assert.equal(receive({type:'move',id:'a',parentId:'c'}),undefined)
  assert.ok(receive({type:'select',ids:['a','b']}))
  assert.equal(receive({type:'select',ids:['a','a']}),undefined)
})

test('DS-19 只接受有界测量、样式、真实目标的问题和滚动位置；只读时也可检查',()=>{
  const report={type:'inspect',elementId:'a',rect:{x:-10.5,y:20,width:100,height:40},height:2500,style:{'font-size':'14px'},scroll:[['',0,100],['a',15,10]],issues:[{kind:'image',elementId:'a',message:'图片未加载'}]}
  assert.ok(receive(report,false))
  for (const patch of [{rect:{...report.rect,width:NaN}},{rect:{...report.rect,height:-1}},{style:{color:3}},{scroll:[['alien',0,1]]},{issues:[{kind:'image',elementId:'none',message:'x'}]},{height:Infinity}]) assert.equal(receive({...report,...patch}),undefined)
  assert.equal(autoHeight(1300.1,844,0),1301)
  assert.equal(autoHeight(844,844,0),undefined)
  assert.equal(autoHeight(900,844,2),undefined)
  assert.equal(autoHeight(0,844,0),undefined)
})

test('DS-30 只展示相同项目和画布的真实近期事件，丢弃过期与错误时间',()=>{
  const activity={agent:'UI',action:'调整标题',projectId:'p',frameId,elementId:'a',time:10000}
  assert.equal(liveActivity(activity,'p',frameId,10001)?.elementId,'a')
  assert.equal(liveActivity(activity,'p','other',10001),undefined)
  assert.equal(liveActivity(activity,'q',frameId,10001),undefined)
  assert.equal(liveActivity(activity,'p',frameId,16000),undefined)
  assert.equal(liveActivity(activity,'p',frameId,1000),undefined)
  assert.equal(liveActivity(undefined,'p',frameId,10001),undefined)
})

test('DS-19 运行时实测规则：中心覆盖、纯色对比、溢出、坏图、隐藏和忽略',()=>{
  class ImageStub {}
  const defaults={display:'block',visibility:'visible',opacity:'1',mixBlendMode:'normal',backgroundImage:'none',backgroundColor:'rgb(255, 255, 255)',color:'rgb(230, 230, 230)',fontSize:'16px',overflowX:'hidden',overflowY:'visible'}
  function element(id:string,visible=true,ignore='') {
    return {getAttribute:()=>id,checkVisibility:()=>visible,getBoundingClientRect:()=>({left:0,top:0,width:40,height:20,right:40}),
      closest:(q:string)=>q==='[data-ds-ignore]' && ignore ? {getAttribute:()=>ignore}:null,hasAttribute:()=>true,contains:()=>false,
      clientWidth:40,scrollWidth:100,clientHeight:20,scrollHeight:20,childNodes:[{nodeType:3,textContent:'标题'}]}
  }
  const text=element('text'),cover=element('cover'),hidden=element('hidden',false),skip=element('skip',true,'all')
  const image=Object.assign(new ImageStub(),element('image',true,'contrast overflow'),{complete:true,naturalWidth:0})
  const issues=runInNewContext(`(${checkLayout.toString()})(nodes)`,{
    __name:(f:unknown)=>f,HTMLImageElement:ImageStub,nodes:[text,hidden,skip,image],scrollX:0,innerWidth:390,innerHeight:844,
    getComputedStyle:()=>defaults,document:{documentElement:{clientWidth:390},elementsFromPoint:()=>[cover,text]}
  }) as {elementId:string;kind:string}[]
  assert.deepEqual(Array.from(issues,i=>`${i.elementId}:${i.kind}`),['text:overflow','text:contrast','text:occluded','image:image'])
})
