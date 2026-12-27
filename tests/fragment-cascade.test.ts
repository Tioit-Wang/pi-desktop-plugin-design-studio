import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

// An ancestor loop blocks even the JS event loop: bound the worker, not just the test.
for(const [name,open,close] of [
  ['片段','',''],['仅 body','<body>','</body>'],['仅 html','<html>','</html>'],['完整文档','<html><body>','</body></html>']
])test(`DS-17 ${name}：不存在的祖先有限返回，多根节点层叠和继承一致`,()=>{
  const html=open+'<style>:root{--theme:teal}article i{color:red} html > body > main i {color:blue} body > i {color:orange} main > i{font-size:13px}</style><main data-ds-id=m><i data-ds-id=i>A</i></main><i data-ds-id=b>B</i>'+close
  const child=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import {inspectStyles} from './src/document.ts'
    const html=${JSON.stringify(html)}
    const a=inspectStyles(html,'i').properties,b=inspectStyles(html,'b').properties
    console.log(JSON.stringify([a.color.value,a.color.affected,a['--theme'].value,a['--theme'].inherited,a['font-size'].value,b.color.value,b.color.affected]))
  `],{timeout:5000,encoding:'utf8'})
  assert.ifError(child.error);assert.equal(child.status,0,child.stderr)
  assert.deepEqual(JSON.parse(child.stdout),['blue',['i'],'teal',true,'13px','orange',['b']])
})
