import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectStyles,listElements,moveElement,patchElement,patchRule,validateHtml} from '../src/document'
import {ancestors,defaultGradient,delta,draftState,gradient,gradientCSS,groupSource,hexColor,isGroup,isHidden,isLocked,layout,mixed,moveBefore,nodeAt,quantity,selectedRoots,shadowCSS,shadowParts,splitCSS,ungroupSource,visibility} from '../src/editor/logic'

const sample='<!--保留-->\r\n<main data-ds-id="root"><div data-ds-id="a" style="display:flex"><b data-ds-id="b">山🌲</b></div><p data-ds-id="c">远行</p></main>'
const nodes=listElements(sample),[root,a,b,c]=nodes

test('DS-22-U1 祖先路径、去重、父子归一化和源顺序',()=>{
  assert.deepEqual(ancestors(nodes,'b').map(n=>n.id),['root','a','b'])
  assert.deepEqual(selectedRoots(nodes,['c','b','a','c','missing']),[a,c])
  assert.deepEqual(selectedRoots(nodes,['c','root','b']),[root])
  assert.deepEqual(ancestors(nodes,'missing'),[])
})
test('DS-22-U2 祖先锁定、隐藏恢复原 display 值',()=>{
  const locked=patchElement(sample,'a',{attrs:{'data-ds-locked':'true'}})
  assert(ancestors(listElements(locked),'b').some(isLocked))
  const hidden=patchElement(sample,'a',visibility(a)),n=listElements(hidden)[1]
  assert(isHidden(n));assert.equal(n.style.display,'none')
  const visible=listElements(patchElement(hidden,'a',visibility(n)))[1]
  assert(!isHidden(visible));assert.equal(visible.style.display,'flex')
})
test('DS-22-U3 编组与解组保留内容、标识和空白，拒绝跨父级',()=>{
  const html=groupSource(sample,nodes,['c','a'],'group-test')
  const group=listElements(html)[1]
  assert(isGroup(group));assert.equal(listElements(html).find(n=>n.id==='c')?.parentId,group.id)
  assert.equal(ungroupSource(html,group),sample)
  assert.throws(()=>groupSource(sample,nodes,['c','b'],'g'))
  assert.throws(()=>groupSource(sample,nodes,['c'],'root'))
})
test('DS-23-U1 上下重排和跨容器移入，防止循环',()=>{
  const reordered=moveBefore(sample,c,a.start)
  assert.deepEqual(listElements(reordered).map(n=>n.id),['root','c','a','b'])
  assert.equal(moveBefore(sample,a,c.end),reordered)
  assert.equal(listElements(moveElement(sample,'c','a','b'))[2].parentId,'a')
  assert.throws(()=>moveBefore(sample,a,b.start))
})
test('DS-23-U2 布局切换清除互斥值、网格跨度和等比分配写回',()=>{
  let html=patchElement(sample,'a',{style:layout('grid')})
  assert.equal(listElements(html)[1].style['grid-template-columns'],'repeat(2, minmax(0, 1fr))')
  html=patchElement(html,'b',{style:{'grid-column':'span 2','min-width':'0',flex:'1 1 0%'}})
  assert.equal(listElements(html)[2].style['grid-column'],'span 2')
  html=patchElement(html,'a',{style:layout('flex')})
  assert.equal(listElements(html)[1].style['grid-template-columns'],undefined)
  assert.equal(listElements(html)[2].style.flex,'1 1 0%')
  assert.equal(listElements(patchElement(html,'a',{style:layout('free')}))[1].style.position,'relative')
})
test('DS-24-U1 表达式、精度、负值、单位和混合值',()=>{
  assert.equal(quantity('(30 + 2) * 3 / 2'),'48px')
  assert.equal(quantity('1.2rem + .3rem'),'1.5rem')
  assert.equal(quantity('100% / 3'),'33.333%')
  assert.equal(quantity('-10 + 2×3','deg'),'-4deg')
  assert.equal(quantity('0.5','',0,1),'0.5')
  assert.equal(mixed(['a','a']),'a');assert.equal(mixed(['a',undefined]),'混合')
  for(const value of ['12px + 1em','2px * 5px','2/0','-2','12aaa','alert(1)','1.2.3','()','']) assert.throws(()=>quantity(value,'px',0))
})
test('DS-24-U2 颜色与 alpha 转换，渐变节点有序及非法输入',()=>{
  assert.equal(hexColor('#AbC8'),'#aabbcc88')
  assert.equal(hexColor('rgba(255, 0, 128, .5)'),'#ff008080')
  assert.equal(hexColor('hsl(120 100% 50%)'),'#00ff00')
  assert.equal(hexColor('url(bad)'),'')
  const g=defaultGradient();g.stops.push({color:'rgba(0, 1, 2, .5)',at:40})
  const read=gradient(gradientCSS(g))!
  assert.deepEqual(read.stops.map(x=>x.at),[0,40,100]);assert.equal(read.stops[1].color,g.stops[2].color)
  assert.throws(()=>gradientCSS({...g,stops:g.stops.slice(0,1)}))
  assert.throws(()=>gradientCSS({...g,stops:[...g.stops,{color:'#fff',at:101}]}))
})
test('DS-24-U3 多重阴影颜色嵌套和内阴影',()=>{
  const values=splitCSS('1px 2px 4px 0px rgba(0, 0, 0, .4), inset -1px 0 1px 2px var(--shade, #123)')
  assert.equal(values.length,2);assert.deepEqual(values.map(v=>shadowCSS(shadowParts(v))),values)
})
test('DS-24-U4 局部覆盖、共享作用域和变量解析',()=>{
  const src='<style>.label{color:red}</style><b data-ds-id="a" class="label">A</b><b data-ds-id="b" class="label">B</b>'
  const html=patchRule(patchElement(src,'a',{style:{color:'blue'}}),'.label',{color:'var(--primary)'})
  assert.equal(inspectStyles(html,'a').properties.color.value,'blue')
  const shared=inspectStyles(html,'b').properties.color
  assert.deepEqual(shared.variables,['--primary']);assert.deepEqual(shared.affected,['a','b'])
})
test('DS-25-U1 UTF-16 区间最深命中、半开边界和最小文本补丁',()=>{
  assert.equal(nodeAt(nodes,sample.indexOf('🌲'))?.id,'b')
  assert.equal(nodeAt(nodes,b.end)?.id,'a');assert.equal(nodeAt(nodes,root.end),undefined)
  for(const after of [sample.replace('山','河川'),sample+'尾',sample.slice(1),sample,'']){
    const d=delta(sample,after);assert.equal(sample.slice(0,d.from)+d.insert+sample.slice(d.to),after)
  }
})
test('DS-25-U2 非法草稿、修正、恢复及外部版本冲突',()=>{
  const bad={base:sample,text:'<div data-ds-id="x">未闭合'}
  assert.equal(draftState(sample,bad,validateHtml(bad.text)),'invalid')
  const fixed={...bad,text:bad.text+'</div>'}
  assert.equal(draftState(sample,fixed,validateHtml(fixed.text)),'pending')
  assert.equal(draftState(sample+' ',fixed),'conflict')
  assert.equal(draftState(fixed.text,fixed),'clean');assert.equal(draftState(sample),'clean')
})
