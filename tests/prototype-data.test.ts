import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {saveProject,loadProject} from '../plugin/projects/index'
import {makeProject,makeFrame} from '../src/model'
import {publish,globalBundles} from '../src/components/libraries'
import {applyTheme,readSystem} from '../src/design-system/tokens'
import {distributable,projectFiles,readProject} from '../src/exchange/project'
import {zip,unzip} from '../src/exchange/archive'
import {viewer} from '../src/exchange/web'
import {snapshot,standalonePrototype,presentationPrototype,closePresentation} from '../src/prototype/export'

function legacy() {
  const p=makeProject('old')
  p.boards[0].frames.push(makeFrame('screen'))
  const data='data:image/png;base64,AAEC/w=='
  p.assets.push({id:'art',kind:'image',name:'private-art',data})
  p.components.push({id:'unused',name:'private-component',library:'custom',html:`<strong>private-source<img src="${data}"></strong>`})
  p.data={count:1,dsLibraries:['private-library'],dsOther:'visible',nested:{dsPublished:'visible'}}
  publish(p,'unused')
  applyTheme(p,{name:'private-theme',variables:[]})
  return p
}

test('D02 legacy metadata stays out of all prototype surfaces, not project archives',async t=>{
  const p=legacy(), before=structuredClone(p)
  t.after(()=>closePresentation(p.id))
  for(const render of [standalonePrototype,viewer,presentationPrototype]) {
    const html=render(distributable(p))
    assert.equal(html.includes('private-'),false)
    assert.ok(html.includes('visible'))
  }
  assert.deepEqual(snapshot(p).data,{count:1,dsOther:'visible',nested:{dsPublished:'visible'}})
  assert.deepEqual(await readProject(unzip(zip(await projectFiles(p)))),before)
  assert.deepEqual(p,before)
})

test('D02 replacing initial values preserves author data and exact user keys through disk and ZIP',async t=>{
  const {replaceSimulationData}=await import('../src/prototype/data')
  const p=legacy(), before=structuredClone(p.data)
  const dir=mkdtempSync(join(process.env.PI_SCRATCH_DIR||tmpdir(),'ds-prototype-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  replaceSimulationData(p,{count:0})
  assert.deepEqual(p.data,{count:0,dsPublished:before.dsPublished,dsVariables:before.dsVariables,dsLibraries:before.dsLibraries})
  const user={count:2,dsLibraries:['runtime'],dsVariables:{active:'runtime'},dsPublished:'mine',dsOther:3,'$designStudio.simulation':'user'}
  replaceSimulationData(p,user)
  await saveProject(join(dir,'project'),p)
  for(const reopened of [await loadProject(join(dir,'project')),await readProject(unzip(zip(await projectFiles(p))))]) {
    assert.deepEqual(snapshot(reopened).data,user)
    assert.equal(readSystem(reopened).active,'private-theme')
    assert.deepEqual(reopened.data.dsLibraries,['private-library'])
    assert.ok(globalBundles(reopened).some(b=>b.root==='unused'))
    assert.deepEqual(reopened,p)
  }
})

test('D02 non-metadata values survive publishing and theme edits',()=>{
  const p=legacy(), user={dsPublished:[{root:'user'}],dsVariables:{themes:[]},dsLibraries:42,dsFoo:true}
  p.data=structuredClone(user)
  assert.deepEqual(snapshot(p).data,user)
  publish(p,'unused')
  applyTheme(p,{name:'edited',variables:[]})
  assert.deepEqual(snapshot(p).data,user)
})
