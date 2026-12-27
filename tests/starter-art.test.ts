import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { starterProjects } from '../src/demos'
import { art } from '../src/demos/art.generated'
import { framesOf } from '../src/model'
import { listElements } from '../src/document'
import { validImage } from '../src/resources/assets/library'
import { projectFiles, readProject } from '../src/exchange/project'
import { pack } from '../plugin/projects/format'
import { snapshot } from '../src/prototype/export'

const groups = {
  'demo-landing':['assembly','inspection','lab'],
  'demo-mobile':['cruise','cinema','market'],
  'demo-admin':['tea','coffee','aroma','teaware'],
} as const

test('生图素材：十张独立 WebP，离线数据与裁切源逐字节一致',()=>{
  assert.deepEqual(Object.keys(art).sort(),Object.values(groups).flat().sort())
  assert.equal(new Set(Object.values(art)).size,10)
  let size=0
  for(const [key,url] of Object.entries(art)){
    const bytes=readFileSync(new URL(`../src/demos/art/${key}.webp`,import.meta.url))
    assert(validImage(url),key)
    assert.equal(url,`data:image/webp;base64,${bytes.toString('base64')}`)
    size+=bytes.length
  }
  assert(size<350*1024,`素材总大小超出离线预算: ${size}`)
})

for(const id of Object.keys(groups) as (keyof typeof groups)[]){
  const build=()=>starterProjects.find(s=>s.id===id)!.create()
  test(`${id}：素材与业务画布真实关联，替代文字及元素可检索，安全快照保留`,()=>{
    const p=build(),frames=framesOf(p).filter(f=>!f.linkedTo&&!f.id.includes('-kit-'))
    const screens=snapshot(p).screens
    const images=frames.flatMap(f=>listElements(f.html).filter(n=>n.tag==='img').map(n=>({f,n})))
    for(const key of groups[id]){
      const data=art[key],assets=p.assets.filter(a=>a.data===data)
      assert.equal(assets.length,1,`${key} 素材注册`)
      assert.equal(assets[0].kind,'image');assert(assets[0].name.trim())
      const uses=images.filter(({n})=>n.attrs.src===data)
      assert(uses.length,`${key} 未用于实体业务页`)
      for(const {f,n} of uses){
        assert(n.id && n.attrs.alt?.trim(),`${key} ${f.id} 缺少可选节点或替代文字`)
        assert(screens.find(s=>s.id===f.id)?.pages[''].safe.includes(data),`${key} 安全预览丢图`)
      }
    }
  })
  test(`${id}：宿主与导出工程使用相同图像文件，重新打开不丢数据`,async()=>{
    const p=build(),disk=pack(p),archive=await projectFiles(p)
    const paths=Array.from(disk.keys()).filter(path=>path.endsWith('.webp'))
    assert.equal(paths.length,groups[id].length)
    for(const path of paths){
      assert(disk.get(path)!.equals(archive.get(path)!))
      assert([...disk].some(([name,bytes])=>name.startsWith('frames/')&&name.endsWith('.html')&&bytes.includes(`../../${path}`)))
    }
    assert.deepEqual(await readProject(archive),p)
  })
}
