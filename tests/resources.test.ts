import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guides,templates} from '../src/resources/templates'
import {platforms,styles,metrics,specimen} from '../src/resources/styles/catalog'
import {pack,unpack,instantiate,installed,loadShelf,inventory} from '../src/resources/templates/packages'
import {kits} from '../src/components/catalog'
import {validateProject} from '../src/core/validate'
import {framesOf} from '../src/model'
import {listElements,normalizeHtml} from '../src/document'

test('DS-36 离线模板包含可编辑节点，移动购物流程目标和热区真实存在',()=>{
  assert.deepEqual(new Set(templates.map(t=>t.category)),new Set(['项目','页面','布局']))
  for(const t of templates){
    const p=validateProject(t.create())
    assert.notEqual(p.id,t.create().id)
    for(const f of framesOf(p)){
      assert.doesNotMatch(f.html,/https?:|<script|@import/i)
      assert.ok(listElements(normalizeHtml(f.html)).length>8)
    }
    for(const l of p.links){
      assert.ok(framesOf(p).some(f=>f.id===l.to))
      assert.ok(listElements(normalizeHtml(framesOf(p).find(f=>f.id===l.from)!.html)).some(e=>e.id===l.elementId))
    }
  }
  const shop=templates[0].create()
  assert.equal(shop.links.length,4);assert.equal(shop.flows[0].start,framesOf(shop)[0].id)
})
test('DS-36 快照与原件独立，重建关联视口、交互、流程和分组引用',()=>{
  const p=templates[0].create(),[a,b]=framesOf(p)
  a.html=a.html.replace('手心的一点暖','陶器展');b.linkedTo=a.id;a.sectionId='group'
  p.boards[0].items.push({id:'group',kind:'section',x:0,y:0,width:1200,height:900,text:'组'})
  const saved=pack(p,'展览','个人'),[loaded]=loadShelf(JSON.stringify([saved]))
  const copy=instantiate(loaded),[aa,bb]=framesOf(copy)
  assert.notEqual(aa.id,a.id);assert.equal(bb.linkedTo,aa.id);assert.equal(aa.sectionId,copy.boards[0].items[0].id)
  assert.equal(copy.links[0].to,bb.id);assert.equal(copy.links[0].from,aa.id);assert.equal(copy.flows[0].start,aa.id)
  aa.html='';assert.match(framesOf(instantiate(saved))[0].html,/陶器展/);assert.doesNotMatch(templates[0].preview,/陶器展/)
})
test('DS-37 平台尺寸、触控与安全区可独立组合，风格有离线样板',()=>{
  assert.equal(platforms.length,7)
  for(const p of platforms)for(const s of styles){
    const html=specimen(p,s)
    assert.ok(html.includes(`--safe-top:${metrics(p)['safe-top']}`));assert.ok(html.includes(`--touch-size:${p.touch}px`))
    assert.ok(html.includes(s.tokens.primary));assert.doesNotMatch(html,/https?:|<script|@import/i)
    assert.ok(listElements(normalizeHtml(html)).some(n=>n.tag==='button'))
  }
})
test('DS-40 逐资源声明与实际目录一致，防重复、缺失来源和许可',()=>{
  const ids=new Set(inventory.map(r=>r.id));assert.equal(ids.size,inventory.length)
  for(const r of [...templates,...guides,...styles,...platforms])assert.ok(ids.has(r.id))
  for(const k of kits)assert.ok(ids.has('kit-'+k.id))
  for(const r of inventory)assert.ok(r.offline&&r.source&&r.version&&r.license&&r.coverage)
})
test('DS-36 DS-40 错误路径、许可、断链、版本和降级拒绝，升级不影响旧项目',()=>{
  const b=pack(templates[0].create(),'原件','个人'),old=instantiate(b)
  for(const bad of [{version:2},{license:' '},{source:null},{release:-1},{files:{...b.files,'../evil':{}}},{files:{'/tmp/x':{}}}])assert.throws(()=>unpack(JSON.stringify({...b,...bad})))
  const broken=structuredClone(b);broken.files['project.json'].links[0].to='missing'
  assert.throws(()=>unpack(JSON.stringify(broken)),/目标/)
  const upgrade={...b,name:'新版',release:2},next=installed([b],upgrade)
  assert.equal(old.name,'原件');assert.equal(next[0].name,'新版');assert.throws(()=>installed(next,b),/降级/)
})
