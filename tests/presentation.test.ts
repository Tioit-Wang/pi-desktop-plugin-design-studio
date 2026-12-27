import assert from 'node:assert/strict'
import test from 'node:test'
import { makeFrame, makeProject } from '../src/model'
import { engine } from '../src/prototype/engine'
import { snapshot } from '../src/prototype/export'
import { PresentationSync, type Presentation } from '../src/presentation/sync'

function example(id = 'project', revision = 0) {
  const project = { ...makeProject(id), id, revision }
  project.boards[0].frames.push({ ...makeFrame('首页'), id: 'home' }, { ...makeFrame('详情'), id: 'detail' })
  project.flows.push({ id: 'browse', name: '浏览', start: 'home' },
    { id: 'pay', name: '支付', start: 'detail', device: 'phone' })
  project.links.push({ id: 'next', from: 'home', trigger: 'click', action: 'navigate', to: 'detail',
    transition: 'none', duration: 0 })
  return project
}

test('DS-44 增量轮询不重置导航和运行数据；同版本新指令切换入口并隔离旧运行', async () => {
  const project = example(), projectId = project.id
  const sync = new PresentationSync(({ project, flowId }, restart) => {
    assert.equal(restart, true)
    run = engine(snapshot(project)).start(flowId)
  })
  let run!: ReturnType<ReturnType<typeof engine>['start']>
  await sync.refresh(async cursor => {
    assert.deepEqual(cursor, {})
    return { project, projectId, sequence: 1 }
  })
  const original = run
  run.dispatch({ trigger: 'input', ids: [], binding: 'name', value: '临时数据' })
  run.dispatch({ trigger: 'click', ids: [] })
  await sync.refresh(async cursor => {
    assert.deepEqual(cursor, { projectId, revision: 0 })
    return { projectId, sequence: 1 }
  })
  await sync.refresh(async () => ({ project, projectId, sequence: 1 }))
  assert.equal(run, original)
  assert.deepEqual(run.history, ['home'])
  assert.equal(run.context().name, '临时数据')
  await sync.refresh(async () => ({ projectId, sequence: 2, flowId: 'pay' }))
  assert.notEqual(run, original)
  assert.equal(run.active?.id, 'pay')
  assert.equal(run.current(), 'detail')
  assert.deepEqual(run.history, [])
  assert.equal(run.context().name, undefined)
})

test('DS-44 在途更新也受暂停约束；恢复只应用最新版本且不重新指定入口', async () => {
  const rendered: [number, boolean][] = []
  const sync = new PresentationSync(({ project }, restart) => rendered.push([project.revision, restart]))
  const send = (revision: number): Presentation => ({ project: example('p', revision), projectId: 'p', sequence: 0 })
  await sync.refresh(async () => send(0))
  const inFlight = sync.refresh(async () => send(1))
  sync.setPaused(true)
  await inFlight
  assert.equal(sync.status.pending, true)
  await sync.refresh(async cursor => {
    assert.deepEqual(cursor, { projectId: 'p', revision: 1 })
    return send(2)
  })
  await sync.refresh(async () => send(1))
  assert.equal(sync.status.project?.revision, 0)
  assert.deepEqual(rendered, [[0, true]])
  sync.setPaused(false)
  assert.deepEqual(rendered, [[0, true], [2, false]])
  assert.equal(sync.status.pending, false)
  await sync.refresh(async () => send(3))
  assert.deepEqual(rendered.at(-1), [3, false])
})

test('DS-02/44 不跨工程复用快照；过期指令和同序号其他工程不能替换正在播放的工程', async () => {
  const ids: string[] = []
  const sync = new PresentationSync(({ project }) => ids.push(project.id))
  const first = { project: example('a', 4), projectId: 'a', sequence: 5 }
  await sync.refresh(async () => first)
  sync.setPaused(true)
  await sync.refresh(async () => ({ ...first, project: example('a', 5) }))
  const second = { projectId: 'b', sequence: 6 }
  await assert.rejects(sync.refresh(async () => second))
  await assert.rejects(sync.refresh(async () => ({ ...second, project: first.project })))
  await sync.refresh(async cursor => {
    assert.deepEqual(cursor, { projectId: 'a', revision: 5 })
    return { ...second, project: example('b', 5) }
  })
  assert.equal(sync.status.paused, false)
  await sync.refresh(async () => first)
  await sync.refresh(async () => ({ ...first, sequence: 6 }))
  assert.deepEqual(ids, ['a', 'b'])
  assert.equal(sync.status.project?.id, 'b')
})

test('DS-02/44 请求失败可重试；不并发轮询，关闭后丢弃迟到响应并释放快照', async () => {
  const ids: string[] = []
  const sync = new PresentationSync(({ project }) => ids.push(project.id))
  const first = { project: example(), projectId: 'project', sequence: 1 }
  await assert.rejects(sync.refresh(async () => { throw Error('断开') }), /断开/)
  await sync.refresh(async () => first)
  const delayed = sync.refresh(async () => ({ ...first, sequence: 2 }))
  const duplicate = sync.refresh(async () => assert.fail('不应同时请求'))
  sync.dispose()
  await Promise.all([delayed, duplicate])
  await sync.refresh(async () => assert.fail('不应在关闭后请求'))
  assert.deepEqual(ids, ['project'])
  assert.equal(sync.status.project, undefined)
})
