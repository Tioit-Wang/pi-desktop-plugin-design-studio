import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { Repository } from '../plugin/repository'
import { listSnapshots, loadProject, saveProject } from '../plugin/projects'
import { makeFrame, makeProject } from '../src/model'

function fixture(t: TestContext) {
  const data = fs.mkdtempSync(join(fs.realpathSync(process.env.PI_SCRATCH_DIR || tmpdir()), 'ds-repo-'))
  const folder = join(data, 'folder'), workspace = join(data, 'workspace')
  fs.mkdirSync(folder); fs.mkdirSync(workspace)
  const permissions = new Map([['choose', folder], ['workspace', workspace]])
  const released: string[] = []
  const events: Parameters<ConstructorParameters<typeof Repository>[2]>[0][] = []
  const repo = new Repository(data, async ({kind, id}) => {
    if (kind === 'release') { released.push(id!); return null }
    const key = id ?? kind, path = permissions.get(key)
    return path ? { id: key, path } : null
  }, event => events.push(event))
  t.after(() => { repo.dispose(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 4 }) })
  return { data, folder, workspace, permissions, released, events, repo }
}

async function until(condition: () => boolean) {
  for (let i = 0; i < 80 && !condition(); i++) await delay(40)
  assert.ok(condition())
}

test('本地扫描隔离损坏、标识错配和目录链接；忘记不删源，重启不重载', async t => {
  const { data, repo, events } = fixture(t)
  const p = makeProject('本地')
  await repo.create(p, 'local')
  const projects = join(data, 'projects'), root = join(projects, p.id)
  await repo.forget(p.id)
  assert.deepEqual(await loadProject(root), p)
  const good = makeProject('正常')
  await saveProject(join(projects, good.id), good)
  await saveProject(join(projects, 'wrong'), makeProject('错位'))
  fs.mkdirSync(join(projects, 'bad'))
  fs.writeFileSync(join(projects, 'bad/project.json'), '{')
  fs.symlinkSync(root, join(projects, 'link'), 'junction')
  const fresh = new Repository(data, async () => null, e => events.push(e))
  try {
    await fresh.init()
    assert.deepEqual(fresh.list(), [good])
    assert.equal(events.filter(e => e.message).length, 3)
  } finally { fresh.dispose() }
})

test('仅授权目录，拒绝路径、同名覆盖和重复 id；多个目录独立撤权', async t => {
  const { repo, permissions, folder, workspace, released } = fixture(t)
  for (const name of ['../outside', 'a\\b', 'NUL.txt', '..']) await assert.rejects(repo.create(makeProject(name), 'folder'))
  await assert.rejects(repo.create({ ...makeProject('bad'), id: '../bad' }, 'local'))
  const p = makeProject('工程 A'), q = makeProject('工程 A')
  await repo.create(p, 'folder'); await repo.create(q, 'workspace')
  const root = join(folder, 'design-studio', p.name)
  await assert.rejects(repo.create(makeProject(p.name), 'folder'), /EEXIST/)
  assert.deepEqual(await loadProject(root), p)
  assert.deepEqual(await loadProject(join(workspace, 'design-studio', q.name)), q)
  await repo.forget(p.id)
  assert.deepEqual(released, ['choose'])
  await assert.rejects(repo.pick(), /完整工程/)
  permissions.set('choose', root)
  assert.deepEqual(await repo.pick(), p)
  await assert.rejects(repo.pick(), /冲突/)
  permissions.set('choose', workspace)
  await assert.rejects(repo.save({ ...p, revision: 1 }, p, '改名'), /授权/)
  assert.deepEqual(await loadProject(root), p)
  assert.deepEqual(repo.list(), [q])
  permissions.delete('workspace')
  fs.writeFileSync(join(workspace, 'design-studio', q.name, 'DESIGN.md'), '撤权')
  await until(() => !repo.list().length)
  permissions.delete('choose')
  assert.equal(await repo.pick(), null)
})

test('手动跳版、AI 相邻版本和并发 CAS；自写不回响，外改合并或冲突', async t => {
  const { repo, events, data } = fixture(t)
  const p = makeProject('工程')
  await repo.create(p, 'local')
  const root = join(data, 'projects', p.id), design = join(root, 'DESIGN.md')
  const activity = { action: '修改', frameId: 'f', agent: 'AI', time: Date.now() }
  const next = { ...p, revision: 4, name: '新工程' }
  await assert.rejects(repo.save(next, p, 'AI', activity), /冲突/)
  const a = repo.save(next, p, '手动'), b = repo.save(next, p, '过期')
  assert.deepEqual(await a, next)
  await assert.rejects(b, /冲突/)
  const ai = await repo.save({ ...next, revision: 5 }, next, 'AI', activity)
  assert.deepEqual(events.at(-1)?.activity, activity)
  assert.deepEqual(repo.list(), [ai])
  repo.list()[0].name = '篡改'
  assert.deepEqual(repo.list(), [ai])
  await delay(350)
  assert.equal(events.length, 3)
  fs.writeFileSync(design, '外部')
  const merged = await repo.save({ ...ai, revision: 6, tokens: { a: 'red' } }, ai, '合并')
  assert.equal(merged.design, '外部')
  assert.equal(merged.tokens.a, 'red')
  assert.deepEqual(await loadProject(root), merged)
  fs.writeFileSync(design, '再次外改')
  await until(() => repo.list()[0]?.design === '再次外改')
  assert.equal(events.at(-1)?.external, true)
  assert.equal(events.filter(e => e.external).length, 1)
  await assert.rejects(repo.save({ ...merged, revision: merged.revision + 1, design: '本地' }, merged, '冲突'), /冲突/)
  assert.equal(fs.readFileSync(design, 'utf8'), '再次外改')
})

test('损坏页只读告警，快照按 30 天保留交付与命名版本', async t => {
  const { repo, data, events } = fixture(t)
  const p = makeProject('页面'), frame = makeFrame()
  p.boards[0].frames.push(frame)
  await repo.create(p, 'local')
  await repo.snapshot(p.id, '', false)
  await repo.snapshot(p.id, '命名', false)
  await repo.snapshot(p.id, '', true)
  const history = join(data, 'history'), catalog = join(history, 'snapshots.json')
  const index = JSON.parse(fs.readFileSync(catalog, 'utf8'))
  for (const item of index.entries) item.createdAt -= 31 * 86400000
  fs.writeFileSync(catalog, JSON.stringify(index))
  await repo.cleanup()
  assert.equal((await listSnapshots(history)).length, 2)
  const page = join(data, 'projects', p.id, 'frames', frame.id, 'index.html')
  fs.unlinkSync(page)
  await until(() => events.some(e => e.message?.includes('只读')))
  await assert.rejects(repo.save({ ...p, revision: 1 }, p, '不能覆盖'), /只读/)
  await assert.rejects(repo.snapshot(p.id, '不能快照', false), /只读/)
  assert.equal(fs.existsSync(page), false)
})
