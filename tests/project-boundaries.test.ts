import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { makeBoard, makeFrame, makeProject } from '../src/model'
import {
  cleanupSnapshots, createSnapshot, listSnapshots, loadProject, loadProjectWithStatus,
  nameSnapshot, repairProject, restoreSnapshot, saveProject, saveProjectAtBaseline, snapshotUsage,
} from '../plugin/projects/index'
import { hash, json, Root } from '../plugin/projects/files'

function fixture(t: TestContext) {
  const base = fs.mkdtempSync(join(fs.realpathSync(process.env.PI_SCRATCH_DIR || tmpdir()), 'ds-bounds-'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }))
  const root = join(base, '工程'), history = join(base, 'history')
  const p = makeProject('边界')
  p.boards[0].id = 'mobile'
  p.boards[0].frames.push({ ...makeFrame('首页', '<h1>山</h1>'), id: 'home' })
  p.design = '设计原稿'
  return { base, root, history, p, html: join(root, 'frames/home/index.html'),
    manifest: join(root, 'project.json'), catalog: join(history, 'snapshots.json') }
}

const read = (path: string) => fs.readFileSync(path, 'utf8')
const parse = (path: string) => JSON.parse(read(path))

test('DS-03 新建工程只能创建获准的末级目录，不能补建不存在的父级', async t => {
  const { root, p } = fixture(t)
  await assert.rejects(saveProject(join(root, '子目录'), p), /invalid directory/)
  assert.equal(fs.existsSync(root), false)
})

test('DS-03 复用同一路径 64 次，旧授权不得读取新目录的同名文件', t => {
  const {root,base}=fixture(t)
  for(let i=0;i<64;i++){
    const grant=new Root(root,true)
    fs.renameSync(root,join(base,`old-${i}`))
    fs.mkdirSync(root)
    fs.writeFileSync(join(root,'entry.txt'),String(i))
    assert.throws(()=>grant.read('entry.txt'),/授权目录已替换/)
    assert.equal(new Root(root).read('entry.txt')?.toString(),String(i))
  }
})

test('DS-03 同路径换目录后既有 Root 不能读取新文件或建立写入子目录', t => {
  const { base, root } = fixture(t)
  const grant = new Root(root, true)
  fs.renameSync(root, join(base, '旧工程'))
  fs.mkdirSync(root)
  fs.writeFileSync(join(root, 'new.txt'), '未重新授权')
  assert.throws(() => grant.read('new.txt'), /授权目录已替换/)
  assert.throws(() => grant.stage('assets/a.svg', Buffer.from('变更')), /授权目录已替换/)
  assert.deepEqual(fs.readdirSync(root), ['new.txt'])
})

test('DS-06 JSON 的 UTF-8 BOM 可读取，源码中的 BOM 和 CRLF 则必须逐字保留', async t => {
  const { root, p, manifest, html } = fixture(t)
  p.boards[0].frames[0].html = '\uFEFF<h1>你好</h1>\r\n'
  await saveProject(root, p)
  for (const path of [manifest, join(root, 'boards/mobile/board.json')]) fs.writeFileSync(path, '\uFEFF' + read(path))
  const opened = await loadProjectWithStatus(root)
  assert.deepEqual(opened.project, p)
  await saveProjectAtBaseline(root, { ...p, revision: 1 }, 0, opened.baseline)
  assert.equal(read(html), p.boards[0].frames[0].html)
})

test('DS-06 无填充 base64 素材按完整 URL 匹配，不截断前缀相同的未声明值', async t => {
  const { root, p, html } = fixture(t)
  const data = 'data:image/png;base64,AQ'
  p.assets.push({ id: 'tiny', name: '小图', kind: 'image', data })
  p.boards[0].frames[0].html = `<img src="${data}"><img src="${data}ID">`
  await saveProject(root, p)
  assert.equal(read(html), `<img src="../../assets/tiny.png"><img src="${data}ID">`)
  assert.deepEqual(await loadProject(root), p)
})

test('DS-06 损坏的 base64 不得按宽松解码规则发布一部分字节', async t => {
  const { root, p, manifest } = fixture(t)
  await saveProject(root, p)
  const before = read(manifest)
  p.assets.push({ id: 'bad', name: '损坏', kind: 'image', data: 'data:image/png;base64,YW!Jj' })
  await assert.rejects(saveProject(root, { ...p, revision: 1 }, 0), /base64/)
  assert.equal(read(manifest), before)
  assert.equal(fs.existsSync(join(root, 'assets')), false)
})

test('DS-06 画板内的组件源不能借用另一合法页面的受管路径', async t => {
  const { root, p, html } = fixture(t)
  p.components.push({ id: 'badge', name: '标记', html: '<span>标记</span>', library: 'custom' })
  await saveProject(root, p)
  const file = join(root, 'components/index.json'), components = parse(file)
  components[0].source = 'frames/home/index.html'
  fs.writeFileSync(file, json(components))
  await assert.rejects(loadProject(root), /unsafe path: components\/badge\/index.html/)
  assert.equal(read(html), '<h1>山</h1>')
})

test('DS-08 删除画布及素材只移除旧清单管理的文件，同目录用户附件保留', async t => {
  const { root, p, html } = fixture(t)
  p.assets.push({ id: 'old', name: '图', kind: 'image', data: 'data:image/png;base64,AQ==' })
  await saveProject(root, p)
  const sidecar = join(root, 'frames/home/notes.txt')
  fs.writeFileSync(sidecar, '用户附件')
  p.boards[0].frames = []
  p.assets = []
  p.revision++
  await saveProject(root, p, 0)
  assert.equal(fs.existsSync(html), false)
  assert.equal(fs.existsSync(join(root, 'assets/old.png')), false)
  assert.equal(read(sidecar), '用户附件')
  assert.deepEqual(await loadProject(root), p)
})

test('DS-08 新增资源与目录中未知文件同名时整次提交中止，不先改其他源文件', async t => {
  const { root, p, html, manifest } = fixture(t)
  await saveProject(root, p)
  fs.mkdirSync(join(root, 'assets'))
  const unknown = join(root, 'assets/new.png')
  fs.writeFileSync(unknown, '用户原件')
  p.assets.push({ id: 'new', name: '图', kind: 'image', data: 'data:image/png;base64,AQ==' })
  p.boards[0].frames[0].html = '<h1>新页面</h1>'
  await assert.rejects(saveProject(root, { ...p, revision: 1 }, 0), /外部文件已更改: assets\/new.png/)
  assert.equal(read(unknown), '用户原件')
  assert.equal(read(html), '<h1>山</h1>')
  assert.equal(parse(manifest).revision, 0)
})

test('DS-08 跨画板多级关联源丢失只报一次；即使基线正确也不准用占位页修复', async t => {
  const { root, p, html } = fixture(t)
  const source = p.boards[0].frames[0]
  const other = makeBoard('其他尺寸')
  other.frames.push({ ...source, id: 'wide', linkedTo: 'home' }, { ...source, id: 'wider', linkedTo: 'wide' })
  p.boards.push(other)
  await saveProject(root, p)
  fs.unlinkSync(html)
  const damaged = await loadProjectWithStatus(root)
  assert.deepEqual(damaged.issues, [{ path: 'frames/home/index.html', reason: 'missing' }])
  assert.match(damaged.project.boards[1].frames[1].html, /missing-source/)
  await assert.rejects(repairProject(root, { ...damaged.project, revision: 1 }, 0, damaged.baseline), /修复内容不完整/)
  assert.equal(fs.existsSync(html), false)
})

test('DS-08 连续保存返回的指纹可直接用于下一次编辑，关闭再开仍与最终版本一致', async t => {
  const { root, p } = fixture(t)
  let baseline = await saveProjectAtBaseline(root, p)
  const fingerprints = new Set([baseline])
  for (let n = 1; n <= 4; n++) {
    p.revision = n
    p.data[`field${n}`] = [n, `第 ${n} 次`]
    p.boards[0].frames[0].html += `<p>${n}</p>`
    baseline = await saveProjectAtBaseline(root, p, n - 1, baseline)
    fingerprints.add(baseline)
  }
  assert.equal(fingerprints.size, 5)
  assert.deepEqual(await loadProjectWithStatus(root), { project: p, issues: [], recovered: false, baseline })
})

test('DS-08 活跃进程持锁时读写都不能抢锁；所有者释放后才可继续', async t => {
  const { root, p } = fixture(t)
  await saveProject(root, p)
  const lock = join(root, '.ds-lock')
  fs.writeFileSync(lock, String(process.pid))
  await assert.rejects(loadProject(root), /目录正在使用/)
  await assert.rejects(saveProject(root, { ...p, revision: 1 }, 0), /目录正在使用/)
  assert.equal(read(lock), String(process.pid))
  fs.unlinkSync(lock)
  assert.deepEqual(await loadProject(root), p)
})

// Valid envelope and before hashes isolate replay preflight from malformed-JSON handling.
async function pending(t: TestContext) {
  const f = fixture(t)
  await saveProject(f.root, f.p)
  const target = join(f.base, '目标')
  await saveProject(target, { ...f.p, revision: 1, design: '准备提交' })
  const entry = (path: string) => ({ path, before: hash(fs.readFileSync(join(f.root, path))),
    content: fs.readFileSync(join(target, path)).toString('base64') })
  const entries = [entry('DESIGN.md'), entry('project.json')]
  const journal = join(f.root, '.ds-pending.json')
  const prepare = () => fs.writeFileSync(journal, json({ version: 1, entries, digest: hash(json(entries)) }))
  return { ...f, entries, journal, prepare }
}

test('DS-08 预提交之外的依赖已变更时恢复整体拒绝，不提前发布首条记录', async t => {
  const { root, p, html, prepare, journal } = await pending(t)
  prepare()
  fs.writeFileSync(html, '另一编辑器的新正文')
  await assert.rejects(loadProject(root), /恢复依赖缺失或已被修改/)
  assert.equal(read(join(root, 'DESIGN.md')), p.design)
  assert.equal(read(html), '另一编辑器的新正文')
  assert.ok(fs.existsSync(journal))
})

test('DS-08 名称符合格式但没有被目标清单引用的恢复文件也不能写入', async t => {
  const { root, entries, prepare, manifest } = await pending(t)
  const orphan = 'frames/other/index.html'
  fs.mkdirSync(join(root, 'frames/other'))
  fs.writeFileSync(join(root, orphan), '其他来源')
  entries.unshift({ path: orphan, before: hash('其他来源'), content: Buffer.from('未声明').toString('base64') })
  prepare()
  await assert.rejects(loadProject(root), /未声明的恢复目标/)
  assert.equal(read(join(root, orphan)), '其他来源')
  assert.equal(parse(manifest).revision, 0)
})

test('DS-08 恢复记录中的大小写别名不能两次写同一文件', async t => {
  const { root, entries, prepare, p } = await pending(t)
  const first = { path: 'frames/home/index.html', before: hash('<h1>山</h1>'), content: Buffer.from('修改').toString('base64') }
  entries.unshift(first, { ...first, path: 'frames/HOME/index.html' })
  prepare()
  await assert.rejects(loadProject(root), /非法恢复记录/)
  assert.equal(read(join(root, 'DESIGN.md')), p.design)
})

test('DS-09 全工程恢复生成新草稿，完整回退多类数据而不改变当前工程和历史原件', async t => {
  const { history, p } = fixture(t)
  p.tokens = { accent: '#aaa' }
  p.data = { rows: [1, '原始'] }
  p.flows.push({ id: 'flow', start: 'home', name: '入口', data: { nested: [true] } })
  p.components.push({ id: 'chip', name: '标签', html: '<span>旅行</span>', library: 'custom' })
  const snap = await createSnapshot(history, p)
  const current = { ...makeProject('已替换'), id: p.id, revision: 12 }
  const untouched = structuredClone(current)
  const draft = await restoreSnapshot(history, snap.id, current)
  assert.deepEqual(draft, { ...p, revision: 13, updatedAt: draft.updatedAt })
  draft.components[0].html = '仅改草稿'
  assert.deepEqual(current, untouched)
  assert.deepEqual(await restoreSnapshot(history, snap.id), p)
})

test('DS-09 即使两个项目包含同 ID 画布和同名快照也不能跨项目恢复', async t => {
  const { history, p } = fixture(t)
  const other = { ...p, id: 'other' }
  const snap = await createSnapshot(history, p, { name: '同名' })
  const second = await createSnapshot(history, other, { name: '同名' })
  assert.deepEqual(await listSnapshots(history, other.id), [second])
  await assert.rejects(restoreSnapshot(history, snap.id, other, 'home'), /工程不一致/)
})

test('DS-09 当前工程已有依赖该源的关联画布时不得孤立回退源画布', async t => {
  const { history, p } = fixture(t)
  const snap = await createSnapshot(history, p)
  const source = p.boards[0].frames[0]
  source.html = '关联新内容'
  p.boards[0].frames.push({ ...source, id: 'linked', linkedTo: source.id })
  await assert.rejects(restoreSnapshot(history, snap.id, p, source.id), /关联画布需一并恢复/)
  assert.equal(source.html, '关联新内容')
})

test('DS-09 快照画布所属分区已删除时拒绝恢复，不生成悬空分区引用', async t => {
  const { history, p } = fixture(t)
  p.boards[0].frames[0].sectionId = 's'
  p.boards[0].items.push({ id: 's', kind: 'section', x: 0, y: 0, width: 500, height: 900, text: '分区' })
  const snap = await createSnapshot(history, p)
  p.boards[0].items = []
  delete p.boards[0].frames[0].sectionId
  await assert.rejects(restoreSnapshot(history, snap.id, p, 'home'), /缺失分区依赖/)
})

test('DS-09 历史目录不能反向用作新工程根，已有快照仍可正常读取', async t => {
  const { history, p } = fixture(t)
  const snap = await createSnapshot(history, p)
  await assert.rejects(saveProject(history, p), /历史目录不可作为工程目录/)
  assert.equal(fs.existsSync(join(history, 'project.json')), false)
  assert.deepEqual(await restoreSnapshot(history, snap.id), p)
})

test('DS-09 快照更名去首尾空白，超长更名失败不能覆盖上一个合法名称', async t => {
  const { history, p, catalog } = fixture(t)
  const snap = await createSnapshot(history, p)
  const named = await nameSnapshot(history, snap.id, '  交付候选  ')
  assert.equal(named.name, '交付候选')
  const before = read(catalog)
  await assert.rejects(nameSnapshot(history, snap.id, '界'.repeat(201)), /版本名无效/)
  assert.equal(read(catalog), before)
})

test('DS-09 引用对象均正确但目录版本号与工程不一致时拒绝快照', async t => {
  const { history, p, catalog } = fixture(t)
  const snap = await createSnapshot(history, p)
  const table = parse(catalog)
  table.entries[0].revision++
  fs.writeFileSync(catalog, json(table))
  await assert.rejects(restoreSnapshot(history, snap.id), /快照不完整/)
})

test('DS-10 清理的预检有一个对象损坏也不得发布目录或删除其他候选', async t => {
  const { history, p, catalog } = fixture(t)
  await createSnapshot(history, p)
  const before = read(catalog), objects = join(history, 'objects')
  const files = fs.readdirSync(objects)
  fs.writeFileSync(join(objects, parse(catalog).entries[0].files['project.json']), '外部变更')
  await assert.rejects(cleanupSnapshots(history, 0), /清理目标已变更/)
  assert.equal(read(catalog), before)
  assert.deepEqual(fs.readdirSync(objects), files)
})

test('DS-10 跨项目共享对象只计一次，清理仅释放独占字节且不碰目录外来对象', async t => {
  const { history, p } = fixture(t)
  const kept = await createSnapshot(history, p, { kind: 'delivery' })
  const initial = await snapshotUsage(history)
  await createSnapshot(history, { ...p, id: 'fork' })
  const both = await snapshotUsage(history)
  assert.equal(both.objects, initial.objects + 1, 'only the manifest differs')
  const foreign = join(history, 'objects', hash('外来对象'))
  fs.writeFileSync(foreign, '外来对象')
  assert.deepEqual(await cleanupSnapshots(history, 0), { removed: 1, bytes: both.bytes - initial.bytes })
  assert.deepEqual(await snapshotUsage(history), initial)
  assert.equal(read(foreign), '外来对象')
  assert.deepEqual(await restoreSnapshot(history, kept.id), p)
})
