import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { onLoad, onPanelInvoke, onUnload } from '../plugin/main'
import { starterProjects } from '../src/demos'
import { makeProject, makeFrame, type Project } from '../src/model'
import { normalizeHtml } from '../src/document'
import type { Update } from '../src/workspace/storage'
import { Recovery } from '../src/workspace/history/recovery'

test('D01/D03/D05: selection, snapshot, history repair and disconnected copy through the panel boundary', async t => {
  const data = fs.mkdtempSync(join(fs.realpathSync(process.env.PI_SCRATCH_DIR || tmpdir()), 'studio-panel-'))
  fs.mkdirSync(join(data, 'forgotten'))
  for (const starter of starterProjects) fs.writeFileSync(join(data, 'forgotten', starter.id), '')
  let grant = true, failCopy = false
  type Tool = { name: string; execute: (args: object, context: object) => Promise<unknown> }
  const tools = new Map<string, Tool>(), events = new Map<string, (args: object) => void>()
  const pi = {
    plugin: { getDataPath: async () => data }, session: { getActive: async () => ({ sessionId: 'session' }) },
    events: { on(name: string, callback: (args: object) => void) { events.set(name, callback) } },
    commands: { register() {} }, agent: { registerTool(tool: Tool) { tools.set(tool.name, tool) } },
    fs: { projectRoot: async () => grant ? { id: 'scope', path: data } : null },
  }
  const calls: string[] = []
  const invoke = async (channel: string, args: object = {}) => {
    calls.push(channel)
    if (failCopy && channel === 'design.create') throw Error('copy failed')
    return onPanelInvoke(channel, args as Parameters<typeof onPanelInvoke>[1])
  }
  Object.assign(globalThis, { pi, pluginBridge: { invoke }, window: { setTimeout: () => 0 } })
  t.after(() => {
    onUnload()
    for (const name of ['window', 'pluginBridge', 'pi']) Reflect.deleteProperty(globalThis, name)
    fs.rmSync(data, { recursive: true, force: true, maxRetries: 4 })
  })
  await onLoad()
  const { StudioController } = await import('../src/workspace/controller')
  const c = new StudioController(), p = makeProject('Fixture'), id = p.id
  p.boards[0].frames.push({ ...makeFrame('Home', normalizeHtml('<p data-ds-id="title">Original</p>')), id: 'home' })
  await c.create(p, 'folder')
  const file = join(data, 'design-studio', p.name, 'frames/home/index.html')
  const expected = c.current!.project
  const args = { projectId: id, expected, selection: c.current!.selection, revision: expected.revision, updatedAt: expected.updatedAt }
  const marks = await invoke('design.references', args) as Record<string, { send: string }>
  const ref = marks['修改'].send.match(/ds:[\w-]+/)![0]
  const context = { sessionId: 'session', turnId: 'turn' }
  events.get('session:referencesSubmitted')!({ ...context, references: [ref] })
  await tools.get('design_query')!.execute({ ref, action: 'source' }, context)
  const original = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, original.replace('Original', 'MANUAL'))
  await assert.rejects(tools.get('design_edit')!.execute({ ref, requestId: 'edit', revision: 0,
    operations: [{ action: 'patch', frameId: 'home', elementId: 'title', text: 'AI' }] }, context), /冲突/)
  assert.match(fs.readFileSync(file, 'utf8'), /MANUAL/)
  await assert.rejects(invoke('design.references', args), /重新选择/)
  fs.writeFileSync(file, original)
  assert.ok(await invoke('design.references', args))
  await assert.rejects(invoke('design.references', { ...args, expected: { ...expected, design: 'stale' } }), /重新选择/)
  const snapshotId = await invoke('design.snapshot', { id, name: 'Named', delivery: true, expected }) as string
  const cursor = (await invoke('design.list') as { cursor: number }).cursor
  fs.unlinkSync(file)
  await assert.rejects(invoke('design.snapshot', { id, name: 'blocked', delivery: false }), /只读/)
  const update = (await invoke('design.events', { cursor }) as { events: Update[] }).events.at(-1)!
  c.receive(update)
  const doc = c.current!, damaged = doc.project, baseline = doc.damage!.baseline
  const entry = { snapshotId, named: true, before: expected, after: expected, label: 'Named', at: Date.now() }
  const review = () => renderToStaticMarkup(createElement(Recovery, { project: c.current!.project, controller: c, frameId: 'home', entry }))
  assert.match(review(), /检查缺页修复/)
  assert.equal(fs.existsSync(file), false)
  assert.equal(c.mutate(id, 'blocked', draft => { draft.name = 'blocked' }), false)
  await assert.rejects(c.repair(damaged, 'home', snapshotId, 'stale'), /重新检查/)
  await c.repair(damaged, 'home', snapshotId, baseline)
  assert.equal(c.current!.damage, undefined)
  assert.match(c.current!.project.boards[0].frames[0].html, /Original/)
  assert.equal(c.current!.pending, false)
  assert.equal(c.current!.undo.length, 0)
  await invoke('design.snapshot', { id, name: 'Repaired', delivery: false, expected: c.current!.project })
  c.commit('draft', draft => { draft.design = 'UNSAVED' })
  const draft = c.current!.project
  grant = false
  await assert.rejects(c.save(), /授权/)
  const lost = (await invoke('design.events', { cursor }) as { events: Update[] }).events.at(-1)!
  c.receive(lost)
  assert.match(review(), /另存本地副本/); assert.match(review(), /放弃草稿/)
  calls.length = 0
  await assert.rejects(c.save(), /草稿/)
  assert.throws(() => c.discardDraft(expected), /重新确认/)
  assert.deepEqual(calls, [])
  failCopy = true
  await assert.rejects(c.saveDraftCopy(draft), /copy failed/)
  assert.equal(c.current?.project, draft)
  failCopy = false
  await c.saveDraftCopy(draft)
  const saved: Project = c.current!.project
  assert.notEqual(saved.id, id); assert.equal(saved.design, 'UNSAVED'); assert.equal(c.projects.length, 1)
  assert.equal(fs.readFileSync(join(data, 'projects', saved.id, 'DESIGN.md'), 'utf8'), 'UNSAVED')
  assert.notEqual(fs.readFileSync(join(data, 'design-studio', p.name, 'DESIGN.md'), 'utf8'), 'UNSAVED')
  assert.ok(calls.every(channel => channel === 'design.create' || channel === 'design.selection'))
})
