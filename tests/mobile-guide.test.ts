import test from 'node:test'
import assert from 'node:assert/strict'
import { mobileDemo } from '../src/demos/mobile'
import { addMobileGuide } from '../src/demos/mobile-guide'
import { registerKits } from '../src/demos/kit'
import { catalog, kits } from '../src/components/catalog'
import { validateProject } from '../src/core'
import { framesOf, type Frame, type Link, type Project } from '../src/model'
import { listElements, normalizeHtml, validateHtml } from '../src/document'
import { snapshot } from '../src/prototype/export'
import { engine } from '../src/prototype/engine'

const A = 'mb-kit-a'
const B = 'mb-kit-b'
const FLOW = 'mb-flow-kits'
const before = mobileDemo()
const p = mobileDemo()
addMobileGuide(p)
registerKits(p)
const result: Project = validateProject(p)
for (const frame of framesOf(result)) if (!frame.linkedTo) frame.html = normalizeHtml(frame.html)
const frame = (id: string): Frame => {
  const found = framesOf(result).find(item => item.id === id)
  assert.ok(found, `缺少画布 ${id}`)
  return found!
}
const html = (id: string) => frame(id).html
const els = (id: string) => listElements(html(id))
const link = (id: string): Link => {
  const found = result.links.find(item => item.id === id)
  assert.ok(found, `缺少链接 ${id}`)
  return found!
}
const count = (source: string, needle: string) => source.split(needle).length - 1
const block = (source: string, open: RegExp, close: string, label: string) => {
  const match = open.exec(source)
  assert.ok(match, `缺少 ${label}`)
  const end = source.indexOf(close, match!.index + match![0].length)
  assert.ok(end > match!.index, `${label} 未闭合`)
  return source.slice(match!.index, end + close.length)
}
const defs = new Map(kits.flatMap(catalog).map(def => [def.id, def]))
const rules = engine(snapshot(result))
const kitData = result.data.kit as { arrive: boolean; change: boolean; lead: string; channel: string }

/** 运行时页面里的触发点：根元素与内部原生控件都必须是规范、可编辑、带 kit 主组件标记的实例。 */
const kitRoots = (source: string) => listElements(source).filter(el => (el.attrs['data-ds-component'] ?? '').startsWith('kit-'))

test('MG-01 第三画板独立追加，原两张画板、链接、流程与数据原样保留', () => {
  assert.equal(before.boards.length, 2, '手机主业务仍是两张画板')
  addMobileGuide(p)
  assert.equal(p.boards.length, 3, '重复调用不重复追加')
  assert.equal(result.boards.length, 3)
  assert.deepEqual(p.boards.slice(0, 2), before.boards, '原画板不得被改动')
  assert.deepEqual(p.links.slice(0, before.links.length), before.links, '原链接不得被改动')
  assert.deepEqual(p.flows.slice(0, before.flows.length), before.flows, '原流程不得被改动')
  assert.deepEqual(p.tokens, before.tokens)
  assert.deepEqual(p.components.slice(0, before.components.length), before.components)
  assert.deepEqual(p.assets, before.assets)
  assert.deepEqual(Object.keys(p.data).filter(k => k !== 'kit').sort(), ['fav', 'filter', 'order'])
  assert.deepEqual(p.data.fav, before.data.fav)
  assert.deepEqual(p.data.kit, { arrive: false, change: false, lead: '提前 1 天', channel: '应用内通知' }, '演示数据初始值')

  const board = result.boards.find(b => b.id === 'mb-b-kit')!
  assert.ok(board, '第三画板存在')
  assert.equal(board.name, '移动组件实战')
  assert.deepEqual(board.frames.map(f => f.id), [A, B])
  assert.equal(framesOf(result).length, framesOf(before).length + 2)
  assert.ok(board.frames.every(f => f.width === 390 && f.height === 844), '两张画布均为 390 × 844')
  assert.notEqual(board.frames[0].x, board.frames[1].x)
  assert.ok(board.items.length >= 3 && board.items.every(it => it.targetId === undefined || framesOf(result).some(f => f.id === it.targetId)))
  assert.ok(!framesOf(before).some(f => f.id === A || f.id === B), '新画布 ID 不与旧画布冲突')

  const flow = result.flows.find(f => f.id === FLOW)!
  assert.ok(flow, '命名手机流程 mb-flow-kits 存在')
  assert.equal(flow.start, A)
  assert.equal(flow.device, 'phone')
  assert.match(flow.name, /移动组件实战/)
  const description = flow.description ?? ''
  assert.match(description, /预约提醒/)
  assert.doesNotMatch(description, /mb-kit|mb-f-|mb-flow|kit-vant|kit-ios|data-ds|\$input/, '流程说明为自然语言，不暴露内部 ID')
  assert.equal(result.flows.filter(f => f.id === FLOW).length, 1)
})

test('MG-02 两个页面 HTML 合法：无脚本、无外链、无占位、无重复 ID、安全区完整', () => {
  for (const id of [A, B]) {
    const source = html(id)
    assert.deepEqual(validateHtml(source), [], `${id} HTML 结构错误`)
    assert.equal(normalizeHtml(source), source, `${id} 规范化应幂等`)
    assert.doesNotMatch(source, /<script[\s/>]/i)
    assert.doesNotMatch(source, /\son[a-z]+\s*=/i)
    assert.doesNotMatch(source, /\s(?:src|href|srcset|action|formaction)\s*=\s*["'](?:https?:)?\/\//i)
    assert.doesNotMatch(source, /https?:\/\//i, `${id} 不应出现外链`)
    assert.ok(!/\{\{/.test(source), `${id} 不应残留模板占位`)
    assert.doesNotMatch(source, /undefined|NaN|\[object Object\]|TODO/, `${id} 不应出现未渲染值或 TODO`)

    const infos = els(id)
    const ids = infos.map(el => el.id)
    assert.equal(new Set(ids).size, ids.length, `${id} data-ds-id 不得重复`)
    for (const value of ids) assert.match(value, /^[A-Za-z0-9_-]+$/)
    const declared = (source.match(/data-ds-id="[^"]+"/g) || []).map(s => s.slice(12, -1))
    assert.equal(declared.length, new Set(declared).size, `${id} 声明的 data-ds-id 不得重复`)
    assert.ok(source.includes('class="sb"'), '保留状态栏安全区')
    assert.ok(source.includes('class="homebar"'), '保留底部手势安全区')
    assert.ok(source.includes('var(--safe-bottom)'), '底部安全区取自令牌')
    assert.ok(source.includes('--gutter'), '左右边距取自令牌')
  }
  // 关键文案与边界声明
  assert.match(html(A), /资源 → 组件/, 'A 页说明真实修改入口')
  assert.match(html(A), /编辑选中实例/)
  assert.match(html(A), /不代表官方出品/)
  assert.match(html(A), /设计适配/)
  assert.match(html(B), /演示数据/)
})

test('MG-03 必需链接与真实实例根元素一致（mb-kit-next / mb-kit-prev / mb-kit-try）', () => {
  const ids = result.links.map(l => l.id)
  assert.equal(new Set(ids).size, ids.length, '链接 ID 不得重复')
  for (const id of ['mb-kit-next', 'mb-kit-prev', 'mb-kit-try']) {
    const l = link(id)
    assert.equal(l.elementId, id, `${id}: 触发元素 data-ds-id、link.elementId 与 link.id 一致`)
    assert.equal(l.trigger, 'click')
    assert.equal(l.action, 'navigate')
    assert.equal(l.from, id === 'mb-kit-next' ? A : B)
    const trigger = els(l.from).find(el => el.id === id)
    assert.ok(trigger, `${id}: 触发元素必须在来源画布中`)
    assert.ok((trigger!.attrs['data-ds-component'] ?? '').startsWith('kit-'), `${id}: 触发元素必须是真实内置实例根元素`)
    assert.equal(count(html(l.from), `data-ds-id="${id}"`), 1, `${id}: 根元素 ID 唯一`)
  }
  assert.deepEqual({ from: link('mb-kit-next').from, to: link('mb-kit-next').to }, { from: A, to: B })
  assert.equal(els(A).find(el => el.id === 'mb-kit-next')!.attrs['data-ds-component'], 'kit-vant-button', 'mb-kit-next 是 Vant 按钮实例')
  assert.equal(link('mb-kit-next').transition, 'slide')
  assert.deepEqual({ from: link('mb-kit-prev').from, to: link('mb-kit-prev').to }, { from: B, to: A })
  assert.equal(els(B).find(el => el.id === 'mb-kit-prev')!.attrs['data-ds-component'], 'kit-ios-button')
  assert.deepEqual({ from: link('mb-kit-try').from, to: link('mb-kit-try').to }, { from: B, to: 'mb-f-discover' })
  assert.ok(framesOf(result).some(f => f.id === 'mb-f-discover'), 'mb-kit-try 的目标是已有发现页')
  assert.equal(els(B).find(el => el.id === 'mb-kit-try')!.attrs['data-ds-component'], 'kit-vant-button')
  // A 页次要按钮也是同一条 A→B 的真实入口，避免出现无响应的样本按钮
  assert.equal(link('mb-kit-next-alt').to, B)
  assert.equal(link('mb-kit-next-alt').elementId, 'mb-kit-next-alt')
  // 所有 navigate 链接的来源、触发元素、目标都必须真实存在
  const frameIds = new Set(framesOf(result).map(f => f.id))
  for (const l of result.links) {
    assert.ok(frameIds.has(l.from), `${l.id} 来源画布缺失`)
    if (l.action === 'navigate') assert.ok(frameIds.has(l.to), `${l.id} 目标画布缺失`)
    if (l.elementId) assert.ok(els(l.from).some(el => el.id === l.elementId), `${l.id} 触发元素 ${l.elementId} 不在 ${l.from}`)
    if (l.id.startsWith('mb-kit-')) assert.equal(l.value, undefined, `${l.id} 不依赖 set/toggle 改写数据`)
  }
})

test('MG-04 A/B 至少各 2 个真库实例；Vant、自研 iOS、Ionic 定义已注册且与内置目录一致', () => {
  const aRoots = kitRoots(html(A))
  const bRoots = kitRoots(html(B))
  assert.ok(aRoots.length >= 2, 'A 页至少 2 个真库实例')
  assert.ok(bRoots.length >= 2, 'B 页至少 2 个真库实例')
  assert.equal(new Set(aRoots.map(el => el.id)).size, aRoots.length)
  assert.equal(new Set(bRoots.map(el => el.id)).size, bRoots.length)
  const aComps = new Set(aRoots.map(el => el.attrs['data-ds-component']))
  const bComps = new Set(bRoots.map(el => el.attrs['data-ds-component']))
  for (const id of ['kit-vant-button', 'kit-vant-cell', 'kit-ios-cell', 'kit-ios-segment', 'kit-ionic-button']) assert.ok(aComps.has(id), `A 页缺少 ${id}`)
  for (const id of ['kit-vant-check', 'kit-ios-check', 'kit-vant-select', 'kit-ios-select', 'kit-vant-button', 'kit-ios-button']) assert.ok(bComps.has(id), `B 页缺少 ${id}`)
  assert.ok(aRoots.some(el => el.id === 'mb-kit-next-alt' && el.attrs['data-ds-overrides']?.includes('次要')), '次要变体是同一主组件的变体实例')
  assert.ok(aRoots.some(el => el.attrs['aria-disabled'] === 'true' && el.attrs['inert'] !== undefined), '禁用状态是真实内置状态')

  for (const def of [...aRoots, ...bRoots]) {
    const id = def.attrs['data-ds-component']
    const stored = result.components.find(c => c.id === id)
    assert.ok(stored, `${id} 未注册到项目主组件`)
    assert.deepEqual(stored, defs.get(id), `${id} 定义应与内置目录一致`)
  }
  for (const name of ['Vant', '自研 iOS', 'Ionic', '城浪 · 组件']) assert.ok(result.libraries.includes(name), `缺少组件库 ${name}`)
  // 实例里的库品牌色由分组 --primary 保持，未被全局改写
  assert.ok(html(A).includes('.lib-vant{--primary:#1989fa}') && html(A).includes('.lib-ios{--primary:#007aff}'))
  assert.ok(html(B).includes('.lib-vant{--primary:#1989fa}') && html(B).includes('.lib-ios{--primary:#007aff}'))
})

test('MG-05 B 页真实控件双向绑定：checkbox / select 本体带 data-ds-bind，反馈节点与初始数据一致', () => {
  const b = html(B)
  const arrive = block(b, /<label[^>]*data-ds-id="mb-kit-arrive"[^>]*>/, '</label>', 'Vant 复选框 mb-kit-arrive')
  assert.match(arrive, /data-ds-component="kit-vant-check"/)
  assert.match(arrive, /<input type="checkbox"[^>]*data-ds-bind="kit\.arrive"/, '复选框本体绑定 kit.arrive')
  const change = block(b, /<label[^>]*data-ds-id="mb-kit-change"[^>]*>/, '</label>', 'iOS 复选框 mb-kit-change')
  assert.match(change, /data-ds-component="kit-ios-check"/)
  assert.match(change, /<input type="checkbox"[^>]*data-ds-bind="kit\.change"/, '复选框本体绑定 kit.change')

  const lead = block(b, /<select[^>]*data-ds-id="mb-kit-lead"[^>]*>/, '</select>', 'Vant 选择器 mb-kit-lead')
  const channel = block(b, /<select[^>]*data-ds-id="mb-kit-channel"[^>]*>/, '</select>', 'iOS 选择器 mb-kit-channel')
  const leadOpen = lead.slice(0, lead.indexOf('>') + 1)
  const channelOpen = channel.slice(0, channel.indexOf('>') + 1)
  assert.match(leadOpen, /<select\b/)
  assert.match(leadOpen, /data-ds-component="kit-vant-select"/, '选择器根是 Vant 实例')
  assert.match(leadOpen, /data-ds-bind="kit\.lead"/, '选择器本体绑定 kit.lead')
  assert.match(channelOpen, /<select\b/)
  assert.match(channelOpen, /data-ds-component="kit-ios-select"/, '选择器根是自研 iOS 实例')
  assert.match(channelOpen, /data-ds-bind="kit\.channel"/, '选择器本体绑定 kit.channel')
  assert.match(lead, /aria-label="提前量"/)
  assert.match(channel, /aria-label="提醒渠道"/)
  const options = (source: string) => Array.from(source.matchAll(/<option[^>]*>([^<]*)<\/option>/g), m => m[1])
  assert.deepEqual(options(lead), ['提前 1 天', '提前 2 小时'])
  assert.deepEqual(options(channel), ['应用内通知', '仅票夹角标'])
  const binds = els(B).filter(el => el.attrs['data-ds-bind'])
  assert.equal(options(lead)[0], kitData.lead, '默认选中项与初始数据一致')
  assert.equal(options(channel)[0], kitData.channel, '默认选中项与初始数据一致')
  assert.equal(binds.filter(el => el.tag === 'input' && el.attrs['data-ds-bind'] === 'kit.arrive').length, 1)
  assert.equal(binds.filter(el => el.tag === 'input' && el.attrs['data-ds-bind'] === 'kit.change').length, 1)
  assert.ok(binds.filter(el => el.tag === 'select').length === 2, '两个选择器本体都是绑定控件')
  const leadTexts = binds.filter(el => el.tag !== 'input' && el.tag !== 'select' && el.attrs['data-ds-bind'] === 'kit.lead')
  const channelTexts = binds.filter(el => el.tag !== 'input' && el.tag !== 'select' && el.attrs['data-ds-bind'] === 'kit.channel')
  assert.ok(leadTexts.length >= 2, '提前量同时驱动预览卡与行内反馈')
  assert.ok(channelTexts.length >= 2, '提醒渠道同时驱动预览卡与行内反馈')
  for (const el of [...leadTexts, ...channelTexts]) assert.ok(el.text.trim().length > 0, '绑定文本初始有演示文案')

  // 静态 hidden 必须与初始数据对齐（设计态不执行 data-ds-if，预览/导出由引擎接管）
  for (const id of [A, B]) {
    for (const el of els(id)) {
      const expr = el.attrs['data-ds-if']
      if (!expr) continue
      const visible = rules.condition(result.data as Record<string, unknown>, expr)
      assert.equal(!('hidden' in el.attrs), visible, `${id} ${el.id} [${expr}] 初始 hidden 与数据不一致`)
    }
  }
  assert.ok(els(B).some(el => el.attrs['data-ds-if'] === 'kit.arrive' && 'hidden' in el.attrs))
  assert.ok(els(B).some(el => el.attrs['data-ds-if'] === '!kit.arrive' && !('hidden' in el.attrs)))
})

test('MG-06 原型引擎实测：A→B、勾选/选择写回数据并驱动反馈、B→A 保留并回填、B→发现', () => {
  const run = rules.start(FLOW)
  assert.equal(run.current(), A)

  // A 页两个入口都能进 B；首选是 Vant 主按钮 mb-kit-next
  let step = run.dispatch({ trigger: 'click', ids: ['mb-kit-next'] })
  assert.equal(step.visual?.to, B)
  assert.equal(step.visual?.elementId, 'mb-kit-next')
  assert.equal(run.current(), B)

  // 原生控件 input 事件按 data-ds-bind 写回（与浏览器 bridge 发出的信号同形）
  const bind = (id: string, value: string | boolean, path: string, rootIds: string[] = []) => {
    const res = run.dispatch({ trigger: 'input', ids: [...rootIds, id], value, binding: path })
    assert.equal(res.changed, true, `${path} 应被写回`)
    return run.context(B) as Record<string, Record<string, unknown>>
  }
  let data = bind('mb-kit-arrive-n1', true, 'kit.arrive', ['mb-kit-arrive'])
  assert.equal(data.kit.arrive, true)
  assert.equal(rules.condition(run.context(B), 'kit.arrive'), true)
  assert.equal(rules.condition(run.context(B), '!kit.arrive'), false)
  assert.equal(data.kit.change, false, '未操作的复选框不受影响')
  data = bind('mb-kit-change-n1', true, 'kit.change', ['mb-kit-change'])
  assert.equal(data.kit.change, true)
  data = bind('mb-kit-lead', '提前 2 小时', 'kit.lead', ['mb-kit-lead'])
  assert.equal(data.kit.lead, '提前 2 小时')
  data = bind('mb-kit-channel', '仅票夹角标', 'kit.channel', ['mb-kit-channel'])
  assert.equal(data.kit.channel, '仅票夹角标')
  assert.equal(rules.lookup(data, 'kit.lead'), '提前 2 小时')
  assert.equal(rules.lookup(data, 'kit.channel'), '仅票夹角标')
  data = bind('mb-kit-arrive-n1', false, 'kit.arrive', ['mb-kit-arrive'])
  assert.equal(data.kit.arrive, false, '取消勾选同样写回')
  data = bind('mb-kit-arrive-n1', true, 'kit.arrive', ['mb-kit-arrive'])
  assert.equal(data.kit.arrive, true)

  // 返回 A：数据保留；再次进入 B：数据回填到控件（checked / value）与反馈
  step = run.dispatch({ trigger: 'click', ids: ['mb-kit-prev'] })
  assert.equal(step.visual?.to, A)
  assert.equal(run.current(), A)
  assert.equal((run.context(A) as Record<string, Record<string, unknown>>).kit.lead, '提前 2 小时', '跨页导航保留设置')
  step = run.dispatch({ trigger: 'click', ids: ['mb-kit-next-alt'] })
  assert.equal(step.visual?.to, B)
  assert.equal(run.current(), B)
  data = run.context(B) as Record<string, Record<string, unknown>>
  assert.deepEqual(data.kit, { arrive: true, change: true, lead: '提前 2 小时', channel: '仅票夹角标' }, '再次进入 B 页数据完整回填')

  // B → 发现页
  step = run.dispatch({ trigger: 'click', ids: ['mb-kit-try'] })
  assert.equal(step.visual?.to, 'mb-f-discover')
  assert.equal(run.current(), 'mb-f-discover')

  // 重新开始：回到初始演示数据，静态 HTML 默认态再次成立
  const fresh = rules.start(FLOW)
  assert.equal(fresh.current(), A)
  assert.equal((fresh.context(B) as Record<string, Record<string, unknown>>).kit.arrive, false)
})

test('MG-07 未注册前的纯追加也能通过校验；注册后才补齐主组件与禁用库名不覆盖原有内容', () => {
  const raw = mobileDemo()
  addMobileGuide(raw)
  assert.equal(raw.boards.length, 3)
  const validated = validateProject(structuredClone(raw))
  assert.equal(validated.boards.length, 3)
  assert.ok(validated.components.every(c => c.id.startsWith('mb-c-')), '未调用 registerKits 前不新增主组件')
  assert.ok(raw.libraries.includes('城浪 · 组件'))
  assert.ok(!raw.libraries.includes('Vant'), 'registerKits 之前不声明 Vant 库')
})
