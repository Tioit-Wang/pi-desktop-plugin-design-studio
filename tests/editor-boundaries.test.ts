import test from 'node:test'
import assert from 'node:assert/strict'
import { listElements, patchElement } from '../src/document'
import { draftState, gradient, gradientCSS, groupSource, ungroupSource, visibility } from '../src/editor/logic'
import { makeBoard, makeFrame, makeProject, type Link } from '../src/model'
import { engine } from '../src/prototype/engine'
import { snapshot } from '../src/prototype/export'
import { addElement, addFrame, removeSelection, selectionFor } from '../src/workspace/operations'

const home = { boardId: 'board', frameId: 'home' }
const link = (id: string, action: string, extra: Partial<Link> = {}): Link => ({
  id, action, from: 'home', to: 'detail', trigger: 'click', transition: 'none', duration: 0, ...extra,
})
const click = { trigger: 'click', ids: [] }
function sample(links: Link[] = []) {
  const p = makeProject('周末路线')
  const board = p.boards[0]
  board.id = home.boardId
  board.frames.push({ ...makeFrame('发现', '<main data-ds-id="root"><nav data-ds-id="bar"><button data-ds-id="go">出发</button></nav><p data-ds-id="note">提示</p></main>'), id: 'home' })
  p.boards.push({ ...makeBoard('详情'), frames: [
    { ...makeFrame('详情'), id: 'detail' }, { ...makeFrame('确认'), id: 'confirm' },
  ] })
  p.links = links
  return p
}

test('DS-21 切换到已删除画板时定位第一张可见画布，清除跨板选择', () => {
  const p = sample()
  p.boards[0].frames[0].hidden = true
  const visible = addFrame(p, home, 'blank')
  const restored = selectionFor(p, { boardId: 'gone', frameId: 'detail', elementId: 'go', itemId: 'missing' })
  assert.deepEqual(restored, { boardId: home.boardId, frameId: visible })
})

test('DS-22 局部删除后多选剔除失效元素；退回单选时不保留伪多选', () => {
  const p = sample()
  const selection = { ...home, elementId: 'note', elementIds: ['note', 'go', 'bar'] }
  removeSelection(p, { ...home, elementId: 'go' })
  assert.deepEqual(selectionFor(p, selection).elementIds, ['note', 'bar'])
  removeSelection(p, { ...home, elementId: 'bar' })
  const next = selectionFor(p, selection)
  assert.equal(next.elementId, 'note')
  assert.equal(next.elementIds, undefined)
})

test('DS-22 非连续编组只移动选中根，不卷入间隔节点或重复嵌套子项', () => {
  const html = '<main data-ds-id="root"><b data-ds-id="a"><i data-ds-id="child">A</i></b><!--中间--><p data-ds-id="keep">B</p><em data-ds-id="c">C</em></main>'
  const result = groupSource(html, listElements(html), ['c', 'child', 'a'], 'pair')
  assert.deepEqual(listElements(result).map(n => [n.id, n.parentId]), [
    ['root', undefined], ['pair', 'root'], ['a', 'pair'], ['child', 'a'], ['c', 'pair'], ['keep', 'root'],
  ])
  assert.match(result, /<\/div><!--中间--><p/)
})

test('DS-22 解组识别属性引号内的大于号，保留内层编组和原始实体', () => {
  const inner = '<div data-ds-id="inside" data-ds-group="true">A &amp; B</div>'
  const html = `<div title="x > y" data-ds-id="outer" data-ds-group="true">${inner}</div>`
  const [outer] = listElements(html)
  assert.equal(ungroupSource(html, outer), inner)
})

test('DS-22 显示导入元素时同时清理 hidden 和 visibility 而不丢失 grid', () => {
  const html = '<section data-ds-id="s" hidden style="display:grid;visibility:hidden;gap:5px"></section>'
  const [node] = listElements(html)
  const [shown] = listElements(patchElement(html, 's', visibility(node)))
  assert.equal(shown.attrs.hidden, undefined)
  assert.equal(shown.style.visibility, undefined)
  assert.equal(shown.style.display, 'grid')
  assert.equal(shown.style.gap, '5px')
})

test('DS-13 删除分区只解除归属，保留其他分区及画布位置', () => {
  const p = sample(), board = p.boards[0]
  addFrame(p, home, 'blank')
  for (const [i, frame] of board.frames.entries()) {
    frame.sectionId = `area-${i}`
    board.items.push({ id: frame.sectionId, kind: 'section', text: '方案', x: frame.x, y: 0, width: 450, height: 900 })
  }
  const x = board.frames.map(f => f.x)
  removeSelection(p, { boardId: board.id, itemId: 'area-0' })
  assert.deepEqual(board.items.map(i => i.id), ['area-1'])
  assert.deepEqual(board.frames.map(f => f.sectionId), [undefined, 'area-1'])
  assert.deepEqual(board.frames.map(f => f.x), x)
})

test('DS-13 从关联视口继续派生时直接指向源画布，几何和编辑标记不串联', () => {
  const p = sample(), board = p.boards[0]
  const first = addFrame(p, home, 'linked')
  Object.assign(board.frames[1], { locked: true, hidden: true, adopted: true, sectionId: 'region' })
  addFrame(p, { ...home, frameId: first }, 'linked')
  const child = board.frames[2]
  assert.equal(child.linkedTo, 'home')
  assert.equal(child.width, 390)
  assert.equal(child.x, board.frames[1].x + board.frames[1].width + 90)
  for (const key of ['locked', 'hidden', 'adopted', 'sectionId']) assert.ok(!Object.hasOwn(child, key))
})

test('DS-17 插入含冲突标识的子树返回新根而非旧节点或新子项', () => {
  const p = sample()
  const id = addElement(p, home, '<div data-ds-id="bar"><span data-ds-id="go">新项</span></div>')
  const nodes = listElements(p.boards[0].frames[0].html)
  assert.ok(id && id !== 'bar')
  assert.equal(nodes.find(n => n.id === id)?.tag, 'div')
  assert.equal(nodes.find(n => n.text === '新项' && n.tag === 'span')?.parentId, id)
  assert.equal(nodes.find(n => n.id === 'go')?.text, '出发')
})

test('DS-24 同位置硬分界色标在方向解析和再次序列化后不反色', () => {
  const g = gradient('linear-gradient(to top left, red, red 50%, blue 50%, blue)')!
  assert.equal(g.angle, 315)
  assert.equal(gradientCSS(g), 'linear-gradient(315deg, red 0%, red 50%, blue 50%, blue 100%)')
  assert.deepEqual(gradient(gradientCSS(g)), g)
})

test('DS-25 外部写入优先于失效草稿诊断，外部内容恰好等于草稿则自动收敛', () => {
  const draft = { base: '<p>旧</p>', text: '<div>编辑中' }
  assert.equal(draftState('<p>外部</p>', draft, ['标签未闭合']), 'conflict')
  assert.equal(draftState(draft.text, draft, ['过期诊断']), 'clean')
})

test('DS-41 删除子树只清理其后代作为触发源或落点的交互，不误删同名异页元素', () => {
  const p = sample([
    link('out', 'navigate', { elementId: 'go' }),
    link('in', 'scroll', { from: 'detail', to: 'home', targetElement: 'go' }),
    link('other', 'navigate', { from: 'detail', to: 'confirm', elementId: 'go' }),
    link('kept', 'navigate', { elementId: 'note' }),
  ])
  p.boards[1].frames[0].html = '<button data-ds-id="go">继续</button>'
  removeSelection(p, { ...home, elementId: 'bar' })
  assert.deepEqual(p.links.map(l => l.id), ['other', 'kept'])
})

test('DS-41 批量删画布一并清理跨板流程入口、连线及批注目标，不删独立流程', () => {
  const p = sample([link('out', 'navigate'), link('in', 'navigate', { from: 'detail', to: 'home' })])
  const extra = addFrame(p, home, 'blank')
  p.flows = ['home', extra, 'detail'].map(start => ({ id: start, name: start, start }))
  const note = { id: 'pin', kind: 'comment' as const, targetId: extra, text: '复核', x: 0, y: 0, width: 60, height: 24 }
  p.boards[1].items.push(note)
  removeSelection(p, { ...home, frameIds: ['home', extra] })
  assert.deepEqual(p.boards[0].frames, [])
  assert.deepEqual(p.flows.map(f => f.start), ['detail'])
  assert.deepEqual(p.links, [])
  assert.equal(note.targetId, undefined)
  assert.equal(p.boards[1].items[0].text, '复核')
})

test('DS-41 同页多个延时交互按定时器标识分派，过期标识无副作用', () => {
  const p = sample(['first', 'second'].map(id => link(id, 'set', { trigger: 'delay', value: `${id} += 1` })))
  const run = engine(snapshot(p)).start(), event = { trigger: 'delay', ids: [] }
  assert.equal(run.dispatch(event, 'gone').changed, false)
  assert.equal(run.dispatch(event, 'second').changed, true)
  assert.equal(run.context().first, undefined)
  assert.equal(run.context().second, 1)
})

test('DS-41 按键过滤先于最近元素匹配；不匹配的子项不吞掉画布快捷键', () => {
  const p = sample([
    link('submit', 'navigate', { trigger: 'key', elementId: 'go', targetElement: 'Enter' }),
    link('help', 'overlay', { trigger: 'key', to: 'confirm', targetElement: 'F1' }),
  ])
  const run = engine(snapshot(p)).start(), event = { trigger: 'key', ids: ['go', 'bar'] }
  assert.equal(run.dispatch({ ...event, key: 'Tab' }).visual, undefined)
  assert.equal(run.dispatch({ ...event, key: 'F1' }).visual?.id, 'help')
  assert.deepEqual(run.layers(), ['home', 'confirm'])
})

test('DS-42 同一输入先绑定再计算数据，排在前面的视觉动作也读取本次新值', () => {
  const p = sample([
    link('show', 'overlay', { trigger: 'input', value: JSON.stringify({ when: 'page.valid', value: '' }) }),
    link('valid', 'toggle', { trigger: 'input', value: JSON.stringify({ when: 'page.city == $input', value: 'page.valid' }) }),
  ])
  const run = engine(snapshot(p)).start()
  const result = run.dispatch({ trigger: 'input', ids: [], binding: 'page.city', value: '溪谷' })
  assert.equal(result.visual?.id, 'show')
  assert.equal(result.changed, true)
  assert.deepEqual(run.context('home').page, { city: '溪谷', valid: true })
  assert.deepEqual(run.context().page, {})
})

test('DS-42 模拟数据触及数组上限时保留第 1000 项，拒绝再追加和外部对象串改', () => {
  const p = sample([link('add', 'set', { value: 'list += $item' })])
  p.data.list = Array(999).fill(0)
  const run = engine(snapshot(p)).start(), item = { route: '青湖' }
  assert.equal(run.dispatch({ ...click, item }).changed, true)
  item.route = '松林'
  assert.equal(run.dispatch({ ...click, item }).changed, false)
  const list = run.context().list as unknown[]
  assert.equal(list.length, 1000)
  assert.deepEqual(list.at(-1), { route: '青湖' })
})

test('DS-42 页面初值和状态受保护，允许更新当前页的嵌套字段但不回写种子', () => {
  const p = sample()
  p.data.pages = { home: { options: { checked: false } } }
  const run = engine(snapshot(p)).start()
  const input = (binding: string) => run.dispatch({ trigger: 'input', ids: [], binding, value: true }).changed
  for (const path of ['page', 'pages.home.options.checked', 'state', 'state.key']) assert.equal(input(path), false)
  assert.equal(input('page.options.checked'), true)
  assert.deepEqual(run.context().page, { options: { checked: true } })
  assert.deepEqual(run.context().pages, { home: { options: { checked: false } } })
})

test('DS-43 从浮层跳转后返回底页而非已关闭的浮层，并恢复底页状态', () => {
  const p = sample()
  p.boards[0].frames[0].states = { 搜索: '<p>搜索中</p>' }
  const run = engine(snapshot(p)).start()
  assert.ok(run.apply(link('s', 'state', { value: '搜索' }), click))
  assert.ok(run.apply(link('open', 'overlay'), click))
  assert.ok(run.apply(link('next', 'navigate', { from: 'detail', to: 'confirm' }), click))
  assert.deepEqual(run.layers(), ['confirm'])
  assert.ok(run.apply(link('return', 'back', { from: 'confirm' }), click))
  assert.deepEqual(run.layers(), ['home'])
  assert.equal(run.context().state, '搜索')
  assert.ok(run.apply(link('reset', 'state', { value: '' }), click))
  assert.equal(run.context().state, '')
})

test('DS-43 导航历史仅保留最近 256 次，原地跳转不挤掉有效返回项', () => {
  const run = engine(snapshot(sample())).start()
  for (let i = 0; i < 257; i++) {
    const to = i % 2 ? 'home' : 'detail'
    assert.ok(run.apply(link('next', 'navigate', { from: run.current(), to }), click))
  }
  assert.equal(run.history.length, 256)
  assert.equal(run.history[0], 'detail')
  const before = [...run.history]
  assert.ok(run.apply(link('self', 'navigate', { from: 'detail', to: 'detail' }), click))
  assert.deepEqual(run.history, before)
})

test('DS-43 智能动画跳过亚像素噪声，恰好半像素的移动仍应用变换', () => {
  const api = engine(snapshot(sample()))
  const rect = { x: 0, y: 0, width: 100, height: 40 }
  assert.equal(api.match({ ...rect, x: .49, y: -.49, width: 100.49 }, rect), undefined)
  assert.equal(api.match({ ...rect, x: -.5 }, rect), 'translate(-0.5px,0px) scale(1,1)')
})
