import assert from 'node:assert/strict'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import test from 'node:test'
import { parse } from 'parse5'
import type { DefaultTreeAdapterMap } from 'parse5'

const root = join(import.meta.dirname, '..')
const runtime = join(root, 'dist/runtime')
const read = (dir:string, path:string) => {
  assert.match(path, /^[\w.-]+(?:\/[\w.-]+)*$/)
  let file = dir
  for (const part of path.split('/')) {
    assert.notEqual(part, '..')
    file = join(file, part)
    assert(!lstatSync(file).isSymbolicLink(), file)
  }
  assert(lstatSync(file).isFile(), file)
  const content = readFileSync(file)
  assert(content.length, `empty: ${file}`)
  return content.toString('utf8')
}
const json = (dir:string, path:string) => JSON.parse(read(dir, path))
const source = json(root,'manifest.json')
const pkg = json(root,'package.json')
const entries = ['main.js','composer.mjs','views/index.html','views/start.html','views/presentation.html']

test('DS-01: stable plugin identity, entry points and least-privilege grants', () => {
  assert.equal(source.id,'pi.design.studio')
  assert.equal(source.schemaVersion,1)
  assert.equal(source.version,pkg.version)
  assert.match(source.version,/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/)
  const { views, commands } = source.contributes
  assert.deepEqual(views.map((v:{id:string;placement?:string}) => [v.id,v.placement ?? 'workPanel']),
    [['studio','workPanel'],['library','sidebar']])
  assert.equal(views[0].layout, 'wideSplit')
  assert.equal(views[0].wideSplit, undefined)
  assert.equal(views[1].dockTarget, views[0].id)
  assert.equal(views[1].layout, undefined)
  assert.equal(views[1].wideSplit, undefined)
  assert.deepEqual([source.main,source.renderer,views[0].entry,views[1].entry,source.ui.panel],entries)
  assert.deepEqual(commands.map((c:{id:string})=>c.id),['designStudio.open'])
  assert.deepEqual(source.activationEvents,['onStartup','onCommand:designStudio.open'])
  assert.deepEqual([...source.permissions].sort(),['ui.view','ui.panel','agent.expert','agent.tool.register',
    'session.observe','renderer.extension','fs.read','fs.write'].sort())
  assert.deepEqual(source.fs,{read:{root:'userSelected'},write:{root:'userSelected'}})
  assert.deepEqual(source.rendererActions,['plugin.call','composer.replaceDraft'])
  assert.deepEqual(source.rendererCallMethods,['design.items'])
})

test('DS-54: expert prompts and offline skills resolve from the plugin root', () => {
  const expert = json(root,'expert/manifest.json')
  const version = expert.versions[expert.latest]
  assert(version.skills.length > 0)
  for (const path of [version.promptFile,...version.skills]) assert(read(root,path).trim())
})

function checkHtml(path:string) {
  let executable = false
  function walk(node:DefaultTreeAdapterMap['node']) {
    if ('tagName' in node) {
      const attrs = Object.fromEntries(node.attrs.map(a=>[a.name,a.value]))
      const script = node.tagName === 'script'
      const src = script ? attrs.src : node.tagName === 'link' && ['stylesheet','modulepreload'].includes(attrs.rel) ? attrs.href : undefined
      if (src) {
        assert(!/^(?:\/|[\w+-]+:)/.test(src), `not a relative offline asset: ${src}`)
        read(runtime,posix.join(posix.dirname(path),src.split(/[?#]/)[0]))
      }
      if (script && (src || node.childNodes.some(n=>'value' in n && n.value.trim()))) executable = true
    }
    if ('childNodes' in node) node.childNodes.forEach(walk)
  }
  walk(parse(read(runtime,path)))
  assert(executable, `no script in ${path}`)
}

// A clean checkout has no runtime. In release mode an absent build is a hard error,
// and even an incomplete runtime always registers the full artifact checks.
if (existsSync(runtime) || process.env.DS_REQUIRE_RUNTIME === '1') {
  test('DS-01/54: built runtime matches source manifest and resolves offline assets', () => {
    const built = json(runtime,'manifest.json')
    assert.deepEqual(built,{...source,contributes:{...source.contributes,experts:[json(root,'expert/manifest.json')]}})
    for (const path of entries) {
      if (path.endsWith('.html')) checkHtml(path)
      else assert(read(runtime,path).trim())
    }
    const resources = json(runtime,'resources.json')
    assert.equal(resources.version,pkg.version)
    assert.equal(resources.plugin,pkg.name)
    assert.deepEqual(resources.releaseBlockers,[])
    assert(read(runtime,'NOTICE.txt').includes(pkg.name))
    const expert = json(root,'expert/manifest.json')
    const version = expert.versions[expert.latest]
    for (const path of [version.promptFile,...version.skills]) assert.equal(read(runtime,path),read(root,path))
  })
}
