import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeHtml, cloneHtml, validateHtml, patchRule, listElements, patchElement, insertHtml, moveElement, inspectStyles, editability, createStaticCopy} from '../src/document'

const untouched = `<!--<div>假元素</div>-->\r\n<script>const x = '<button></button>'; if (a < b) a++</script>\r\n`
const ids = (h:string)=>listElements(h).map(e=>e.id)
test('DS-16 完整源不改变注释、脚本、空白、大小写、属性顺序及已有标识',()=>{
  const raw = `<!DOCTYPE html>\r\n<html><head><title>标题</title>${untouched}</head><body>  <MAIN DATA-DS-ID='root'>\r\n <img alt='>'/><p>🌲 &amp; 山</p></MAIN></body></html>`
  const html = normalizeHtml(raw)
  assert.equal(html.replace(/ data-ds-id="el-[\w-]+"/g,''),raw)
  assert.equal(normalizeHtml(html),html)
  const [root,img,p] = listElements(html)
  assert.equal(root.id,'root'); assert.equal(root.depth,0); assert.equal(img.parentId,'root')
  assert.equal(p.text,'🌲 & 山'); assert.equal(p.depth,1)
  assert.equal(html.slice(p.start,p.end),`<p data-ds-id="${p.id}">🌲 &amp; 山</p>`)
})
test('DS-16 重复元素 ID 保留第一项、修复同标签重复属性和非法 ID',()=>{
  const result = normalizeHtml(`<b data-ds-id=a DATA-DS-ID='b'>a</b><i data-ds-id=a>b</i><img data-ds-id='xx xxx'><hr data-ds-id>`)
  const keys=ids(result)
  assert.equal(keys[0],'a'); assert.equal(new Set(keys).size,4)
  assert.equal(result.match(/data-ds-id/gi)?.length,4)
  assert.ok(keys.every(k=>/^[\w-]+$/.test(k))); assert.equal(normalizeHtml(result),result)
})
test('DS-16 复制重映射元素引用、CSS 选择器而非脚本和普通属性',()=>{
  const h = `<style>[data-ds-id="one"] { color:red }</style>${untouched}<button id="one" data-ds-id="one" data-ds-target="two">x</button><span data-ds-id="two"></span>`
  const copy = cloneHtml(h), [a,b]=listElements(copy)
  assert.ok(ids(copy).every(k=>!ids(h).includes(k)))
  assert.equal(a.attrs.id,'one'); assert.equal(a.attrs['data-ds-target'],b.id)
  assert.ok(copy.includes(`[data-ds-id="${a.id}"]`));assert.ok(copy.includes(untouched))
})
test('DS-16 无效输入拒绝写入；兼容无 DOCTYPE、可省略结束标签和 SVG',()=>{
  for(const raw of ['<div><span>x</div>','<a title="bad>','<!--bad','<script>bad','<p>x</p></oops>']) {
    assert.ok(validateHtml(raw).length); assert.throws(()=>normalizeHtml(raw))
  }
  for(const raw of ['<ul><li>a<li>b</ul>',untouched,'<svg viewBox="0 0 1 1"><path d="M0 1"/></svg>','<p>hi','<input disabled>']) assert.deepEqual(validateHtml(raw),[])
  assert.ok(validateHtml('<style>.a{</style>').length)
  assert.ok(validateHtml(`<p style="color: ("></p>`).length)
})
test('DS-16 动态分级、后代保护、静态页面脚本不阻断正常编辑',()=>{
  const h = `<main data-ds-id=m><i data-ds-id=i>正常</i><div data-ds-id=d v-for="x in xs"><b data-ds-id=b>{{x}}</b></div></main>${untouched}`
  assert.equal(editability(h,'i').level,'static'); assert.equal(editability(h,'runtime').level,'runtime')
  assert.equal(editability(h,'b').level,'bound'); assert.equal(editability('<div>','b').level,'invalid')
  assert.throws(()=>patchElement(h,'d',{remove:true}));assert.throws(()=>patchElement(h,'m',{remove:true}))
  assert.throws(()=>patchElement(h,'b',{text:'bad'})); assert.throws(()=>insertHtml(h,'<br>','d'))
  assert.ok(patchElement(h,'i',{text:'新'}).includes(untouched))
  assert.throws(()=>createStaticCopy(h))
  const snapshot = `<div data-ds-id=d v-if="x" onclick="doIt()"><b data-ds-id=b>实际值</b></div>${untouched}`
  const copy = createStaticCopy(h,snapshot)
  assert.doesNotMatch(copy,/onclick|v-if|<script/); assert.match(copy,/实际值/)
  assert.ok(ids(copy).every(k=>!ids(h).includes(k))); assert.match(h,/{{x}}/)
})
test('DS-17 局部属性文本安全转义、不销毁子节点和原注释',()=>{
  const h=`<div data-ds-id=a><p data-ds-id=p title = 'old' disabled>Hi<!--keep--></p></div>${untouched}`
  const after=patchElement(h,'p',{attrs:{title:"a'b&c",disabled:null},text:'<b> & xx'})
  assert.equal(after,h.replace("'old' disabled", "'a&#39;b&amp;c' ").replace('Hi','&lt;b&gt; &amp; xx'))
  assert.throws(()=>patchElement(h,'a',{text:'lose'})); assert.throws(()=>patchElement(h,'a',{attrs:{'data-ds-id':'new'}}))
  assert.throws(()=>patchElement(h,'p',{attrs:{'bad name':'x'}}));assert.throws(()=>patchElement(h,'p',{remove:true,text:'x'}))
  assert.equal(patchElement(h,'p',{remove:true}),`<div data-ds-id=a></div>${untouched}`)
})
test('DS-17 插入到 body 和父级，先处理新片段冲突；替换、移动保持其他节点身份',()=>{
  const h=`<html><body><div data-ds-id=a><i data-ds-id=i>x</i></div><div data-ds-id=b><b data-ds-id=y>y</b></div></body></html>`
  const added=insertHtml(h,'<u data-ds-id=y>u</u>','a')
  assert.equal(listElements(added).find(e=>e.id==='y')!.tag,'b');assert.equal(new Set(ids(added)).size,5)
  assert.match(insertHtml(h,'<hr>'),/<hr data-ds-id="[\w-]+"><\/body>/)
  const moved=moveElement(h,'i','b','y');assert.deepEqual(ids(moved),['a','b','i','y'])
  assert.equal(listElements(moved)[2].parentId,'b');assert.equal(moveElement(moved,'i','a'),h)
  assert.deepEqual(ids(moveElement(moved,'i','b')),['a','b','y','i'])
  assert.equal(listElements(patchElement(h,'i',{outerHTML:'<em data-ds-id=i>new</em>'}))[1].tag,'em')
  assert.throws(()=>moveElement(h,'a','i'));assert.throws(()=>moveElement(h,'b','a','y'))
  assert.throws(()=>insertHtml('<img data-ds-id=i>','<b>x</b>','i')); assert.throws(()=>insertHtml(h,'<b>bad'))
})
const buttons = Array.from({length:5},(_,i)=>`<button data-ds-id=b${i} class="btn">${i}</button>`).join('')
const five = `<html><head><style>/* scope */\r\n.btn { color : red /* note */ ; border:0 }\r\n@media print {.btn {color:black}}</style></head><body>${buttons}</body></html>`
test('DS-17 五个同类按钮实例覆盖和显式共享范围互不污染，保留条件规则',()=>{
  const single=patchElement(five,'b1',{style:{color:'blue'}})
  assert.equal(single.replace(' style="color:blue"',''),five)
  const shared=patchRule(single,'.btn',{color:'green'})
  assert.equal(shared,single.replace('red','green'))
  for (const id of ids(five)) assert.equal(inspectStyles(shared,id).properties.color.value,id==='b1'?'blue':'green')
  assert.deepEqual(inspectStyles(shared,'b0').properties.color.affected,ids(five))
  assert.equal(patchElement(single,'b1',{style:{color:null}}).replace('  data-ds-id',' data-ds-id'),five)
})
test('DS-17 内联重复声明、变量大小写、分号、注释、优先级与清除',()=>{
  const h=`<a data-ds-id=a style='COLOR : red !important; color: tan; /* keep */ --MyColor:blue; background:url("data:x;y");'>x</a>`
  const style=listElements(h)[0].style
  assert.equal(style.color,'red');assert.equal(style['--MyColor'],'blue')
  assert.equal(patchElement(h,'a',{style:{color:'lime'}}),h.replace('red','lime'))
  assert.equal(listElements(patchElement(h,'a',{style:{color:null}}))[0].style.color,undefined)
  assert.throws(()=>patchElement(h,'a',{style:{color:'red; display:none'}}))
  assert.throws(()=>patchRule(h,'a{}',{color:'blue'})); assert.throws(()=>patchRule(h,'a',{color:'</style><script>'}))
})
test('DS-17 层叠来源追溯、继承和变量、未知情况不伪造',()=>{
  const h=`<style>:root{--Accent:orange} body{font-size:12px} .btn{color:red} #x{color:blue} main > button.btn{color:green} .btn:hover{color:brown} #x{color:var(--Accent)!important}</style><main data-ds-id=m style="font-size:18px;width:40px"><button data-ds-id=b class=btn id=x style="color:pink">x</button></main>`
  const {properties:p,unresolved}=inspectStyles(h,'b')
  assert.equal(p.color.selector,'#x');assert.equal(p.color.important,true);assert.equal(p.width,undefined)
  assert.deepEqual(p.color.variables,['--Accent']); assert.equal(p['--Accent'].selector,':root')
  assert.equal(p['font-size'].inherited,true);assert.equal(p['font-size'].ownerId,'m')
  assert.equal(h.slice(p.color.start,p.color.end),'color:var(--Accent)!important');assert.deepEqual(unresolved,['.btn:hover'])
  assert.equal(inspectStyles(h.replace('style="color:pink"','').replace('!important',''),'b').properties.color.selector,'#x')
})
test('DS-17 共享追加、重复优先级和删除，错误回滚',()=>{
  const h=`<style>.a{color:red!important}.a{color:blue}</style><div data-ds-id=a class=a></div>`
  assert.equal(patchRule(h,'.a',{color:'green'}),h.replace('red','green'))
  assert.doesNotMatch(patchRule(h,'.a',{color:null}),/color/)
  const a=patchRule('<html><head></head><body></body></html>','.new',{display:'flex'})
  assert.match(a,/<head><style>\.new\{display:flex\}<\/style><\/head>/)
  assert.equal(patchRule(h,'.missing',{color:null}),h)
  assert.throws(()=>patchRule(h,'.a',{color:'green',width:'('}));assert.match(h,/red!important/)
})
test('DS-17 内联修改保留无关 HTML 实体、CRLF、引号',()=>{
  const h=`<div data-ds-id=a style="background:url(&#39;a&amp;b&#39;);\r\ncolor:red; font-family:&quot;x&quot;"></div>`
  assert.equal(patchElement(h,'a',{style:{color:'blue'}}),h.replace('red','blue'))
})
test('DS-17 表格行与单元格在 HTML5 上下文里插入并补 ID',()=>{
  const h=insertHtml('<table data-ds-id=t></table>','<tr><td>A</td></tr>','t')
  const [table,row,cell]=listElements(h)
  assert.equal(table.id,'t');assert.equal(row.parentId,'t');assert.equal(cell.parentId,row.id)
  assert.ok(cell.id);assert.ok(row.id);assert.match(insertHtml(h,'<td>B</td>',row.id),/>B<\/td>/)
})
test('DS-17 组合选择器共享范围覆盖所有匹配分支、祖先和直接子级',()=>{
  const h='<style>body > .a, .b{color:green}</style><i class=a data-ds-id=a></i><i class=b data-ds-id=b></i>'
  assert.deepEqual(inspectStyles(h,'b').properties.color.affected,['a','b'])
})
