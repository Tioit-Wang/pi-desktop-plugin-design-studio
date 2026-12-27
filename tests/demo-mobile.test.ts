import test from 'node:test'
import assert from 'node:assert/strict'
import {mobileDemo} from '../src/demos/mobile'
import {validateProject} from '../src/core'
import {normalizeHtml, listElements} from '../src/document'
import {index} from '../src/document/source'
import {safeDocument} from '../src/runtime/html'
import {validImage, referenced} from '../src/resources/assets/library'
import {defaults, editInstance, instanceAt, parameters, renderInstance, saveMain} from '../src/components/instances'
import {engine} from '../src/prototype/engine'
import {snapshot} from '../src/prototype/export'
import {framesOf, type Frame, type Link} from '../src/model'

const p = mobileDemo()
const api = engine(snapshot(p))
const ctx0 = {...p.data} as Record<string, unknown>
type Ctx = {fav: Record<string, boolean>; filter: {cat: string; count: number; area: string}; order: {slot: string; slotLabel: string; qty: number; total: number; name: string; phone: string}}
const ctxOf = (run: ReturnType<typeof api.start>) => run.context() as unknown as Ctx
const docs = (f: Frame) => [f.html, ...Object.values(f.states ?? {})]
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
const hasAttr = (tag: string, name: string) => new RegExp(`\\s${name}(?:[\\s=>/]|$)`).test(tag)
const tags = (html: string) => Array.from(html.matchAll(/<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)\/?>/g), m => ({name: m[1], raw: m[0], attrs: m[2] ?? '', at: m.index!}))
const ids = (html: string) => Array.from(html.matchAll(/data-ds-id="([^"]+)"/g), m => m[1])
const when = (l: Link) => { const v = l.value ?? ''; if (!v.startsWith('{')) return {when: '', value: v}; try { const o = JSON.parse(v); return {when: String(o.when ?? ''), value: String(o.value ?? '')} } catch { return {when: '', value: v} } }

test('DM-01 项目元数据、结构与子对象 mb- 前缀唯一', () => {
  assert.equal(p.id, 'demo-mobile')
  assert.equal(p.name, '手机软件（手机参考）')
  assert.equal(p.revision, 0)
  assert.equal(p.updatedAt, 1700000000002)
  assert.equal(p.version, 1)
  assert.ok(validateProject(p).boards.length === 2)
  assert.equal(p.boards.length, 2)
  assert.ok(framesOf(p).length >= 6, '至少 6 画布')
  const first = p.boards[0].frames[0]
  assert.equal(first.id, 'mb-f-discover')
  assert.deepEqual([first.width, first.height], [390, 844])
  assert.ok(first.html.includes('data-ds-id="mb-start"'), '首画布第一个关键入口为 mb-start')
  // 每次调用返回独立工程对象
  const q = mobileDemo(); q.links.pop(); q.boards[0].frames[0].html = ''
  assert.notEqual(mobileDemo().links.length, q.links.length)
  assert.ok(mobileDemo().boards[0].frames[0].html.includes('mb-start'))
  // 所有对象 ID 以 mb- 开头且全局唯一
  const objectIds = [
    ...p.boards.flatMap(b => [b.id, ...b.frames.map(f => f.id), ...b.items.map(i => i.id)]),
    ...p.links.map(l => l.id), ...p.flows.map(f => f.id), ...p.components.map(c => c.id), ...p.assets.map(a => a.id)
  ]
  assert.ok(objectIds.every(id => /^mb-[a-z0-9-]+$/.test(id)), '对象 ID 必须 mb- 前缀')
  assert.equal(new Set(objectIds).size, objectIds.length, '对象 ID 不应重复')
  // 元素级 data-ds-id：全部 mb- 前缀，跨画布与组件实例唯一
  const elementIds = [...objectIds, ...framesOf(p).flatMap(f => docs(f).flatMap(ids))]
  assert.ok(framesOf(p).flatMap(f => docs(f).flatMap(ids)).every(id => /^mb-[a-z0-9-]+$/.test(id)))
  assert.equal(new Set(elementIds).size, elementIds.length, '层级 ID 全局唯一（含实例后代）')
  // 素材与库
  assert.ok(p.assets.length >= 2 && p.libraries.includes('城浪 · 组件'))
  assert.ok(p.flows.length >= 2 && p.flows.every(f => framesOf(p).some(fr => fr.id === f.start)))
  // 画板辅助对象：分区、便签、批注、色板、文字、箭头
  const kinds = new Set<string>(p.boards.flatMap(b => b.items.map(i => i.kind)))
  for (const k of ['section', 'note', 'comment', 'palette', 'text', 'arrow']) assert.ok(kinds.has(k), '缺少辅助对象类型 ' + k)
  const palette = p.boards.flatMap(b => b.items).filter(i => i.kind === 'palette')
  assert.ok(palette.length >= 2 && palette.every(i => (i.text.match(/#[0-9a-f]{6}/gi) ?? []).length >= 6))
  for (const item of p.boards.flatMap(b => b.items)) if (item.kind === 'comment') assert.ok(framesOf(p).some(f => f.id === item.targetId), '批注应指向存在的画布：' + item.id)
  // 令牌与规范
  assert.ok(Object.keys(p.tokens).length >= 20)
  assert.ok(!/[;{}<>]/.test(Object.values(p.tokens).join('')))
  for (const word of ['使命', '令牌', '主组件', '禁止']) assert.ok(p.design.includes(word), 'DESIGN.md 缺少 ' + word)
})

test('DM-02 全部画布源码可解析、清理后 ID 不丢失、无脚本/外链/原始占位/emoji', () => {
  const all = framesOf(p).flatMap(f => docs(f))
  for (const html of all) {
    const tree = index(html)
    assert.deepEqual(tree.errors, [], 'HTML 结构错误')
    const before = ids(html)
    assert.equal(new Set(before).size, before.length, '同一画布内 data-ds-id 重复')
    const safe = safeDocument(html, p.tokens, false)
    assert.deepEqual(ids(safe).sort(), [...before].sort(), 'safeDocument 清理不得丢弃或改动 data-ds-id')
    assert.ok(!/\{\{|<%=?|\$\{/.test(html), '静态画布不应出现原始模板占位')
    assert.ok(!/<script\b/i.test(html), '页面不允许脚本')
    assert.ok(!/\son[a-z]+\s*=/i.test(html), '页面不允许内联事件')
    assert.ok(!/https?:\/\//i.test(html), '页面不允许外链')
    assert.ok(!/url\(\s*['"]?(?!#|data:)/i.test(html), 'CSS 不允许外部 url()')
    assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(html), '页面不允许 emoji')
    // 设计态可读：首屏不出现错误/成功提示叠层（不使用 position:fixed 的提示条）
    assert.ok(!/toast|alert|notice/i.test(html.replace(/class="[^"]*"/g, '')), '不应有提示叠层类')
  }
  for (const c of p.components) assert.ok(!/https?:\/\//i.test(c.html) && !/<script/i.test(c.html))
})

test('DM-03 设计态（不执行绑定/条件）与初始数据一致：hidden 与 data-ds-if、默认文案与 data-ds-bind 对齐', () => {
  for (const f of framesOf(p)) for (const html of docs(f)) for (const t of tags(html)) {
    const expr = attr(t.raw, 'data-ds-if')
    if (expr !== undefined) {
      const expectedHidden = !api.condition(ctx0, expr)
      assert.equal(hasAttr(t.raw, 'hidden'), expectedHidden, `${f.id} 条件 ${expr} 的静态 hidden 与初始数据不一致`)
    }
    const path = attr(t.raw, 'data-ds-bind')
    if (path !== undefined) {
      const want = String(api.lookup(ctx0, path))
      let got: string
      if (t.name === 'input') got = attr(t.raw, 'value') ?? ''
      else {
        const open = t.at + t.raw.length
        const close = html.indexOf(`</${t.name}>`, open)
        got = html.slice(open, close).replace(/<[^>]+>/g, '').trim()
      }
      assert.equal(got, want, `${f.id} 绑定 ${path} 的静态默认值应为 ${want}，实际 ${got}`)
    }
  }
  // 票夹首屏：票根分支可见、空分支隐藏
  const tk = framesOf(p).find(f => f.id === 'mb-f-tickets')!.html
  assert.match(tk, /<div data-ds-id="mb-tk-full" data-ds-if="order.qty > 0">/)
  assert.match(tk, /<div class="void" data-ds-id="mb-tk-empty" data-ds-if="order.qty < 1" hidden>/)
  assert.match(tk, /<div class="appbar head">/)
  // 空状态分支在初始数据下应为 hidden，且插画只作用于直接子 svg（不污染按钮图标）
  assert.match(tk, /\.void>svg\{width:280px;height:180px/)
  assert.ok(!/\.void svg\{/.test(tk))
})

test('DM-04 素材：base64 SVG 通过 validImage、被页面实际引用，且至少一项嵌入页面', () => {
  for (const a of p.assets) {
    assert.equal(a.kind, 'svg')
    assert.match(a.data, /^data:image\/svg\+xml;base64,/)
    assert.ok(validImage(a.data), a.id + ' 必须是合法 base64 SVG 素材')
    assert.ok(referenced(p, a), a.id + ' 应被工程实际引用')
  }
  const logo = p.assets.find(a => a.id === 'mb-a-logo')!
  const qr = p.assets.find(a => a.id === 'mb-a-qr')!
  assert.ok(framesOf(p).find(f => f.id === 'mb-f-discover')!.html.includes(`src="${logo.data}"`), '首页以 <img> 使用品牌标素材')
  assert.ok(framesOf(p).find(f => f.id === 'mb-f-tickets')!.html.includes(`src="${qr.data}"`), '电子票以 <img> 使用入场码素材')
  const withData = framesOf(p).filter(f => docs(f).some(h => h.includes('data:image/svg+xml;base64,')))
  assert.ok(withData.length >= 2)
})

test('DM-05 令牌引用完整、组件与实例可往返', () => {
  const allCode = [...framesOf(p).flatMap(f => docs(f)), ...p.components.flatMap(c => [c.html, ...Object.values(c.variants ?? {})])].join('\n')
  const used = new Set(Array.from(allCode.matchAll(/var\(--([\w-]+)/g), m => m[1]))
  for (const name of used) assert.ok(Object.hasOwn(p.tokens, name), '使用了未定义令牌 --' + name)
  assert.ok(used.size >= 14)
  const defs = p.components
  for (const def of defs) {
    const params = parameters(def)
    for (const k of Object.keys(params)) assert.ok(Object.hasOwn(def.props ?? {}, k), `${def.id} 参数 ${k} 缺少默认值`)
    const out = renderInstance(def, defaults(), defs, 'mb-test-' + def.id)
    assert.ok(out.includes(`data-ds-component="${def.id}"`) && out.includes('data-ds-id="mb-test-' + def.id + '"'))
    assert.ok(!/\{\{/.test(out), 'renderInstance 不应残留占位符')
    for (const v of Object.keys(def.variants ?? {})) assert.ok(!/\{\{/.test(renderInstance(def, {...defaults(), variant: v}, defs)))
  }
  const placed: string[] = []
  for (const f of framesOf(p)) {
    for (const t of tags(f.html)) {
      const comp = attr(t.raw, 'data-ds-component'); if (!comp) continue
      const rootId = attr(t.raw, 'data-ds-id')!
      placed.push(comp)
      const at = instanceAt(f.html, rootId)
      assert.ok(at, `${f.id} ${rootId} 应识别为组件实例`)
      assert.equal(at.componentId, comp)
      assert.ok(defs.some(d => d.id === comp))
      const options = JSON.parse(JSON.stringify(at.options))
      const clone = mobileDemo()
      const target = framesOf(clone).find(x => x.id === f.id)!
      const before = target.html
      // 同一组参数重渲染：手写实例即主组件的规范输出，结构保持稳定
      editInstance(clone, f.id, rootId, options, '')
      assert.ok(target.html.includes(`data-ds-component="${comp}"`), '实例编辑后应保留主组件关联')
      assert.ok(listElements(target.html).some(e => e.id === rootId))
      assert.equal(instanceAt(target.html, rootId)?.componentId, comp)
      assert.equal(listElements(target.html).length, listElements(before).length, '同参重渲染后节点数量不变')
      // 修改覆盖值：仅文案变化，组件关联与根元素 ID 保留
      const edited = {...options, values: {...options.values, ...(Object.hasOwn(options.values, 'title') ? {title: '测试标题'} : {label: '测试按钮'})}}
      editInstance(clone, f.id, rootId, edited, '')
      assert.ok(target.html.includes('测试按钮') || target.html.includes('测试标题'), '修改覆盖值后实例文案应更新')
      assert.equal(instanceAt(target.html, rootId)?.componentId, comp)
      assert.ok(listElements(target.html).some(e => e.id === rootId))
    }
  }
  for (const c of ['mb-c-btn', 'mb-c-chip', 'mb-c-event', 'mb-c-ticket']) assert.ok(placed.filter(x => x === c).length >= 1, c + ' 至少放置一个实例')
  assert.ok(placed.length >= 7, '实例数量不足：' + placed.length)
  // 修改主组件后同步实例
  const copy = mobileDemo()
  const btn = copy.components.find(c => c.id === 'mb-c-btn')!
  const baseVersion = btn.version ?? 0
  saveMain(copy, {...btn, description: '已更新说明', version: btn.version})
  assert.equal(copy.components.find(c => c.id === 'mb-c-btn')!.version, baseVersion + 1)
  assert.ok(framesOf(copy).find(f => f.id === 'mb-f-components')!.html.includes('data-ds-component="mb-c-btn"'))
})

test('DM-06 交互清单：每条交互都能在原型引擎中执行', () => {
  const flowIds = p.flows.map(f => f.id)
  const fresh = (flowId: string) => api.start(flowId)
  const replay = (flowId: string, ops: string[]) => {
    const run = fresh(flowId)
    for (const op of ops) {
      const [kind, a, b] = op.split('|')
      if (kind === 'c') run.dispatch({trigger: 'click', ids: [a]})
      else if (kind === 'l') run.dispatch({trigger: 'load', ids: []}, a)
      else run.dispatch({trigger: 'input', ids: [a], binding: b, value: '测试'})
    }
    return run
  }
  const key = (run: ReturnType<typeof fresh>) => JSON.stringify([run.current(), run.overlays, run.history, [...run.states], ctxOf(run).fav, ctxOf(run).filter, ctxOf(run).order])
  const visual = (l: Link) => ['navigate', 'overlay', 'back', 'close'].includes(l.action) && when(l).when === ''
  // 仅用真正的页面/浮层/返回入口做定位，保证「可执行」依赖真实的导航路径
  function position(target: string) {
    for (const flow of p.flows) {
      const start = replay(flow.id, [])
      if (start.current() === target) return start
      const seen = new Set([key(start)])
      const queue: string[][] = [[]]
      while (queue.length) {
        const ops = queue.shift()!
        if (ops.length >= 7) continue
        const run = replay(flow.id, ops)
        const candidates = [...new Set(p.links.filter(l => l.from === run.current() && l.trigger === 'click' && visual(l)).map(l => l.elementId!))]
        for (const id of candidates) {
          const next = [...ops, 'c|' + id]
          const r2 = replay(flow.id, next)
          if (r2.current() === target) return r2
          const k = key(r2)
          if (!seen.has(k) && seen.size < 600) { seen.add(k); queue.push(next) }
        }
      }
    }
    return undefined
  }
  assert.ok(flowIds.length >= 2)
  const checked: string[] = []
  for (const l of p.links) {
    assert.ok(Object.hasOwn(api.actions, l.action) && Object.hasOwn(api.triggers, l.trigger) && Object.hasOwn(api.transitions, l.transition))
    if (!['navigate', 'overlay', 'state', 'close', 'back'].includes(l.action)) assert.equal(l.to, '', l.id + ' 非跳转动作 to 应为空')
    if (['navigate', 'overlay'].includes(l.action)) assert.ok(framesOf(p).some(f => f.id === l.to), l.id + ' 目标画布不存在')
    if (l.trigger === 'load') continue // 进入画布时由播放器派发，见 DM-08
    const run = position(l.from)
    assert.ok(run, `无法通过页面入口到达 ${l.from}（${l.id}）`)
    assert.ok(docs(framesOf(p).find(f => f.id === l.from)!).some(h => ids(h).includes(l.elementId!)), `${l.id} 的触发元素 ${l.elementId} 不在来源画布中`)
    const res = run.dispatch({trigger: l.trigger, ids: [l.elementId!]}, l.id)
    assert.ok(res.changed || res.visual?.id === l.id, `交互不可执行：${l.id} (${l.from}#${l.elementId} ${l.action})`)
    checked.push(l.id)
  }
  assert.ok(checked.length >= 60, '可执行交互数量 ' + checked.length)
  assert.equal(p.links.filter(l => l.trigger === 'load').length, 2)
  for (const l of p.links.filter(l => l.trigger === 'load')) { assert.equal(l.elementId, undefined); assert.equal(l.action, 'set'); assert.equal(l.from, 'mb-f-book') }
})

test('DM-07 主路径：发现 → 详情 → 选场次/人数 → 成功 → 票夹 → 返回；收藏/筛选/浮层数据联动', () => {
  const run = api.start('mb-flow-book')
  const click = (id: string, opts: {trigger?: string; value?: string; binding?: string} = {}) => run.dispatch({trigger: opts.trigger ?? 'click', ids: [id], ...(opts as object)} as never)
  assert.equal(run.dispatch({trigger: 'click', ids: ['mb-start']}).visual?.to, 'mb-f-detail')
  assert.equal(run.current(), 'mb-f-detail')
  // 收藏切换（详情）
  click('mb-detail-fav'); assert.equal((ctxOf(run).fav as Record<string, boolean>).night, true)
  click('mb-detail-fav'); assert.equal((ctxOf(run).fav as Record<string, boolean>).night, false)
  assert.equal(click('mb-book').visual?.to, 'mb-f-book')
  // 场次：两条 set 一起生效，绑定文案同步
  click('mb-slot-sun'); assert.equal(ctxOf(run).order.slot, 'sun'); assert.equal(ctxOf(run).order.slotLabel, '周日 19:30')
  click('mb-slot-fri'); assert.equal(ctxOf(run).order.slotLabel, '周五 19:30')
  click('mb-slot-sat'); assert.equal(ctxOf(run).order.slotLabel, '周六 19:30')
  // 先按合计条件改 total，再按数量条件改 qty：边界 2→1、5→6 价格不脱节
  const order = () => ctxOf(run).order as {qty: number; total: number}
  assert.deepEqual([order().qty, order().total], [2, 136])
  click('mb-minus'); assert.deepEqual([order().qty, order().total], [1, 68])
  click('mb-minus'); assert.deepEqual([order().qty, order().total], [1, 68], '1 张为下限')
  for (const q of [2, 3, 4, 5, 6]) { click('mb-plus'); assert.deepEqual([order().qty, order().total], [q, q * 68], `${q} 张`) }
  click('mb-plus'); assert.deepEqual([order().qty, order().total], [6, 408], '6 张为上限')
  click('mb-minus'); assert.deepEqual([order().qty, order().total], [5, 340], '5→6→5 后价格同步')
  click('mb-minus'); click('mb-minus'); click('mb-minus')
  assert.deepEqual([order().qty, order().total], [2, 136])
  // 输入绑定
  assert.equal(click('mb-name', {trigger: 'input', binding: 'order.name', value: '陈阿浪'}).changed, true)
  assert.equal(click('mb-phone', {trigger: 'input', binding: 'order.phone', value: '139 0000 1234'}).changed, true)
  assert.equal(ctxOf(run).order.name, '陈阿浪')
  // 成功 → 票夹 → 退订 → 恢复
  assert.equal(click('mb-confirm').visual?.to, 'mb-f-success')
  assert.equal(click('mb-goto-tickets').visual?.to, 'mb-f-tickets')
  const cancel = click('mb-ticket-cancel')
  assert.equal(cancel.changed, true); assert.equal(run.current(), 'mb-f-tickets')
  assert.deepEqual([order().qty, order().total], [0, 0])
  click('mb-ticket-restore'); assert.deepEqual([order().qty, order().total], [2, 136])
  // 返回：详情返回发现；票夹底部「发现」直达；返回历史可用
  assert.equal(click('mb-tabt-discover').visual?.to, 'mb-f-discover')
  click('mb-start'); assert.equal(run.current(), 'mb-f-detail')
  assert.equal(click('mb-detail-back').visual?.action, 'back'); assert.equal(run.current(), 'mb-f-discover')
})

test('DM-08 退订后重新预约：进入选场次页由 load 自愈为 1 张 ¥68，成功页与票夹不再是 0 张或空状态', () => {
  const run = api.start('mb-flow-empty')
  const click = (id: string) => run.dispatch({trigger: 'click', ids: [id]})
  assert.equal(run.current(), 'mb-f-tickets')
  click('mb-ticket-cancel')
  assert.deepEqual([ctxOf(run).order.qty, ctxOf(run).order.total], [0, 0])
  click('mb-empty-discover'); assert.equal(run.current(), 'mb-f-discover')
  click('mb-start'); click('mb-book'); assert.equal(run.current(), 'mb-f-book')
  // 播放器进入画布后逐条派发 load
  for (const l of p.links.filter(l => l.trigger === 'load')) run.dispatch({trigger: 'load', ids: []}, l.id)
  assert.deepEqual([ctxOf(run).order.qty, ctxOf(run).order.total], [1, 68])
  click('mb-confirm'); assert.equal(run.current(), 'mb-f-success')
  click('mb-goto-tickets'); assert.equal(run.current(), 'mb-f-tickets')
  // 票夹同页条件：qty=1 → 票根分支显示、空分支隐藏（与 data-ds-if 求值一致）
  const ctx = {...run.context()}
  const tk = framesOf(p).find(f => f.id === 'mb-f-tickets')!.html
  const full = tags(tk).find(t => attr(t.raw, 'data-ds-id') === 'mb-tk-full')!
  const empty = tags(tk).find(t => attr(t.raw, 'data-ds-id') === 'mb-tk-empty')!
  assert.equal(api.condition(ctx, attr(full.raw, 'data-ds-if')!), true, '重新预约后票根应显示')
  assert.equal(api.condition(ctx, attr(empty.raw, 'data-ds-if')!), false, '重新预约后空状态不应显示')
  // 空态（qty=0）时相反
  const zero = {...ctx, order: {...(ctx.order as object), qty: 0, total: 0}}
  assert.equal(api.condition(zero, attr(full.raw, 'data-ds-if')!), false)
  assert.equal(api.condition(zero, attr(empty.raw, 'data-ds-if')!), true)
  // 空 → 票夹恢复 → 底部发现 → 再点票夹：仍是票根
  click('mb-ticket-cancel'); assert.equal(api.condition({...run.context()}, attr(empty.raw, 'data-ds-if')!), true)
  click('mb-ticket-restore'); assert.deepEqual([ctxOf(run).order.qty, ctxOf(run).order.total], [2, 136])
  click('mb-tabt-discover'); assert.equal(run.current(), 'mb-f-discover')
  click('mb-tab-tickets'); assert.equal(run.current(), 'mb-f-tickets')
  assert.equal(api.condition({...run.context()}, attr(full.raw, 'data-ds-if')!), true)
})

test('DM-09 浮层（本周速览）：打开、分类/区域/收藏共享数据、关闭与遮罩返回', () => {
  const run = api.start('mb-flow-fav')
  const click = (id: string) => run.dispatch({trigger: 'click', ids: [id]})
  click('mb-tab-filter')
  assert.deepEqual(run.layers(), ['mb-f-discover', 'mb-f-filter'])
  // 浮层打开时，底层的收藏/筛选入口不属于当前层；当前层为浮层
  assert.equal(run.current(), 'mb-f-filter')
  click('mb-fc-live'); assert.deepEqual([ctxOf(run).filter.cat, ctxOf(run).filter.count], ['live', 6])
  click('mb-fd-huangpu'); assert.equal(ctxOf(run).filter.area, 'huangpu')
  click('mb-ff-night'); assert.equal(ctxOf(run).fav.night, true)
  click('mb-fc-mkt'); assert.deepEqual([ctxOf(run).filter.cat, ctxOf(run).filter.count], ['mkt', 5])
  click('mb-fc-all'); assert.deepEqual([ctxOf(run).filter.cat, ctxOf(run).filter.count], ['all', 24])
  // 关闭浮层后，底层画布仍读取同一份数据
  assert.equal(click('mb-filter-done').visual?.action, 'close')
  assert.deepEqual(run.layers(), ['mb-f-discover'])
  assert.equal(ctxOf(run).fav.night, true)
  click('mb-open-filter'); assert.deepEqual(run.layers(), ['mb-f-discover', 'mb-f-filter'])
  // 引擎的遮罩点击 = back：关闭浮层且不改变数据
  const back: Link = {id: 'mask', from: 'mb-f-filter', to: '', trigger: 'click', action: 'back', transition: 'fade', duration: 180}
  assert.ok(run.apply(back, {trigger: 'click', ids: []}))
  assert.deepEqual(run.layers(), ['mb-f-discover'])
  assert.equal(run.apply({...back, from: 'mb-f-discover', id: 'none'}, {trigger: 'click', ids: []}), false, '无历史时返回不生效')
  assert.equal(run.current(), 'mb-f-discover')
  // 浮层可直接去票夹 / 深色详情
  click('mb-tab-filter'); assert.equal(click('mb-filter-tickets').visual?.to, 'mb-f-tickets')
  click('mb-tabt-filter'); assert.equal(click('mb-filter-dark').visual?.to, 'mb-f-dark')
  click('mb-dark-back'); assert.equal(run.current(), 'mb-f-detail')
})

test('DM-10 深色方案、流程说明与示例工程接入（normalize + validate）', () => {
  const dark = framesOf(p).find(f => f.id === 'mb-f-dark')!
  const light = framesOf(p).find(f => f.id === 'mb-f-detail')!
  assert.equal(dark.width, 390); assert.equal(dark.height, 844)
  assert.equal(dark.variantGroup, light.variantGroup)
  assert.ok(dark.html.includes('mb-dark-fav') && !dark.html.includes('data-ds-id="mb-detail-fav"'))
  // 流程说明面向用户：精炼、不含内部 ID
  for (const f of p.flows) {
    assert.ok(f.name.length >= 4 && (f.description ?? '').length >= 12 && (f.description ?? '').length <= 130, '流程说明长度：' + f.id)
    assert.ok(!/mb-|mb_|data-ds/.test(f.description ?? ''), '流程说明不应暴露内部 ID：' + f.id)
    assert.equal(f.device, 'phone')
  }
  assert.ok(p.flows.some(f => f.name.includes('预约')) && p.flows.some(f => f.start === 'mb-f-tickets') && p.flows.some(f => f.start === 'mb-f-components'))
  // 与 src/demos/index.ts 的 starter 接入方式一致：规范化后仍通过校验，链接与交互元素保持
  const normalized = structuredClone(p)
  for (const f of framesOf(normalized)) f.html = normalizeHtml(f.html)
  const again = validateProject(normalized)
  for (const f of framesOf(again)) {
    const list = listElements(f.html)
    const set = new Set(list.map(e => e.id))
    assert.equal(set.size, list.length, f.id + ' 规范化后元素 ID 唯一')
  }
  for (const l of again.links) {
    if (!l.elementId) continue
    const from = framesOf(again).find(f => f.id === l.from)!
    assert.ok(listElements(from.html).some(e => e.id === l.elementId), '规范化后交互元素仍存在：' + l.id)
  }
  // 体积限制（约 180KB 内）
  const bytes = Buffer.byteLength(JSON.stringify(p), 'utf8')
  assert.ok(bytes < 180 * 1024, '工程 JSON 超过 180KB：' + bytes)
})
