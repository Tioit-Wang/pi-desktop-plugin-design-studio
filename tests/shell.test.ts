import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyChange } from '../src/core'
import {
  addElement,
  addFrame,
  bind,
  bindings,
  prepare,
  removeSelection,
  selectionFor,
  shortcut,
} from '../src/workspace/operations'
import { example } from '../src/workspace/fixtures'
import { getFrame, makeProject } from '../src/model'

const home = { boardId: 'mobile', frameId: 'home' }
test('DS-11 复制工程依赖但不覆盖目标已有变量，原项目不变', () => {
  const source = prepare(example()),
    dest = makeProject('旅行归档')
  source.tokens = { brand: '#fff', primary: '#abc', unused: 'red' }
  addElement(source, home, '<p style="background:var(--brand);color:var(--primary)">山野</p>')
  dest.tokens.primary = '#123'
  const before = structuredClone(source)
  const p = applyChange(dest, (d) =>
    addFrame(d, { boardId: d.boards[0].id }, 'copy', { project: source, frameId: 'home' }),
  )
  assert.deepEqual(source, before)
  assert.deepEqual(p.tokens, { brand: '#fff', primary: '#123' })
  assert.notEqual(p.boards[0].frames[0].id, 'home')
  assert.doesNotMatch(p.boards[0].frames[0].html, /data-ds-id="hero"/)
  assert.equal(dest.boards[0].frames.length, 0)
})
test('DS-13 从关联视口修改双向同步；独立方案不联动；删除源后保留副本', () => {
  let linked = '',
    variant = ''
  const p = applyChange(prepare(example()), (d) => {
    linked = addFrame(d, home, 'linked')
    variant = addFrame(d, home, 'variant')
  })
  const updated = applyChange(p, (d) => addElement(d, { ...home, frameId: linked }, '<p>新增路线</p>'))
  assert.match(getFrame(updated, 'home')!.html, /新增路线/)
  assert.doesNotMatch(getFrame(updated, variant)!.html, /新增路线/)
  assert.equal(getFrame(updated, linked)?.width, 1440)
  assert.equal(getFrame(updated, variant)?.variantGroup, getFrame(updated, 'home')?.variantGroup)
  const after = applyChange(updated, (d) => removeSelection(d, home))
  assert.equal(getFrame(after, linked)?.linkedTo, undefined)
  assert.deepEqual(selectionFor(after, home), { boardId: home.boardId })
})
test('DS-26 组合输入和文本焦点不触发；重复绑定拒绝且保留原表', () => {
  const event = {
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    isComposing: false,
    defaultPrevented: false,
    key: 'K',
  }
  assert.equal(shortcut(event, true), '')
  assert.equal(shortcut({ ...event, isComposing: true }, false), '')
  assert.equal(shortcut(event, false), bindings.find)
  assert.throws(() => bind(bindings, 'save', bindings.find), /占用/)
  assert.equal(bind(bindings, 'find', 'Mod+j').find, 'Mod+j')
  assert.equal(bindings.find, 'Mod+k')
})
test('DS-51 只读祖先阻止删除，插入后保留有效元素选择', () => {
  const p = prepare(example())
  const id = addElement(p, home, '<p>登录</p>')
  assert.ok(id)
  assert.equal(selectionFor(p, { ...home, elementId: id }).elementId, id)
  const f = getFrame(p, 'home')!
  f.html = f.html.replace('<main ', '<main data-ds-dynamic="true" ')
  assert.throws(() => removeSelection(p, { ...home, elementId: id }), /只读/)
  assert.match(f.html, /登录/)
})
