import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { spawnSync } from 'node:child_process'
import { makeProject, makeFrame } from '../src/model'
import {
  saveProject, loadProject, watchProject, loadProjectWithStatus, saveProjectAtBaseline, repairProject,
  createSnapshot, nameSnapshot, listSnapshots, restoreSnapshot, snapshotUsage, cleanupSnapshots,
} from '../plugin/projects/index'

function fixture(t: TestContext) {
  const base = fs.mkdtempSync(join(fs.realpathSync(process.env.PI_SCRATCH_DIR || tmpdir()), 'ds-files-'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 3 }))
  const root = join(base, '工程 A'), other = join(base, 'B'), storage = join(base, 'history')
  const p = makeProject('离线项目')
  const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><text>山</text></svg>')
  p.assets.push({ id: 'a', kind: 'svg', name: '../../../unsafe', data: svg },
    { id: 'b', kind: 'image', name: '../../../unsafe', data: 'data:image/png;base64,AAEC/w==' })
  p.boards[0].id = 'mobile'
  p.boards[0].frames.push({ ...makeFrame('同名', `<img src="${svg}"><style>div{background:url(${p.assets[1].data})}</style>`), id: 'login' },
    { ...makeFrame('同名', '<h1>详情</h1>'), id: 'detail' })
  p.components.push({id:'comp', name:'组件', html:`<img src="${svg}">`, library:'custom'})
  p.design = '# 设计说明\n'
  p.tokens = { primary: '#123456' }
  p.data = { key: [1,'模拟数据'] }
  return { root, other, storage, p, html: join(root, 'frames/login/index.html'), index: join(root, 'project.json') }
}

test('DS-06 开放目录跨目录复制、同名独立、关联共享、可读源码与二进制相对引用', async t => {
  const { root, other, p, html, index } = fixture(t)
  p.boards[0].frames.push({...p.boards[0].frames[0], id:'wide', linkedTo:'login', width:1200})
  await saveProject(root, p)
  assert.doesNotMatch(fs.readFileSync(index,'utf8'), /data:image|<img|模拟数据|#123456/)
  assert.match(fs.readFileSync(html,'utf8'), /src="\.\.\/\.\.\/assets\/a.svg"/)
  assert.match(fs.readFileSync(html,'utf8'), /url\(\.\.\/\.\.\/assets\/b.png\)/)
  assert.deepEqual(fs.readFileSync(join(root, 'assets/b.png')), Buffer.from([0,1,2,255]))
  assert.equal(fs.existsSync(join(root, 'frames/wide/index.html')), false)
  assert.equal(fs.readFileSync(join(root,'DESIGN.md'),'utf8'), p.design)
  assert.ok(!fs.readdirSync(root).some(s => s.startsWith('.ds-')))
  await fs.promises.cp(root, other, {recursive:true})
  assert.deepEqual(await loadProject(other), p)
  fs.writeFileSync(html,'<header>外改</header>')
  const updated = await loadProject(root)
  assert.equal(updated.boards[0].frames[2].html, '<header>外改</header>')
  assert.deepEqual(await loadProject(other), p)
})

test('DS-06 DS-08 旧版只在保存时迁移，拒绝未来版本、坏索引和路径伪造', async t => {
  const { root, index, p } = fixture(t)
  fs.mkdirSync(root)
  const old = JSON.stringify({version:0, id:p.id, name:'legacy', frames:p.boards[0].frames})
  fs.writeFileSync(index, old)
  const legacy = await loadProject(root)
  assert.equal(legacy.version,1)
  assert.equal(fs.readFileSync(index,'utf8'), old)
  await saveProject(root, {...legacy, revision:2}, 0)
  assert.equal((await loadProject(root)).revision, 2)
  const manifest = JSON.parse(fs.readFileSync(index,'utf8'))
  for (const malformed of ['{', JSON.stringify({...manifest, version:9}), JSON.stringify({...manifest, design:'../private.md'}),
    JSON.stringify({...manifest, boards:[{id:'ok',path:'C:/private'}]})]) {
    fs.writeFileSync(index, malformed)
    await assert.rejects(loadProject(root))
    await assert.rejects(saveProject(root, {...p,revision:4}, 2))
    assert.equal(fs.readFileSync(index,'utf8'), malformed)
  }
})

test('DS-03 DS-06 拒绝相对根、保留名、大小写冲突、目录链接、硬链接与越界 id', async t => {
  const { root, other, p, html } = fixture(t)
  await assert.rejects(saveProject('../invalid', p))
  for (const id of ['../no','NUL','a:b','a\\b','LOGIN']) {
    const bad = structuredClone(p)
    bad.boards[0].frames[1].id = id
    await assert.rejects(saveProject(root,bad))
  }
  fs.mkdirSync(other)
  fs.symlinkSync(other, root, 'junction')
  await assert.rejects(saveProject(root,p), /link/)
  assert.throws(() => watchProject(root, () => {}), /link/)
  fs.unlinkSync(root)
  fs.mkdirSync(root)
  const frames = join(root,'frames')
  fs.symlinkSync(other, frames, 'junction')
  await assert.rejects(saveProject(root,p), /link/)
  assert.deepEqual(fs.readdirSync(other), [])
  fs.unlinkSync(frames)
  await saveProject(root,p)
  const privateFile = join(other,'outside.html')
  fs.writeFileSync(privateFile,'private')
  fs.unlinkSync(html)
  fs.linkSync(privateFile, html)
  await assert.rejects(loadProject(root), /link/)
  await assert.rejects(saveProject(root,{...p,revision:1},0), /link/)
  assert.equal(fs.readFileSync(privateFile,'utf8'),'private')
})

test('DS-08 新建不覆盖，跳版本、并发写、同版本外改和独立编辑器基线保护', async t => {
  const { root, p, html } = fixture(t)
  await saveProject(root,p)
  await assert.rejects(saveProject(root,p), /conflict/)
  await assert.rejects(saveProject(root,p,0), /revision/)
  await assert.rejects(saveProject(root,{...p,id:'other',revision:1},0), /revision/)
  const writes = await Promise.allSettled([saveProject(root,{...p,revision:5},0), saveProject(root,{...p,revision:8},0)])
  assert.deepEqual(writes.map(w => w.status), ['fulfilled','rejected'])
  const dirty = await loadProjectWithStatus(root)
  fs.writeFileSync(html,'<h1>外改</h1>')
  await assert.rejects(saveProject(root,{...p,revision:7},5), /conflict/)
  const remote = await loadProjectWithStatus(root)
  await assert.rejects(saveProjectAtBaseline(root,{...p,revision:7},5,dirty.baseline), /conflict/)
  await saveProjectAtBaseline(root,{...remote.project,revision:8,design:'新'},5,remote.baseline)
  assert.equal(fs.readFileSync(html,'utf8'),'<h1>外改</h1>')
  assert.equal((await loadProject(root)).design, '新')
})

test('DS-06 DS-08 隔离缺失页和坏 UTF-8，缺失素材不丢其他页、禁止占位覆盖', async t => {
  const { root, p, html } = fixture(t)
  await saveProject(root,p)
  fs.unlinkSync(html)
  fs.unlinkSync(join(root, 'assets/b.png'))
  const { project, issues, baseline } = await loadProjectWithStatus(root)
  assert.equal(issues.length,2)
  assert.equal(project.boards[0].frames[1].html, '<h1>详情</h1>')
  assert.match(project.boards[0].frames[0].html,/缺失/)
  await assert.rejects(saveProject(root,{...p, revision:1},0), /conflict/)
  fs.writeFileSync(html,Buffer.from([0xff]))
  const broken = await loadProjectWithStatus(root)
  assert.ok(broken.issues.some(i => i.reason === 'invalid'))
  await assert.rejects(repairProject(root,{...p,revision:1},0,baseline), /conflict/)
  await repairProject(root,{...p,revision:1},0,broken.baseline)
  assert.deepEqual(await loadProject(root),{...p,revision:1})
})

test('DS-03 DS-08 两个目录自写静默、外部增删改通知、监听可释放', async t => {
  const { root, other, p, html } = fixture(t)
  await saveProject(root,p)
  await saveProject(other,p)
  let a = 0, b = 0
  const off = watchProject(root, () => a++)
  const stop = watchProject(other, () => b++)
  t.after(() => { off(); stop() })
  await saveProject(root,{...p,revision:1,design:'changed'},0)
  await delay(250)
  assert.equal(a,0)
  const extra = join(root,'frames/login/styles.css')
  for (const change of [() => fs.writeFileSync(extra,'body{}'), () => fs.unlinkSync(extra), () => fs.writeFileSync(html,'external')]) {
    const previous: number = a
    change()
    for (let i = 0; i < 50 && previous === a; i++) await delay(30)
    assert.equal(a,previous+1)
  }
  off()
  fs.writeFileSync(html,'again')
  await delay(230)
  assert.deepEqual([a,b],[3,0])
})

test('DS-08 子进程写入中途退出，重启恢复、重复重放幂等，外改与坏日志不覆盖', async t => {
  const { root, p, html } = fixture(t)
  await saveProject(root,p)
  const child = spawnSync(process.execPath, ['--import','tsx','--input-type=module','-e', `
    import fs from 'node:fs'; import {syncBuiltinESMExports} from 'node:module';
    import {loadProject,saveProject} from './plugin/projects/index.ts';
    const root = process.env.DS_TEST_ROOT; const p = await loadProject(root);
    const rename = fs.renameSync; fs.renameSync = (a,b) => { rename(a,b); if (b.endsWith('index.html')) process.exit(44) };
    syncBuiltinESMExports(); p.revision = 7; p.design = 'finished'; p.boards[0].frames[0].html = 'new'; await saveProject(root,p,0)
  `], {env: {...process.env,DS_TEST_ROOT:root},encoding:'utf8', timeout:15000})
  assert.equal(child.status,44,child.stderr)
  const pending = join(root,'.ds-pending.json')
  const log = fs.readFileSync(pending)
  assert.equal(fs.readFileSync(html,'utf8'),'new')
  const recovered = await loadProjectWithStatus(root)
  assert.equal(recovered.recovered,true)
  assert.equal(recovered.project.design,'finished')
  assert.equal(recovered.project.revision,7)
  fs.writeFileSync(pending, log)
  assert.deepEqual(await loadProject(root),recovered.project)
  assert.equal(fs.existsSync(pending),false)
  fs.writeFileSync(pending, log)
  fs.writeFileSync(html,'external')
  await assert.rejects(loadProject(root), /conflict/)
  assert.equal(fs.readFileSync(html,'utf8'),'external')
  fs.writeFileSync(pending,'{')
  await assert.rejects(loadProject(root))
  assert.equal(fs.readFileSync(html,'utf8'),'external')
})

test('DS-09 DS-10 历史与工程分离、命名与交付保护、30 天清理和按页恢复依赖校验', async t => {
  const { root, p, storage } = fixture(t)
  await saveProject(root,p)
  await assert.rejects(createSnapshot(root,p), /独立/)
  const first = await createSnapshot(storage,p)
  await nameSnapshot(storage,first.id,'登录定稿')
  const delivery = await createSnapshot(storage,p,{kind:'delivery'})
  const usage = await snapshotUsage(storage)
  assert.ok(usage.bytes > 0 && Object.values(usage.references).every(count => count >= 2))
  const current = structuredClone(p)
  current.revision = 9
  current.assets = []
  current.boards[0].frames[0].html = 'changed'
  current.boards[0].frames[1].html = 'keep'
  const trash = await createSnapshot(storage,current,{kind:'trash'})
  assert.deepEqual(await restoreSnapshot(storage,trash.id),current)
  const draft = await restoreSnapshot(storage,first.id,current,'login')
  assert.equal(draft.revision,10)
  assert.deepEqual(draft.boards[0].frames[0],p.boards[0].frames[0])
  assert.deepEqual(draft.assets,p.assets)
  assert.equal(draft.boards[0].frames[1].html,'keep')
  assert.equal(current.boards[0].frames[0].html,'changed')
  current.assets.push({...p.assets[0],data:'data:image/png;base64,AA=='})
  await assert.rejects(restoreSnapshot(storage,first.id,current,'login'),/冲突/)
  assert.equal((await cleanupSnapshots(storage)).removed,0)
  const cleaned = await cleanupSnapshots(storage,0)
  assert.ok(cleaned.bytes > 0 && cleaned.removed === 1)
  assert.deepEqual((await listSnapshots(storage,p.id)).map(s => s.id),[delivery.id,first.id])
  assert.deepEqual(await restoreSnapshot(storage,first.id),p)
  assert.deepEqual(await loadProject(root),p)
  assert.equal(fs.existsSync(join(root,'objects')),false)
  fs.writeFileSync(join(storage,'objects',Object.keys(usage.references)[0]),'bad')
  await assert.rejects(restoreSnapshot(storage,first.id), /损坏/)
})
