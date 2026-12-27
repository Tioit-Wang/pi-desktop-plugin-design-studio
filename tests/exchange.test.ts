import test from 'node:test'
import assert from 'node:assert/strict'
import {zipSync} from 'fflate'
import {makeFrame,makeProject,framesOf} from '../src/model'
import {bytes,checkedFiles,MAX_FILE,required,text,uniqueName,unzip,zip} from '../src/exchange/archive'
import {importFiles,snippet,resolveLocal} from '../src/exchange/import'
import {adaptDesign} from '../src/exchange/design'
import {distributable,projectFiles,readProject} from '../src/exchange/project'
import {developmentRef,getBaseline,handoff,pinBaseline} from '../src/exchange/handoff'
import {singleHtml,site,viewer} from '../src/exchange/web'
import {slices,vectorSvg} from '../src/exchange/capture'
import {pack,unpack} from '../plugin/projects/format'

function fixture() {
  const p=makeProject('示例')
  p.tokens={brand:'#223344'}
  p.boards[0].frames.push({...makeFrame('首页','<button data-ds-component="cta" data-ds-id="action">开始</button>'),id:'one'}, {...makeFrame('详情','<h1 data-ds-id="title">详情</h1>'),id:'two'})
  p.components.push({name:'按钮',id:'cta',html:'<button style="color:var(--brand)">开始</button>',library:'local'})
  return p
}
const folder=()=>new Map([
  ['index.html',bytes('<link rel="stylesheet" href="css/a.css"><a href="sub/about.html?x=1#info">关于</a><img src="logo.svg"><script>throw Error()</script>')],
  ['sub/about.html',bytes('<a href="../index.html">返回</a>')],
  ['css/a.css',bytes('@import "b.css";body{background:url(../logo.svg)}')],
  ['css/b.css',bytes('a{color:green}')],
  ['logo.svg',bytes('<svg width="16" height="16"><circle cx="8" cy="8" r="4"/></svg>')]
])

test('DS-45 目录递归依赖、CSS 相对路径与往返页面交互，不改原数据',async()=>{
  const input=folder(), original=structuredClone(input), {project,warnings}=await importFiles(input)
  assert.deepEqual(input,original)
  const [a,b]=framesOf(project)
  assert.equal(project.assets.length,1);assert.match(a.html,/a\{color:green\}/);assert.equal(a.html.split('data:image/svg+xml;base64,').length,3)
  assert.deepEqual(project.links.map(l=>[l.from,l.to]),[[a.id,b.id],[b.id,a.id]])
  assert.ok(project.links.every(l=>l.elementId));assert.ok(warnings.join().includes('脚本'))
  assert.match(a.html,/<script>/);assert.doesNotMatch(singleHtml(project,a),/<script>|throw Error/)
  assert.equal(resolveLocal('a/b.html','../c%20d.png'),'c d.png');assert.equal(resolveLocal('a','https://x/'),undefined)
  const {project:fragment}=await snippet('<article>片段</article>','article{color:red}')
  assert.match(framesOf(fragment)[0].html,/article\{color:red\}/)
})
test('DS-45 路径越界、重名、体积、CRC、CSS 循环和主动 SVG 拒绝',async()=>{
  for(const path of ['../a','C:/a','/x','a\\b','a/../b','CON.txt','a/./b','__proto__']) assert.throws(()=>unzip(zipSync({[path]:bytes('x')})))
  assert.throws(()=>resolveLocal('index.html','%2e%2e/a'))
  assert.throws(()=>checkedFiles([['a',bytes('')],['A',bytes('')]]))
  assert.throws(()=>checkedFiles([['a',new Uint8Array(MAX_FILE+1)]]))
  const corrupt=zipSync({'a':bytes('text')},{level:0});corrupt[31]^=1;assert.throws(()=>unzip(corrupt))
  const loop=folder();loop.set('css/b.css',bytes('@import "a.css";'));await assert.rejects(importFiles(loop),/循环/)
  await assert.rejects(importFiles(new Map([['a.svg',bytes('<svg onload="x()"></svg>')]])),/SVG/)
  await assert.rejects(importFiles(new Map([['bad.fig',bytes('bin')]])),/二进制/)
})
test('DS-45 Figma、Sketch、Penpot 保留真实尺寸和转义文本，明确报告损耗',()=>{
  const box={x:0,y:0,width:430,height:500}, literal='<script>bad()</script>'
  const cases=[{document:{children:[{type:'CANVAS',children:[{absoluteBoundingBox:box,children:[{type:'TEXT',characters:literal}]}]}]}},
    {_class:'page',layers:[{frame:box,layers:[{_class:'text',attributedString:{string:literal}}]}]},
    {objects:{a:{id:'a',type:'frame',...box,shapes:['b']},b:{type:'text',content:{children:[{text:literal}]}}}}]
  for(const sample of cases) {
    const {project,warnings}=adaptDesign(sample),f=framesOf(project)[0]
    assert.equal(f.width,430);assert.equal(f.height,500);assert.match(f.html,/&lt;script&gt;/);assert.match(warnings.join(),/有损转换/)
  }
})
test('DS-46 倍率、长页完整切片、文件名冲突、被动矢量和字体授权',()=>{
  const parts=slices(390,9000,2);assert.equal(parts[0].width,780);assert.equal(parts.reduce((n,p)=>n+p.height,0),18000)
  assert.equal(parts.at(-1)!.top+parts.at(-1)!.height,18000);assert.throws(()=>slices(390,844,0));assert.throws(()=>slices(50000,50000,2))
  const used=new Set<string>();assert.equal(uniqueName('a:b','png',used),'a-b.png');assert.equal(uniqueName('A/B','png',used),'A-B-2.png')
  const vector=makeFrame('矢量','<svg data-ds-id="logo" width="16" height="20"><rect width="16" height="20"/></svg>')
  assert.match(vectorSvg(vector,'logo',2)!,/width="32"/);vector.html=vector.html.replace('rect ','rect onload="bad()" ');assert.equal(vectorSvg(vector,'logo',1),undefined)
  const p=fixture();p.assets.push({id:'f',name:'Font',kind:'font',data:'data:font/woff;base64,AAAA'})
  assert.equal(distributable(p).assets.length,0);assert.equal(p.assets.length,1)
  framesOf(p)[0].html+='<style>@font-face{src:url(data:font/woff;base64,AAAA)}</style>';assert.throws(()=>distributable(p),/许可/)
})
test('DS-47 工程 ZIP 与磁盘包双向互通，保留真实源、素材、关联和校验',async()=>{
  const {project:p}=await importFiles(folder())
  const f=framesOf(p)[0];p.boards[0].frames.push({...f,id:'linked',linkedTo:f.id})
  const files=unzip(zip(await projectFiles(p)))
  assert.deepEqual(await readProject(files),p);assert.ok(!files.has('frames/linked/index.html'))
  assert.match(text(required(files,`frames/${f.id}/index.html`)),/\.\.\/\.\.\/assets\//)
  const fromBrowser=unpack({read:name=>files.has(name)?Buffer.from(required(files,name)):undefined})
  assert.deepEqual(fromBrowser.project,p);assert.equal(fromBrowser.external,false)
  assert.deepEqual(await readProject(pack(p)),p)
  files.set('DESIGN.md',bytes('changed'));await assert.rejects(readProject(files),/校验/)
})
test('DS-47 静态目录重新导入导航、查看器隔离与注入安全',async()=>{
  const {project:p}=await importFiles(folder());p.name='</title><script>attack()</script>'
  const files=site(p);assert.match(text(required(files,'index.html')),/href="page-/)
  const again=await importFiles(files);assert.equal(again.project.links.length,2)
  const s=viewer(p);assert.ok(s.includes('只读查看器'));assert.ok(s.includes("setAttribute('sandbox','')"));assert.doesNotMatch(s,/<script>attack\(\)|allow-same-origin/)
})
test('DS-48 引用固定版本；令牌到组件到实例传递影响，仅交付相关文件和删除清单',()=>{
  const p=fixture();pinBaseline(p);p.tokens.brand='red';p.revision++
  const base=getBaseline(p.id)!,ref=JSON.parse(developmentRef(base,{boardId:base.boards[0].id,frameId:'one'}))
  assert.equal(ref.revision,0);assert.equal(ref.readOnly,true);assert.equal(base.tokens.brand,'#223344')
  const {files,report}=handoff(p,base)
  assert.deepEqual(report.changed,['tokens/brand.json']);assert.deepEqual(report.affected.sort(),['components/cta.json','frames/one.html'])
  assert.equal(files.size,4);assert.ok(!files.has('frames/two.html'));assert.deepEqual(handoff(p,p).report.changed,[])
  p.boards[0].frames.pop();assert.deepEqual(handoff(p,base).report.removed,['frames/two.html','specs/two.json'])
  assert.throws(()=>handoff(p,fixture()),/基准/)
})
