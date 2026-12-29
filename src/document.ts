import { attribute, binding, checked, editable, escapeText, idAttr, index, interpolation, splice, voidTags, type Edit, type Entry, type SourceIndex } from './document/source'
import { inline, patchInline, readStyle, sheets, type StylePatch } from './document/css'
export { patchRule } from './document/css'
export { inspectStyles } from './document/cascade'

export interface ElementInfo {
  id:string; tag:string; name:string; text:string; depth:number; parentId?:string
  start:number; end:number; attrs:Record<string,string>; style:Record<string,string>
  readOnlyReason?:string
}
export interface ElementPatch {
  style?:StylePatch; attrs?:Record<string,string|null>; text?:string; remove?:boolean; outerHTML?:string
}
export function validateHtml(source:string):string[] {
  try {
    const tree = index(source)
    sheets(source,tree)
    for (const e of tree.elements) if (e.attrs.style && !e.reason) inline(e.attrs.style)
    return tree.errors
  } catch (err) { return [String(err)] }
}
function assign(html:string, tree:SourceIndex, reserved = new Set<string>(), cloneIds?:Map<string,string>) {
  const edits:Edit[] = [...tree.duplicateIds], replacements = cloneIds ?? new Map<string,string>()
  const used = new Set(reserved), original = new Set(tree.byId.keys())
  for (const e of tree.elements) {
    let id = e.id
    if (cloneIds || !/^[\w-]+$/.test(id) || used.has(id)) {
      const shared = cloneIds?.get(id)
      if (shared && !used.has(shared)) id = shared
      else do { id = `el-${crypto.randomUUID().slice(0,12)}` } while (used.has(id) || original.has(id))
      edits.push(...attribute(html,e,idAttr,id))
      if (e.id && (!used.has(e.id) || reserved.has(e.id)) && !replacements.has(e.id)) replacements.set(e.id,id)
    }
    used.add(id)
  }
  if (replacements.size) {
    for (const e of tree.elements) for (const name of ['data-ds-target','data-ds-parent','data-ds-ref','data-ds-target-id']) {
      const next = replacements.get(e.attrs[name])
      if (next) edits.push(...attribute(html,e,name,next))
    }
    for (const sheet of sheets(html,tree)) {
      sheet.root.walkRules(rule=>{
        rule.selector = rule.selector.replace(/(\[data-ds-id\s*=\s*["']?)([\w-]+)(["']?\s*\])/gi,(_,a,b,c)=>a+(replacements.get(b) ?? b)+c)
      })
      edits.push([sheet.offset,sheet.offset+sheet.css.length,sheet.root.toString()])
    }
  }
  return splice(html,edits)
}
export function normalizeHtml(html:string) { return assign(html,checked(html)) }
export function cloneHtml(html:string, ids = new Map<string,string>()) { return assign(html,checked(html),new Set(),ids) }
export function listElements(html:string):ElementInfo[] {
  return index(html).elements.map(e=>{
    const {attrs,id,depth,loc,node} = e, text = e.text.trim()
    let style:Record<string,string> = {}
    try { if (attrs.style) style = readStyle(attrs.style) } catch { /* Keep source selection available during CSS edits. */ }
    return {id,tag:node.tagName,name:attrs['data-ds-name'] || attrs['aria-label'] || attrs.id || text.slice(0,40) || node.tagName,
      depth,parentId:e.parent?.id,start:loc.startOffset,end:loc.endOffset,attrs,style,text,
      ...(e.reason ? {readOnlyReason:e.reason} : {})}
  })
}
export function editability(html:string,id:string) {
  const tree = index(html), node = tree.byId.get(id)
  if (tree.errors.length) return {level:'invalid',reason:tree.errors[0]} as const
  if (!node) return {level:'runtime',reason:'运行时元素无源码映射，仅可创建静态副本'} as const
  if (node.reason) return {level:'bound',reason:node.reason} as const
  return {level:'static'} as const
}
// The caller supplies the rendered DOM snapshot for dynamic content. This is a
// source conversion, not a security sandbox; display via the isolated runtime.
export function createStaticCopy(original:string, snapshot = original) {
  const tree = checked(snapshot), edits:Edit[] = []
  let removedUntil = 0
  for (const e of tree.nodes) {
    if (e.loc.startOffset < removedUntil) continue
    if (['script','noscript','template','iframe','object','embed'].includes(e.node.tagName)) {
      edits.push([e.loc.startOffset,e.loc.endOffset,'']); removedUntil = e.loc.endOffset; continue
    }
    for (const [name,value] of Object.entries(e.attrs)) {
      if (/^on/i.test(name) || binding.test(name) || interpolation.test(value) || /^\s*javascript:/i.test(value)) {
        const region = e.loc.startTag.attrs?.[name.toLowerCase()]
        if (region) edits.push([region.startOffset,region.endOffset,''])
      }
    }
  }
  const result = cloneHtml(splice(snapshot,edits))
  if (index(result).elements.some(e=>e.reason)) throw Error('请先提供已渲染的静态快照')
  return result
}
function contentEnd(e:Entry) {
  if (voidTags.has(e.node.tagName) || (!e.loc.endTag && e.node.namespaceURI !== 'http://www.w3.org/1999/xhtml')) throw Error('此元素不能容纳内容')
  return e.loc.endTag?.startOffset ?? e.loc.endOffset
}
function updated(html:string, edits:Edit[]) {
  const next = splice(html,edits)
  checked(next)
  return next
}
function fragment(snippet:string,reserved:Set<string>) {
  // Parse table-only fragments in a valid context. In document mode HTML5
  // would otherwise drop tr/td tokens before we could assign identities.
  const tag = /^\s*<([a-z]+)/i.exec(snippet)?.[1].toLowerCase()
  const wrappers:Record<string,string[]> = {tr:['table','tbody'],td:['table','tbody','tr'],th:['table','tbody','tr'],
    col:['table','colgroup'],thead:['table'],tbody:['table'],tfoot:['table'],caption:['table'],colgroup:['table']}
  const chain = tag && Object.hasOwn(wrappers,tag) ? wrappers[tag] : []
  if (chain.length) {
    const prefix = chain.map(t=>`<${t}>`).join(''), suffix = chain.reverse().map(t=>`</${t}>`).join('')
    const wrapped = prefix+snippet+suffix, tree = checked(wrapped)
    tree.elements = tree.elements.filter(e=>e.loc.startOffset>=prefix.length)
    const result = assign(wrapped,tree,reserved)
    return result.slice(prefix.length,-suffix.length)
  }
  const tree = checked(snippet)
  if (tree.nodes.some(e=>['html','head','body'].includes(e.node.tagName))) throw Error('只能插入 HTML 片段')
  return assign(snippet,tree,reserved)
}
function protectDescendants(tree:SourceIndex,e:Entry) {
  if (tree.elements.some(n=>n.reason && n.loc.startOffset>e.loc.startOffset && n.loc.startOffset<e.loc.endOffset)) throw Error('包含只读动态元素')
}
export function patchElement(html:string,id:string,patch:ElementPatch):string {
  const tree = checked(html), e = editable(tree,id), {loc,attrs} = e, edits:Edit[] = []
  if (patch.remove || patch.outerHTML !== undefined) {
    if (patch.attrs || patch.style || patch.text !== undefined || (patch.remove && patch.outerHTML !== undefined)) throw Error('替换与局部修改冲突')
    protectDescendants(tree,e)
    const outside = new Set(tree.elements.filter(n=>n.loc.startOffset<loc.startOffset || n.loc.startOffset>=loc.endOffset).map(n=>n.id))
    const next = patch.remove ? '' : fragment(patch.outerHTML!,outside)
    return updated(html,[[loc.startOffset,loc.endOffset,next]])
  }
  for (const [name,value] of Object.entries(patch.attrs ?? {})) {
    if (name.toLowerCase() === idAttr || (name.toLowerCase() === 'style' && patch.style)) throw Error(`属性冲突: ${name}`)
    if (name.toLowerCase() === 'style' && value) inline(value)
    edits.push(...attribute(html,e,name,value))
  }
  if (patch.style) {
    const css = patchInline(attrs.style ?? '',patch.style)
    if (css !== (attrs.style ?? '')) edits.push(...attribute(html,e,'style',css.trim() ? css : null))
  }
  if (patch.text !== undefined) {
    const end = contentEnd(e)
    if (e.node.childNodes.some(n=>'tagName' in n)) throw Error('包含子元素，请选择具体文本层或显式替换 HTML')
    const texts = e.node.childNodes.filter(n=>'value' in n)
    if (!texts.length) edits.push([end,end,escapeText(patch.text)])
    else if (e.text !== patch.text) texts.forEach((t,i)=>{
      const range = t.sourceCodeLocation!
      edits.push([range.startOffset,range.endOffset,i ? '' : escapeText(patch.text!)])
    })
  }
  return updated(html,edits)
}
export function insertHtml(html:string,snippet:string,parentId?:string):string {
  const tree = checked(html), pos = parentId === undefined ? tree.bodyEnd : contentEnd(editable(tree,parentId))
  const part = fragment(snippet,new Set(tree.byId.keys()))
  const result = splice(html,[[pos,pos,part]])
  const after = checked(result)
  for (const n of after.elements) {
    if (n.loc.startOffset<pos || n.loc.startOffset>=pos+part.length) continue
    if (n.parent && n.parent.loc.startOffset>=pos) continue
    if (n.parent?.id !== parentId) throw Error('不兼容的插入位置')
  }
  return result
}
export function moveElement(html:string,id:string,parentId:string,beforeId?:string):string {
  const tree = checked(html), e = editable(tree,id), parent = editable(tree,parentId)
  let pos = contentEnd(parent)
  for (let p:Entry|undefined = parent; p; p=p.parent) if (p === e) throw Error('不能移入自身或子元素')
  if (beforeId !== undefined) {
    const before = editable(tree,beforeId)
    if (before.parent !== parent) throw Error('参照元素不属于目标父级')
    if (before === e) return html
    pos = before.loc.startOffset
  }
  const {startOffset:start,endOffset:end} = e.loc
  const next = splice(html,[[start,end,''],[pos,pos,html.slice(start,end)]])
  const after = checked(next)
  for (const n of tree.elements) {
    const moved = after.byId.get(n.id)
    if (!moved || moved.parent?.id !== (n === e ? parentId : n.parent?.id)) throw Error('移动会改变其他元素的布局结构')
  }
  return next
}
