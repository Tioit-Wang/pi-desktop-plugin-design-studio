import assert from 'node:assert/strict'
import test from 'node:test'
import { starterProjects } from '../src/demos'
import { starterInfo } from '../src/demos/catalog'
import { framesOf, getFrame } from '../src/model'
import { validateProject, applyChange } from '../src/core'
import { listElements, patchElement, validateHtml } from '../src/document'
import { renderInstance } from '../src/components/instances'
import { validImage, referenced } from '../src/resources/assets/library'
import { projectFiles, readProject } from '../src/exchange/project'
import { pack, unpack } from '../plugin/projects/format'
import { engine } from '../src/prototype/engine'
import { snapshot } from '../src/prototype/export'

const expected = [
  ['demo-landing','企业落地页','lp-start'],
  ['demo-mobile','手机软件（手机参考）','mb-start'],
  ['demo-admin','企业中台','ad-start'],
] as const

test('预置项目：三个独立稳定标识，名称、顺序和首页目录一致', () => {
  assert.deepEqual(starterProjects.map(d => d.id), expected.map(([id]) => id))
  for (const [id,name] of expected) {
    assert.equal(starterInfo(id)?.name,name)
    assert(starterInfo(id)?.description.trim())
  }
  assert.equal(starterInfo('demo-other'),undefined)
})

for (const [id,name,entry] of expected) {
  const create = () => starterProjects.find(d => d.id === id)!.create()
  test(`${name}：可编辑且互不共享可变数据，主组件与素材真实引用`, () => {
    const p = create(), frames = framesOf(p)
    assert.equal(p.id,id); assert.equal(p.name,name); assert.equal(p.revision,0)
    assert.deepEqual(p, validateProject(p))
    assert(p.boards.length >= 2 && p.boards.every(b => b.frames.length > 0))
    assert(frames.length >= 5 && p.components.length && p.assets.length && p.design.trim())
    assert(Object.keys(p.tokens).length && p.boards.some(b => b.items.length))
    const used = new Set<string>()
    for (const f of frames) {
      assert.deepEqual(validateHtml(f.html),[],f.name)
      assert.doesNotMatch(f.html, /<script\b|\son\w+=|(?:src|href)\s*=\s*["']https?:|@import\s/i)
      if (f.linkedTo) assert.equal(f.html,getFrame(p,f.linkedTo)?.html, f.name)
      const nodes = listElements(f.html)
      assert(nodes.length > 0 && nodes.every(n => n.id))
      assert.equal(new Set(nodes.map(n => n.id)).size,nodes.length)
      for (const n of nodes) if (n.attrs['data-ds-component']) used.add(n.attrs['data-ds-component'])
    }
    assert(used.size > 0)
    for (const key of used) assert(p.components.some(c => c.id === key),key)
    for (const def of p.components) assert(renderInstance(def,undefined,p.components).includes('data-ds-component'))
    for (const asset of p.assets) assert(validImage(asset.data),asset.name)
    assert(p.assets.some(a => referenced(p,a) && frames.some(f => f.html.includes(a.data))))
    const first=frames[0]
    const updated=applyChange(p,d=>{
      getFrame(d,first.id)!.html=patchElement(first.html,entry,{attrs:{'data-ds-name':'独立编辑'}})
    })
    assert.equal(updated.revision,1)
    assert.match(framesOf(updated)[0].html,/独立编辑/)
    p.boards[0].frames.length=0;p.assets.length=0
    const clean=create()
    assert(clean.boards[0].frames.length>0 && clean.assets.length>0)
    assert.doesNotMatch(framesOf(clean)[0].html,/独立编辑/)
  })

  test(`${name}：原型触发器、目标与流程均可解析，首个入口可执行`, () => {
    const p=create(), frames=framesOf(p), rules=engine(snapshot(p))
    assert(p.flows.length >= 2)
    assert.equal(p.flows[0].start,frames[0].id)
    for(const flow of p.flows) {
      assert(rules.screen(flow.start),flow.name)
      assert(p.links.some(l=>l.from===flow.start),`无交互的流程入口：${flow.name}`)
    }
    const targets=new Map(frames.map(f=>[f.id,new Set([f.html,...Object.values(f.states??{})].flatMap(html=>{
      assert.deepEqual(validateHtml(html),[],`无效页面或状态：${f.id}`)
      return listElements(html).map(n=>n.id)
    }))]))
    for(const link of p.links) {
      const source=getFrame(p,link.from)
      assert(source,link.id)
      assert(Object.hasOwn(rules.triggers,link.trigger),link.trigger)
      assert(Object.hasOwn(rules.actions,link.action),link.action)
      assert(Object.hasOwn(rules.transitions,link.transition),link.transition)
      if(link.elementId)assert(targets.get(source.id)?.has(link.elementId),`${link.id}: ${link.elementId}`)
      if(link.action==='scroll')assert(link.targetElement && targets.get(source.id)?.has(link.targetElement),`${link.id}: 滚动目标不存在`)
      if(link.action==='navigate'||link.action==='overlay') assert(getFrame(p,link.to),link.id)
      if(link.action==='state') {
        const key=rules.options(link).value
        assert(!key || Object.hasOwn(source.states??{},key),`${link.id}: ${key}`)
      }
    }
    const start=rules.start().dispatch({trigger:'click',ids:[entry]})
    assert(start.visual || start.changed,`${entry} 没有触发交互`)
  })

  test(`${name}：磁盘格式与浏览器交付文件完整往返，素材和流程不丢失`,async()=>{
    const p=create(), disk=pack(p)
    const loaded=unpack({read:path=>disk.get(path)})
    assert.deepEqual(loaded.issues,[]);assert.equal(loaded.external,false)
    assert.deepEqual(loaded.project,p)
    assert.deepEqual(await readProject(await projectFiles(p)),p)
  })
}
