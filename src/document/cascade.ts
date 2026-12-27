import { checked, type Entry } from './source'
import { cssName, declarations, inline, sheets } from './css'
import type { Declaration } from 'postcss'

export interface StyleSource {
  value:string; selector:string; ownerId?:string; important:boolean; inherited:boolean
  start:number; end:number; specificity:number[]; variables:string[]; affected:string[]
}
const inherited = /^(?:--|color$|font(?:-|$)|line-height$|visibility$|cursor$|text-(?:align|indent|transform|shadow)$|white-space$|letter-spacing$|word-spacing$|list-style|direction$|fill$|stroke$)/
const part = /^(\*|[\w-]+|[.#][\w-]+|:root|\[[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[\w-]+))?\])/
function compile(selector:string) {
  const score = [0,0,0,0]
  const chain: {child:boolean;tests:((entry:Entry)=>boolean)[]}[] = []
  let rest = selector.trim(), child = false
  while (rest) {
    const tests:((e:Entry)=>boolean)[] = []
    while (rest && !/^[\s>]/.test(rest)) {
      const token = part.exec(rest)?.[0]
      if (!token) return
      rest = rest.slice(token.length)
      if (token === '*') tests.push(()=>true)
      else if (token === ':root') { score[2]++; tests.push(e=>e.node.tagName === 'html') }
      else if (token[0] === '#') { score[1]++; tests.push(e=>e.attrs.id === token.slice(1)) }
      else if (token[0] === '.') { score[2]++; tests.push(e=>e.attrs.class?.split(/\s+/).includes(token.slice(1)) ?? false) }
      else if (token[0] === '[') {
        const [,key,value] = /^\[([\w-]+)(?:\s*=\s*(.*))?\]$/.exec(token)!
        score[2]++; tests.push(e=>Object.hasOwn(e.attrs,key) && (value === undefined || e.attrs[key] === value.replace(/^['"]|['"]$/g,'')))
      } else { score[3]++; tests.push(e=>e.node.tagName === token.toLowerCase()) }
    }
    if (!tests.length) return
    chain.push({child,tests})
    if (!rest) break
    rest = rest.trimStart(); child = rest.startsWith('>')
    if (child) rest = rest.slice(1).trimStart()
    if (!rest) return
  }
  function match(e:Entry,i=chain.length-1):boolean {
    if (!chain[i]?.tests.every(t=>t(e))) return false
    if (!i) return true
    for (let p=e.parent;p;p=p.parent) {
      if (match(p,i-1)) return true
      if (chain[i].child) break
    }
    return false
  }
  return {score,match}
}
function wins(a:StyleSource,b?:StyleSource) {
  if (!b || b.inherited) return true
  if (a.important !== b.important) return a.important
  const i = a.specificity.findIndex((v,i)=>v!==b.specificity[i])
  return i<0 || a.specificity[i]>b.specificity[i]
}
// Static author cascade only. Conditional/stateful rules need runtime evidence:
// report them as unresolved instead of fabricating computed values.
export function inspectStyles(html:string,id:string) {
  const tree = checked(html), target = tree.byId.get(id)
  if (!target) throw Error('元素无源码映射')
  const unresolved:string[] = [], properties:Record<string,StyleSource> = Object.create(null)
  const lineage:Entry[] = []
  for (let e:Entry|undefined=target;e;e=e.parent) lineage.unshift(e)
  for (const tag of ['body','html']) {
    const explicit = tree.nodes.find(e=>e.node.tagName === tag)
    // Synthetic roots must never inherit the selected node's parent: this
    // would point html back into the subtree for fragments without <html>.
    const parent:Entry = explicit ?? {id:'',attrs:{},depth:0,text:'',loc:target.loc,node:{...target.node,tagName:tag}}
    for (const node of tree.elements) if (!node.parent) node.parent = parent
    lineage[0].parent = parent
    lineage.unshift(parent)
  }
  const rules = sheets(html,tree).flatMap(({entry,offset,root})=>root.nodes.flatMap(rule=>{
    if (rule.type === 'comment') return []
    if (rule.type !== 'rule' || entry.attrs.media || 'disabled' in entry.attrs) { unresolved.push(rule.toString()); return [] }
    const tests = rule.selectors.flatMap(selector=>{
      const test = compile(selector)
      if (!test) { unresolved.push(selector); return [] }
      return [test]
    })
    const affected = tree.elements.filter(e=>tests.some(t=>t.match(e))).map(e=>e.id)
    return tests.map(test=>({...test,selector:rule.selector,affected,offset,decls:declarations(rule)}))
  }))
  for (const owner of lineage) {
    for (const key of Object.keys(properties)) {
      if (inherited.test(key)) properties[key].inherited = true
      else delete properties[key]
    }
    function add(d:Declaration,selector:string,score:number[],affected:string[],offset:number) {
      const key = cssName(d.prop), attr = owner.loc.startTag.attrs?.style
      const source:StyleSource = {value:d.value.trim(),selector,specificity:score,affected,ownerId:owner.id || undefined,
        start:selector === 'inline' ? attr!.startOffset : offset+d.source!.start!.offset,
        end:selector === 'inline' ? attr!.endOffset : offset+d.source!.end!.offset,
        important:!!d.important,inherited:false,variables:Array.from(d.value.matchAll(/var\(\s*(--[\w-]+)/g),m=>m[1])}
      if (wins(source,properties[key])) properties[key] = source
    }
    for (const rule of rules) if (rule.match(owner)) for (const d of rule.decls) add(d,rule.selector,rule.score,rule.affected,rule.offset)
    if (owner.attrs.style) for (const d of declarations(inline(owner.attrs.style))) add(d,'inline',[1,0,0,0],[owner.id],0)
  }
  return {properties,unresolved}
}
