import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { starterProjects } from '../src/demos'
import { framesOf, getFrame, makeProject, type ComponentDef, type Frame, type Project } from '../src/model'
import { listElements, validateHtml } from '../src/document'
import { applyChange } from '../src/core'
import { redoEntry, undoEntry, type HistoryEntry } from '../src/core/history'
import { bootstrapSheet, catalog, kits } from '../src/components/catalog'
import { decodeInstance, defaults, editInstance, instanceAt, parameters, renderInstance, saveMain, type Instance } from '../src/components/instances'
import { changeLibraries, enabled, globalLibrary, pack as packComponent, unpack as unpackComponent } from '../src/components/libraries'
import { pack as packDisk, unpack as unpackDisk } from '../plugin/projects/format'
import { projectFiles, readProject } from '../src/exchange/project'
import { snapshot, standalonePrototype } from '../src/prototype/export'
import { engine } from '../src/prototype/engine'
import { addFrame } from '../src/workspace/operations'

const kitById = new Map(kits.flatMap(catalog).map(def => [def.id, def] as const))

type Config = {
  id: string
  libraries: readonly string[]
  primary: string
  startId: string
  startComponent: string
  kitA: string
  kitB: string
  nextId: string
  prevId: string
  tryId: string
  business: readonly string[]
}

const CONFIGS: readonly Config[] = [
  {
    id: 'demo-landing',
    libraries: ['shadcn/ui', 'Bootstrap'],
    primary: 'shadcn/ui',
    startId: 'lp-start',
    startComponent: 'kit-shadcn-button',
    kitA: 'lp-kit-a',
    kitB: 'lp-kit-b',
    nextId: 'lp-kit-next',
    prevId: 'lp-kit-prev',
    tryId: 'lp-kit-try',
    business: ['lp-home', 'lp-product', 'lp-book', 'lp-success'],
  },
  {
    id: 'demo-admin',
    libraries: ['Ant Design', 'Element Plus', 'Bootstrap'],
    primary: 'Ant Design',
    startId: 'ad-start',
    startComponent: 'kit-antd-button',
    kitA: 'ad-kit-a',
    kitB: 'ad-kit-b',
    nextId: 'ad-kit-next',
    prevId: 'ad-kit-prev',
    tryId: 'ad-kit-try',
    business: ['ad-f-overview', 'ad-f-orders', 'ad-f-detail', 'ad-f-detail-ex', 'ad-f-exception', 'ad-f-ship', 'ad-f-result'],
  },
]

function create(id: string): Project {
  const starter = starterProjects.find(item => item.id === id)
  assert.ok(starter, `缺少示例工程 ${id}`)
  return starter!.create()
}

function frameOf(project: Project, id: string): Frame {
  const frame = framesOf(project).find(item => item.id === id)
  assert.ok(frame, `${project.id} 缺少画布 ${id}`)
  return frame!
}

function frameWithElement(project: Project, elementId: string): Frame {
  const matches = framesOf(project).filter(frame => !frame.linkedTo && listElements(frame.html).some(node => node.id === elementId))
  assert.equal(matches.length, 1, `${project.id} 元素 ${elementId} 应在一张非关联画布中唯一出现`)
  return matches[0]
}

type ElementNode = ReturnType<typeof listElements>[number]
type KitInstance = { node: ElementNode; def: ComponentDef; kit: ComponentDef; options: Instance }

function instancesOn(project: Project, frame: Frame): KitInstance[] {
  const defs = new Map(project.components.map(def => [def.id, def]))
  return listElements(frame.html).flatMap((node): KitInstance[] => {
    const id = node.attrs['data-ds-component']
    if (!id) return []
    const def = defs.get(id)
    assert.ok(def, `${project.id} ${frame.id} 元素 ${node.id} 引用了未定义组件 ${id}`)
    const kit = kitById.get(id)
    return kit ? [{ node, def: def!, kit, options: decodeInstance(node.attrs['data-ds-overrides']) }] : []
  })
}

function addRootAttribute(html: string, name: string, value: string): string {
  const first = /^<([a-zA-Z][\w-]*)([^>]*)>/.exec(html)
  assert.ok(first, '组件根应为完整元素')
  return `<${first![1]}${first![2]} ${name}="${value}">${html.slice(first![0].length)}`
}

function isKitLibraryInstance(inst: KitInstance, library: string) {
  return inst.kit.library === library
}

for (const cfg of CONFIGS) {
  test(`${cfg.id}：kit 定义与 catalog 一致，教学页与全部真实实例可解码渲染`, () => {
    const p = create(cfg.id)
    const kitComponents = p.components.filter(def => kitById.has(def.id) || def.id.startsWith('kit-'))
    assert.ok(kitComponents.length > 0, `${cfg.id} 未包含任何 kit 组件定义`)
    assert.equal(new Set(p.components.map(def => def.id)).size, p.components.length, `${cfg.id} 组件 ID 应唯一`)
    for (const def of kitComponents) {
      const expected = kitById.get(def.id)
      assert.ok(expected, `${cfg.id} 出现 catalog 中不存在的组件 ${def.id}`)
      assert.deepEqual(def, expected, `${cfg.id} 组件 ${def.id} 与 catalog 定义不一致`)
    }

    for (const frame of framesOf(p)) {
      assert.deepEqual(validateHtml(frame.html), [], `${cfg.id} ${frame.id} HTML 无效`)
      assert.doesNotMatch(frame.html, /<script\b|\son\w+\s*=|(?:src|href)\s*=\s*["'](?:https?:)?\/\/|@import\s/i, `${cfg.id} ${frame.id} 含脚本、外链或内联事件`)
      assert.ok(!/\{\{/.test(frame.html), `${cfg.id} ${frame.id} 残留原始占位`)
    }

    for (const id of [cfg.kitA, cfg.kitB]) {
      const frame = frameOf(p, id)
      const kitInstances = instancesOn(p, frame)
      assert.ok(kitInstances.length > 0, `${cfg.id} 教学页 ${id} 没有真实 kit 实例`)
      assert.ok(frame.name.trim().length > 0, `${cfg.id} 教学页 ${id} 缺少名称`)
    }

    let total = 0
    for (const frame of framesOf(p)) for (const inst of instancesOn(p, frame)) {
      total++
      const { def, options, node } = inst
      if (options.variant) assert.ok(Object.hasOwn(def.variants ?? {}, options.variant), `${cfg.id} ${frame.id} 实例变体 ${options.variant} 未定义`)
      const params = parameters(def)
      for (const key of Object.keys(options.values)) assert.ok(Object.hasOwn(params, key), `${cfg.id} ${def.id} 覆盖参数 ${key} 不是组件参数`)
      const raw = node.attrs['data-ds-overrides']
      assert.ok(raw && raw.startsWith('{'), `${cfg.id} ${frame.id} 元素 ${node.id} 缺少 data-ds-overrides`)
      assert.deepEqual(decodeInstance(raw!), options, `${cfg.id} 实例 ${node.id} 解码不一致`)
      const rendered = renderInstance(def, options, p.components, node.id)
      assert.ok(!/\{\{/.test(rendered), `${cfg.id} 实例 ${node.id} 渲染后仍有占位`)
      assert.match(rendered, /data-ds-id=/, `${cfg.id} 实例 ${node.id} 渲染结果缺少稳定标识`)
    }
    assert.ok(total > 0, `${cfg.id} 没有任何真实 kit 实例`)
    assert.deepEqual(decodeInstance('{bad'), defaults(), '损坏的覆盖参数应安全回退默认')
    assert.deepEqual(decodeInstance(undefined), defaults(), '空覆盖参数应回退默认')
  })

  test(`${cfg.id}：指定组件库实际用于原业务画布，至少三张原业务画布含真实 kit 实例`, () => {
    const p = create(cfg.id)
    const libraryFrames = new Map<string, Set<string>>()
    let businessWithKits = 0
    for (const id of cfg.business) {
      const frame = frameOf(p, id)
      const kitInstances = instancesOn(p, frame)
      if (kitInstances.length) businessWithKits++
      for (const inst of kitInstances) {
        assert.ok(kitById.has(inst.kit.id), `${cfg.id} ${frame.id} 含非 catalog kit 实例 ${inst.kit.id}`)
        const set = libraryFrames.get(inst.kit.library) ?? new Set<string>()
        set.add(frame.id)
        libraryFrames.set(inst.kit.library, set)
      }
    }
    assert.ok(businessWithKits >= 3, `${cfg.id} 至少 3 张原业务画布应含真实 kit 实例，实际 ${businessWithKits}`)
    for (const library of cfg.libraries) {
      const frames = libraryFrames.get(library)
      assert.ok(frames && frames.size > 0, `${cfg.id} 原业务画布未实际使用 ${library}`)
    }
  })

  test(`${cfg.id}：首屏入口与教学页 A/B 的 kit 映射`, () => {
    const p = create(cfg.id)
    const startFrame = frameWithElement(p, cfg.startId)
    const placed = instanceAt(startFrame.html, cfg.startId)
    assert.ok(placed, `${cfg.id} 首屏入口 ${cfg.startId} 不是真实组件实例`)
    assert.equal(placed!.componentId, cfg.startComponent, `${cfg.id} 首屏入口组件应为 ${cfg.startComponent}`)
    const startDef = p.components.find(def => def.id === cfg.startComponent)
    assert.ok(startDef, `${cfg.id} 缺少组件定义 ${cfg.startComponent}`)
    assert.deepEqual(startDef, kitById.get(cfg.startComponent), `${cfg.id} 首屏组件 ${cfg.startComponent} 与 catalog 不一致`)
    assert.equal(startDef!.library, cfg.primary)
    const startOptions = placed!.options
    assert.ok(startOptions.values.text?.trim(), `${cfg.id} 首屏入口应通过覆盖参数提供真实文案`)
    assert.notEqual(startOptions.values.text, startDef!.props?.text, `${cfg.id} 首屏入口应覆盖组件默认文字`)
    assert.ok(placed!.element.text.includes(startOptions.values.text!), `${cfg.id} 首屏覆盖文字未出现在渲染结果中`)

    const a = frameOf(p, cfg.kitA)
    const b = frameOf(p, cfg.kitB)
    assert.ok(instancesOn(p, a).length > 0, `${cfg.id} 教学页 A 没有真实 kit 实例`)
    assert.ok(instancesOn(p, b).length > 0, `${cfg.id} 教学页 B 没有真实 kit 实例`)

    const next = instanceAt(a.html, cfg.nextId)
    assert.ok(next, `${cfg.id} 教学页 A 缺少实例 ${cfg.nextId}`)
    assert.ok(kitById.has(next!.componentId), `${cfg.id} ${cfg.nextId} 不是 catalog kit 实例`)
    assert.equal(kitById.get(next!.componentId)!.library, cfg.primary, `${cfg.id} A 页 ${cfg.nextId} 应与 ${cfg.primary} 同库`)
    assert.ok(p.components.some(def => def.id === next!.componentId), `${cfg.id} A 页 ${cfg.nextId} 缺少主组件`)

    for (const id of [cfg.prevId, cfg.tryId]) {
      const placedGuide = instanceAt(b.html, id)
      assert.ok(placedGuide, `${cfg.id} 教学页 B 缺少实例 ${id}`)
      assert.ok(kitById.has(placedGuide!.componentId), `${cfg.id} 教学页 B 的 ${id} 不是 catalog kit 实例`)
      assert.ok(p.components.some(def => def.id === placedGuide!.componentId), `${cfg.id} 教学页 B 的 ${id} 缺少主组件`)
    }
  })

  test(`${cfg.id}：祖先继承与 active enabled 覆盖所有 kit 实例`, () => {
    const p = create(cfg.id)
    for (const board of p.boards) for (const frame of board.frames) {
      const active = enabled(p, board, frame)
      assert.ok(Array.isArray(active), `${cfg.id} ${frame.id} active enabled 不是数组`)
      assert.deepEqual(active, frame.libraries ?? board.libraries ?? p.libraries, `${cfg.id} ${frame.id} 未按祖先链计算启用库`)
      const libraries = new Set(instancesOn(p, frame).map(inst => inst.kit.library))
      for (const library of libraries) {
        assert.ok(active.includes(library), `${cfg.id} ${frame.id} 使用 ${library} 但祖先或自身未启用`)
      }
    }

    const probe = structuredClone(p)
    const board = probe.boards[0]
    const frame = board.frames[0]
    const sample = instancesOn(probe, frame)[0]
    const library = sample?.kit.library ?? cfg.primary
    // Explicit canvas/board scopes override the project until inheritance is restored.
    changeLibraries(probe,board.id,frame.id,'画布')
    changeLibraries(probe,board.id,frame.id,'画板')
    changeLibraries(probe, board.id, frame.id, '项目', [library, '自定义占位'])
    assert.deepEqual(enabled(probe, board, frame), [library, '自定义占位'])
    changeLibraries(probe, board.id, frame.id, '画板', [library])
    assert.equal(frame.libraries, undefined)
    assert.deepEqual(enabled(probe, board, frame), [library])
    changeLibraries(probe, board.id, frame.id, '画布', [])
    assert.deepEqual(enabled(probe, board, frame), [])
    changeLibraries(probe, board.id, frame.id, '画布')
    assert.deepEqual(enabled(probe, board, frame), [library])
    assert.equal(frame.html, p.boards[0].frames[0].html, '调整库不应改写页面源码')
  })

  test(`${cfg.id}：覆盖参数解码、变体编辑与撤销/重做`, () => {
    const before = create(cfg.id)
    const startFrame = frameWithElement(before, cfg.startId)
    const current = instanceAt(startFrame.html, cfg.startId)
    assert.ok(current, `${cfg.id} 首屏入口不是实例`)
    const raw = current!.element.attrs['data-ds-overrides']
    assert.ok(raw, `${cfg.id} 首屏入口缺少原始覆盖参数`)
    assert.deepEqual(decodeInstance(raw), current!.options, `${cfg.id} 覆盖参数解码不一致`)
    const def = before.components.find(item => item.id === current!.componentId)
    assert.ok(def, `${cfg.id} 缺少组件定义 ${current!.componentId}`)
    assert.deepEqual(def, kitById.get(def!.id), `${cfg.id} 首屏组件定义与 catalog 不一致`)
    assert.ok(current!.options.values.text?.trim(), `${cfg.id} 首屏入口应有文字覆盖`)
    assert.notEqual(current!.options.values.text, def!.props?.text, `${cfg.id} 首屏入口覆盖值不应等于默认值`)

    const variant = Object.keys(def!.variants ?? {})[0]
    assert.ok(variant, `${cfg.id} ${def!.id} 没有可编辑变体`)
    const params = parameters(def!)
    const key = Object.hasOwn(params, 'text') ? 'text' : Object.keys(params)[0]
    assert.ok(key, `${cfg.id} ${def!.id} 没有可覆盖参数`)
    const text = '变体与覆盖验证'
    const nextOptions: Instance = { ...current!.options, variant, values: { ...current!.options.values, [key]: text } }
    const after = applyChange(before, draft => {
      editInstance(draft, startFrame.id, cfg.startId, nextOptions, '')
    })
    assert.equal(after.revision, before.revision + 1)
    const afterFrame = frameOf(after, startFrame.id)
    assert.notEqual(afterFrame.html, startFrame.html, `${cfg.id} 修改变体应改变页面源码`)
    const afterInst = instanceAt(afterFrame.html, cfg.startId)
    assert.ok(afterInst, `${cfg.id} 编辑后实例丢失`)
    assert.equal(afterInst!.componentId, current!.componentId)
    assert.equal(afterInst!.options.variant, variant, `${cfg.id} 变体未写回`)
    assert.equal(afterInst!.options.values[key], text, `${cfg.id} 覆盖参数未写回`)
    assert.ok(afterInst!.element.text.includes(text), `${cfg.id} 新覆盖文案未渲染`)
    assert.ok(!/\{\{/.test(afterFrame.html), `${cfg.id} 编辑后残留占位`)

    const entry: HistoryEntry = { label: '编辑 kit 实例', before, after, at: 1 }
    const undone = undoEntry(after, entry)
    assert.equal(frameOf(undone, startFrame.id).html, startFrame.html, `${cfg.id} 撤销未恢复实例源码`)
    const restored = instanceAt(frameOf(undone, startFrame.id).html, cfg.startId)
    assert.deepEqual(restored?.options, current!.options, `${cfg.id} 撤销未恢复覆盖与变体`)
    const redone = redoEntry(undone, entry)
    assert.equal(frameOf(redone, startFrame.id).html, afterFrame.html, `${cfg.id} 重做未恢复编辑`)
  })

  test(`${cfg.id}：修改 kit 主组件向多页传播并保留覆盖，可撤销/重做`, () => {
    const before = create(cfg.id)
    const usage = new Map<string, number>()
    for (const frame of framesOf(before)) {
      if (frame.linkedTo) continue
      const ids = new Set(listElements(frame.html).map(node => node.attrs['data-ds-component']).filter((id): id is string => !!id && kitById.has(id)))
      for (const id of ids) usage.set(id, (usage.get(id) ?? 0) + 1)
    }
    const ranking = [...usage.entries()].sort((a, b) => b[1] - a[1])[0]
    assert.ok(ranking && ranking[1] >= 2, `${cfg.id} 至少应有一个 kit 主组件被多张画布复用，实际 ${JSON.stringify([...usage])}`)
    const [defId] = ranking!
    const def = before.components.find(item => item.id === defId)!
    assert.deepEqual(def, kitById.get(defId))
    const nextHtml = addRootAttribute(def.html, 'data-kit-sync', '1')
    const nextVariants = Object.fromEntries(Object.entries(def.variants ?? {}).map(([name, html]) => [name, addRootAttribute(html, 'data-kit-sync', '1')]))
    const targets = framesOf(before).filter(frame => !frame.linkedTo && listElements(frame.html).some(node => node.attrs['data-ds-component'] === defId))
    assert.ok(targets.length >= 2, `${cfg.id} 主组件 ${defId} 应被至少两张画布复用`)

    const after = applyChange(before, draft => {
      const current = draft.components.find(item => item.id === defId)!
      saveMain(draft, { ...current, html: nextHtml, variants: nextVariants })
    })
    const updatedDef = after.components.find(item => item.id === defId)!
    assert.equal(updatedDef.version, (def.version ?? 0) + 1, `${cfg.id} 主组件版本应递增`)
    assert.ok(updatedDef.html.includes('data-kit-sync="1"'))
    for (const target of targets) {
      const afterFrame = frameOf(after, target.id)
      assert.ok(afterFrame.html.includes('data-kit-sync="1"'), `${cfg.id} ${target.id} 未同步主组件更新`)
      assert.deepEqual(validateHtml(afterFrame.html), [], `${cfg.id} ${target.id} 更新后 HTML 无效`)
      const beforeInstances = instancesOn(before, target).filter(inst => inst.def.id === defId)
      const afterInstances = instancesOn(after, target).filter(inst => inst.def.id === defId)
      assert.equal(afterInstances.length, beforeInstances.length, `${cfg.id} ${target.id} 实例数量改变`)
      const afterMap = new Map(afterInstances.map(inst => [inst.node.id, inst]))
      for (const old of beforeInstances) {
        const next = afterMap.get(old.node.id)
        assert.ok(next, `${cfg.id} ${target.id} 实例 ${old.node.id} 更新后丢失`)
        assert.equal(next!.node.attrs['data-ds-component'], defId)
        assert.deepEqual(next!.options, old.options, `${cfg.id} ${target.id} 实例 ${old.node.id} 覆盖参数被改写`)
        assert.equal(next!.node.text, old.node.text, `${cfg.id} ${target.id} 实例 ${old.node.id} 显示文案被改写`)
      }
    }
    for (const other of before.components) if (other.id !== defId) {
      assert.deepEqual(after.components.find(item => item.id === other.id), other, `${cfg.id} 更新 ${defId} 不应改动 ${other.id}`)
    }

    const entry: HistoryEntry = { label: '更新 kit 主组件', before, after, at: 1 }
    const undone = undoEntry(after, entry)
    assert.deepEqual(undone.components.find(item => item.id === defId), def, `${cfg.id} 撤销未恢复主组件定义`)
    for (const target of targets) assert.equal(frameOf(undone, target.id).html, target.html, `${cfg.id} 撤销未恢复 ${target.id}`)
    const redone = redoEntry(undone, entry)
    for (const target of targets) assert.equal(frameOf(redone, target.id).html, frameOf(after, target.id).html, `${cfg.id} 重做未恢复 ${target.id}`)
  })

  test(`${cfg.id}：首屏入口与教学页 next/prev/try 跳转可执行`, () => {
    const p = create(cfg.id)
    const probe = (frameId: string) => {
      const base = snapshot(p)
      const id = `probe-${frameId}`
      const api = engine({ ...base, flows: [...base.flows, { id, name: '测试入口', start: frameId }] })
      return api.start(id)
    }
    const click = (frameId: string, elementId: string) => {
      const frame = frameOf(p, frameId)
      assert.ok(listElements(frame.html).some(node => node.id === elementId), `${cfg.id} ${frameId} 缺少交互元素 ${elementId}`)
      const links = p.links.filter(link => link.from === frameId && link.elementId === elementId)
      assert.ok(links.length > 0, `${cfg.id} ${frameId} 元素 ${elementId} 缺少跳转交互`)
      const link = links.find(item => item.trigger === 'click') ?? links[0]
      const run = probe(frameId)
      const signal = { trigger: link.trigger, ids: [elementId], ...(link.trigger === 'key' ? { key: link.targetElement ?? 'Enter' } : {}) }
      const result = run.dispatch(signal)
      assert.ok(result.visual || result.changed, `${cfg.id} ${frameId} 点击 ${elementId} 没有执行任何交互`)
      if (result.visual && (result.visual.action === 'navigate' || result.visual.action === 'overlay')) {
        assert.ok(getFrame(p, result.visual.to), `${cfg.id} ${frameId} ${elementId} 跳到不存在的画布 ${result.visual.to}`)
        if (result.visual.action === 'navigate') assert.equal(run.current(), result.visual.to)
      }
      return { result, run }
    }

    const startFrame = frameWithElement(p, cfg.startId)
    const start = click(startFrame.id, cfg.startId)
    assert.ok(start.result.visual, `${cfg.id} 首屏入口 ${cfg.startId} 应触发跳转`)
    assert.equal(start.result.visual!.action, 'navigate', `${cfg.id} 首屏入口 ${cfg.startId} 应导航到画布`)
    assert.equal(start.run.current(), start.result.visual!.to)

    const next = click(cfg.kitA, cfg.nextId)
    assert.equal(next.result.visual?.action, 'navigate', `${cfg.id} A 页 ${cfg.nextId} 应导航`)
    assert.equal(next.result.visual?.to, cfg.kitB, `${cfg.id} A 页 ${cfg.nextId} 应进入教学页 B`)
    assert.equal(next.run.current(), cfg.kitB)

    const prev = click(cfg.kitB, cfg.prevId)
    assert.equal(prev.result.visual?.action, 'navigate', `${cfg.id} B 页 ${cfg.prevId} 应导航`)
    assert.equal(prev.result.visual?.to, cfg.kitA, `${cfg.id} B 页 ${cfg.prevId} 应返回教学页 A`)
    assert.equal(prev.run.current(), cfg.kitA)

    click(cfg.kitB, cfg.tryId)
  })

  test(`${cfg.id}：Bootstrap 使用官方 CSS、MIT 版权与 scoped 作用域`, () => {
    const version = JSON.parse(readFileSync(new URL('../node_modules/bootstrap/package.json', import.meta.url), 'utf8')).version
    const license = readFileSync(new URL('../node_modules/bootstrap/LICENSE', import.meta.url), 'utf8')
    const source = readFileSync(new URL('../node_modules/bootstrap/dist/css/bootstrap.css', import.meta.url), 'utf8')
    const sheet = bootstrapSheet(source, license, version)
    assert.ok(sheet.startsWith(`<style data-ds-bootstrap="${version}">`), '官方 Bootstrap scoped 样式标识缺失')
    assert.match(sheet, /The Bootstrap Authors/)
    assert.match(sheet, /Permission is hereby granted/)
    assert.match(sheet, /@scope \(\[data-ds-bs\]\)/)

    const p = create(cfg.id)
    let bootstrapFrames = 0
    for (const frame of framesOf(p)) {
      const bootstrapInstances = instancesOn(p, frame).filter(inst => isKitLibraryInstance(inst, 'Bootstrap'))
      const styleBlocks = [...frame.html.matchAll(/<style\b[^>]*data-ds-bootstrap[^>]*>[\s\S]*?<\/style>/gi)].map(match => match[0])
      for (const block of styleBlocks) {
        assert.match(block, /@scope \(\[data-ds-bs\]\)/, `${cfg.id} ${frame.id} Bootstrap 样式未限定作用域`)
        assert.match(block, /The Bootstrap Authors/, `${cfg.id} ${frame.id} Bootstrap 样式缺少版权`)
        assert.match(block, /Permission is hereby granted/, `${cfg.id} ${frame.id} Bootstrap 样式缺少 MIT 许可正文`)
        assert.match(block, /--bs-btn-bg: #0d6efd/, `${cfg.id} ${frame.id} Bootstrap 样式不包含官方声明`)
      }
      if (!bootstrapInstances.length) continue
      bootstrapFrames++
      assert.ok(frame.html.includes(sheet), `${cfg.id} ${frame.id} 未内嵌与本地 Bootstrap ${version} 一致的官方 scoped CSS`)
      assert.equal(styleBlocks.length, 1, `${cfg.id} ${frame.id} 应只注入一份 Bootstrap 样式`)
      assert.doesNotMatch(frame.html, /<link\b/i, `${cfg.id} ${frame.id} 不应引用外部样式表`)
      for (const inst of bootstrapInstances) {
        assert.ok(Object.hasOwn(inst.node.attrs, 'data-ds-bs'), `${cfg.id} ${frame.id} Bootstrap 实例 ${inst.node.id} 缺少 data-ds-bs 作用域根`)
        assert.equal(inst.options.variant === '' || Object.hasOwn(inst.kit.variants ?? {}, inst.options.variant), true)
      }
    }
    assert.ok(bootstrapFrames > 0, `${cfg.id} 没有实际使用 Bootstrap kit 实例的画布`)
  })

  test(`${cfg.id}：工程磁盘格式与浏览器交付文件完整往返`, async () => {
    const p = create(cfg.id)
    const disk = packDisk(p)
    const loaded = unpackDisk({ read: path => disk.get(path) })
    assert.deepEqual(loaded.issues, [])
    assert.equal(loaded.external, false)
    assert.deepEqual(loaded.project, p, `${cfg.id} 磁盘格式往返后工程不一致`)
    assert.deepEqual(await readProject(await projectFiles(p)), p, `${cfg.id} 浏览器交付文件往返后工程不一致`)
    const round = loaded.project
    for (const def of round.components.filter(item => kitById.has(item.id))) assert.deepEqual(def, kitById.get(def.id))
    for (const id of [cfg.kitA, cfg.kitB]) assert.ok(getFrame(round, id), `${cfg.id} 往返后丢失教学页 ${id}`)
  })

  test(`${cfg.id}：离线原型包含教学页与 kit 内容，无外链或编辑态依赖`, () => {
    const p = create(cfg.id)
    const snap = snapshot(p)
    const screens = new Map(snap.screens.map(screen => [screen.id, screen]))
    const startFrame = frameWithElement(p, cfg.startId)
    for (const id of [startFrame.id, cfg.kitA, cfg.kitB]) {
      const screen = screens.get(id)
      assert.ok(screen, `${cfg.id} 离线快照缺少画布 ${id}`)
      const page = screen!.pages['']
      assert.ok(page, `${cfg.id} 画布 ${id} 缺少默认页面`)
      assert.ok(page.safe.length > 0, `${cfg.id} 画布 ${id} 安全页面为空`)
      assert.match(page.safe, /default-src 'none'/, `${cfg.id} 画布 ${id} 缺少 CSP`)
      const bridge = [...page.safe.matchAll(/<script nonce="([\w-]+)">([^<]*)<\/script>/gi)]
      assert.equal(bridge.length,1,'只允许受 CSP nonce 保护的播放器桥接占位符')
      assert.equal(bridge[0][2],page.channel)
      assert.ok(page.safe.includes(`script-src 'nonce-${bridge[0][1]}'`))
      assert.doesNotMatch(page.safe.replace(bridge[0][0],''), /<script\b|<link\b/i, `${cfg.id} 画布 ${id} 含额外脚本或外链`)
      assert.ok(!/\{\{/.test(page.safe), `${cfg.id} 画布 ${id} 离线页面残留占位`)
      assert.match(page.safe, /data-ds-id=/, `${cfg.id} 画布 ${id} 离线页面缺少真实节点`)
    }
    const file = standalonePrototype(p)
    assert.match(file, /^<!doctype html>/)
    assert.match(file, /default-src 'none'/)
    assert.doesNotMatch(file, /<link\b/i)
    const dataMatch = /<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(file)
    assert.ok(dataMatch, `${cfg.id} 离线原型缺少数据脚本`)
    const data = JSON.parse(dataMatch![1])
    assert.equal(data.id, p.id)
    assert.ok(!('components' in data), '离线原型不应内嵌编辑器组件库索引')
    for (const id of [cfg.kitA, cfg.kitB]) {
      const screen = data.screens.find((item: { id: string }) => item.id === id)
      assert.ok(screen, `${cfg.id} 离线原型数据缺少教学页 ${id}`)
      const safe = screen.pages[''].safe as string
      assert.ok(safe.length > 0 && !/\{\{/.test(safe), `${cfg.id} 教学页 ${id} 离线数据异常`)
      assert.match(safe, /data-ds-component=/, `${cfg.id} 教学页 ${id} 离线数据缺少真实实例`)
    }
    const scripts = [...file.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    assert.equal(scripts.length, 2, `${cfg.id} 离线原型应仅包含数据与播放脚本`)
    assert.doesNotThrow(() => new Script(scripts[1][1]), `${cfg.id} 离线原型播放脚本无法解析`)
  })
}

test('组件导入不污染其它项目、未创建项目或新建示例', () => {
  const source = create('demo-landing')
  const other = create('demo-admin')
  const sourceBefore = structuredClone(source)
  const otherBefore = structuredClone(other)
  const catalogDef = kitById.get('kit-shadcn-button')!

  const target = makeProject('导入目标')
  const bundle = packComponent(source, catalogDef.id)
  unpackComponent(target, bundle)
  assert.equal(target.components.length, 1)
  const imported = target.components[0]
  assert.equal(imported.id, catalogDef.id)
  assert.equal(imported.library, globalLibrary)
  assert.equal(imported.name, catalogDef.name)
  assert.equal(imported.html, catalogDef.html)
  assert.deepEqual(imported.variants, catalogDef.variants)
  assert.deepEqual(imported.props, catalogDef.props)
  assert.deepEqual(source, sourceBefore, '全局导入不应改写来源工程')
  assert.deepEqual(other, otherBefore, '全局导入不应改写其它工程')

  const admin = create('demo-admin')
  const mobile = create('demo-mobile')
  const adminBefore = structuredClone(admin)
  const mobileBefore = structuredClone(mobile)
  const boardId = admin.boards[0].id
  const addedId = addFrame(admin, { boardId }, 'copy', { project: source, frameId: 'lp-kit-a' })
  const added = getFrame(admin, addedId)
  assert.ok(added, '跨工程复制后应存在新画布')
  const addedKits = instancesOn(admin, added!)
  assert.ok(addedKits.length > 0, '跨工程复制应带入真实 kit 实例')
  for (const inst of addedKits) {
    const def = admin.components.find(item => item.id === inst.def.id)
    const expected = kitById.get(inst.def.id)
    assert.ok(def && expected, `复制后目标工程缺少组件定义 ${inst.def.id}`)
    assert.equal(def!.html, expected!.html)
    assert.deepEqual(def!.variants, expected!.variants)
    assert.deepEqual(def!.props, expected!.props)
  }
  for (const original of adminBefore.components) {
    assert.deepEqual(admin.components.find(item => item.id === original.id), original, `导入不应改写目标工程已有组件 ${original.id}`)
  }
  assert.deepEqual(source, sourceBefore, '跨工程复制不应改写来源工程')
  assert.deepEqual(mobile, mobileBefore, '跨工程复制不应改写其它已创建工程')

  const mutable = create('demo-landing')
  const untouched = create('demo-landing')
  const untouchedBefore = structuredClone(untouched)
  const mutableKit = mutable.components.find(item => kitById.has(item.id))!
  mutableKit.html = '被污染'
  mutable.boards[0].frames[0].html = '被污染'
  mutable.libraries.push('被污染')
  assert.deepEqual(untouched, untouchedBefore, '修改一个示例工程不应影响另一份实例')
  const fresh = create('demo-landing')
  assert.ok(fresh.components.filter(item => kitById.has(item.id)).every(item => item.html !== '被污染'))
  assert.ok(fresh.boards[0].frames[0].html !== '被污染')
  assert.ok(!fresh.libraries.includes('被污染'))
})
