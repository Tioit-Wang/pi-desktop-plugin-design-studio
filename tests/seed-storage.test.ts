import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Repository } from '../plugin/repository'
import { loadProject, saveProject } from '../plugin/projects'
import { makeProject } from '../src/model'
import type { Starter } from '../src/workspace/storage'

function fixture(t: TestContext) {
  const data = fs.mkdtempSync(join(fs.realpathSync(process.env.PI_SCRATCH_DIR || tmpdir()), 'ds-seed-'))
  const grants: string[] = []
  const create = () => {
    const events: { message?: string }[] = []
    const repo = new Repository(data, async ({ kind }) => { grants.push(kind); return null }, event => events.push(event))
    t.after(() => repo.dispose())
    return { repo, events }
  }
  t.after(() => fs.rmSync(data, { recursive: true, force: true, maxRetries: 4 }))
  return { data, grants, create, projects: join(data, 'projects') }
}

function starter(id: string, name: string, calls: Record<string, number>): Starter {
  return { id, create: () => { calls[id] = (calls[id] ?? 0) + 1; return { ...makeProject(name), id } } }
}

test('首次预置本地示例：与用户项目并存、按 ID 去重、重启不重建编辑归档移除', async t => {
  const { create, projects } = fixture(t)
  const calls: Record<string, number> = {}
  const starters = [
    starter('demo-landing', '企业落地页', calls),
    starter('demo-mobile', '手机软件', calls),
    starter('demo-admin', '企业中台', calls),
    starter('demo-mobile', '重复标识', calls),
    starter('demo-extra', '手机软件', calls), // 与 demo-mobile 显示名相同，但 ID 不同
  ]
  const user = { ...makeProject('用户工程'), id: 'user-project' }
  fs.mkdirSync(projects, { recursive: true })
  await saveProject(join(projects, user.id), user)

  const first = create()
  await first.repo.init(starters)
  assert.deepEqual(calls, { 'demo-landing': 1, 'demo-mobile': 1, 'demo-admin': 1, 'demo-extra': 1 })
  assert.deepEqual(first.repo.list().map(p => p.id).sort(), ['demo-admin', 'demo-extra', 'demo-landing', 'demo-mobile', 'user-project'])
  for (const id of ['demo-landing', 'demo-mobile', 'demo-admin', 'demo-extra']) {
    assert.ok(fs.existsSync(join(projects, id, 'project.json')))
  }
  assert.deepEqual(fs.readdirSync(projects).filter(name => name.startsWith('.ds-')), [])

  const landing = first.repo.list().find(p => p.id === 'demo-landing')!
  const edited = await first.repo.save({ ...landing, revision: 1, name: '编辑后的落地页' }, landing, '编辑')
  const admin = first.repo.list().find(p => p.id === 'demo-admin')!
  await first.repo.save({ ...admin, revision: 1, archived: true }, admin, '归档')
  await first.repo.forget('demo-mobile')
  first.repo.dispose()

  const second = create()
  await second.repo.init(starters)
  assert.deepEqual(calls, { 'demo-landing': 1, 'demo-mobile': 1, 'demo-admin': 1, 'demo-extra': 1 })
  const list = second.repo.list()
  assert.deepEqual(list.map(p => p.id).sort(), ['demo-admin', 'demo-extra', 'demo-landing', 'user-project'])
  assert.equal(list.find(p => p.id === 'demo-landing')!.name, edited.name)
  assert.equal(list.find(p => p.id === 'demo-admin')!.archived, true)
  assert.deepEqual(list.find(p => p.id === 'user-project'), user)
  assert.equal((await loadProject(join(projects, 'demo-mobile'))).id, 'demo-mobile')
  assert.equal(second.events.filter(e => e.message).length, 0)
})

test('已存在目录、坏目录、坏工厂与坏素材均隔离且不发起目录授权', async t => {
  const { create, grants, projects } = fixture(t)
  fs.mkdirSync(projects, { recursive: true })
  const same = { ...makeProject('用户同名'), id: 'demo-landing' }
  await saveProject(join(projects, 'demo-landing'), same)
  fs.mkdirSync(join(projects, 'demo-mobile'))
  fs.writeFileSync(join(projects, 'demo-mobile', 'project.json'), '{')
  fs.mkdirSync(join(projects, 'demo-admin'))
  fs.mkdirSync(join(projects, 'broken-local'))
  fs.writeFileSync(join(projects, 'broken-local', 'project.json'), '{')
  const existing = { ...makeProject('已有用户'), id: 'user-existing' }
  await saveProject(join(projects, existing.id), existing)
  fs.symlinkSync(join(projects, existing.id), join(projects, 'linked'), 'junction')
  const calls: Record<string, number> = {}
  let badFactory = 0
  let badAsset = 0
  const starters: Starter[] = [
    starter('demo-landing', '企业落地页', calls),
    starter('demo-mobile', '手机软件', calls),
    starter('demo-admin', '企业中台', calls),
    { id: 'demo-broken', create: () => { badFactory++; throw Error('工厂损坏') } },
    { id: 'demo-invalid', create: () => { badFactory++; return {} as never } },
    { id: '../escape', create: () => { badFactory++; return makeProject('非法标识') } },
    {
      id: 'demo-bad-asset',
      create: () => {
        badAsset++
        return { ...makeProject('坏素材'), id: 'demo-bad-asset', assets: [{ id: 'a1', name: '坏', kind: 'image' as const, data: 'bad' }] }
      },
    },
    starter('demo-good', '正常示例', calls),
    starter('demo-landing', '重复标识', calls),
  ]
  const { repo, events } = create()
  await repo.init(starters)

  assert.deepEqual(grants, [])
  assert.equal(calls['demo-landing'] ?? 0, 0)
  assert.equal(calls['demo-mobile'] ?? 0, 0)
  assert.equal(calls['demo-admin'] ?? 0, 0)
  assert.equal(calls['demo-good'], 1)
  assert.equal(badFactory, 2)
  assert.equal(badAsset, 1)
  assert.deepEqual(repo.list().map(p => p.id).sort(), ['demo-good', 'demo-landing', 'user-existing'])
  assert.deepEqual(await loadProject(join(projects, 'demo-landing')), same)
  assert.deepEqual(fs.readdirSync(join(projects, 'demo-admin')), [])
  assert.equal(fs.readFileSync(join(projects, 'demo-mobile', 'project.json'), 'utf8'), '{')
  assert.equal(fs.existsSync(join(projects, 'demo-bad-asset')), false)
  assert.deepEqual(fs.readdirSync(projects).filter(name => name.startsWith('.ds-')), [])

  const messages = events.filter(e => e.message).map(e => e.message!)
  assert.ok(messages.some(m => m.includes('demo-broken') && m.includes('工厂损坏')))
  assert.ok(messages.some(m => m.includes('demo-bad-asset')))
  assert.ok(messages.some(m => m.includes('demo-mobile')))
  assert.ok(messages.some(m => m.includes('broken-local')))
  assert.ok(messages.some(m => m.includes('linked')))
})
