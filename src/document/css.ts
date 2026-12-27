import postcss, {type Declaration, type Root, type Rule} from 'postcss'
import { checked, splice, type Edit, type SourceIndex } from './source'

export type StylePatch = Record<string,string|null>
export const cssName = (key:string) => key.startsWith('--') ? key : key.toLowerCase()
export function declarations(container:Root|Rule) {
  return container.nodes.filter((n):n is Declaration=>n.type === 'decl')
}
export function inline(css:string) {
  const root = postcss.parse(css,{map:false})
  if (root.nodes.some(n=>n.type !== 'decl' && n.type !== 'comment')) throw Error('内联样式必须是声明列表')
  return root
}
export function readStyle(css:string) {
  const winners = new Map<string, Declaration>()
  for (const d of declarations(inline(css))) {
    const key = cssName(d.prop)
    if (!winners.get(key)?.important || d.important) winners.set(key,d)
  }
  return Object.fromEntries([...winners].map(([k,d])=>[k,d.value.trim()]))
}
export function sheets(html:string, tree:SourceIndex) {
  return tree.styles.map(entry=>{
    const offset = entry.loc.startTag.endOffset
    const css = html.slice(offset,entry.loc.endTag?.startOffset)
    return {entry,offset,css,root:postcss.parse(css,{map:false})}
  })
}
function changes(style:StylePatch) {
  return Object.entries(style).map(([key,value])=>{
    const prop = cssName(key)
    if (!/^(?:--[\w-]+|-?[a-z][\w-]*)$/i.test(prop)) throw Error('非法样式属性')
    if (value === null) return {prop,value}
    if (typeof value !== 'string' || /<\/style|\0/i.test(value)) throw Error('非法样式值')
    const root = inline(`${prop}:${value}`), d = declarations(root)[0]
    if (root.nodes.length !== 1 || !d?.value.trim()) throw Error(`样式值无效: ${key}`)
    return {prop,d,value}
  })
}
// Retain PostCSS raw separators, indentation, comments, fallback declarations
// and the existing priority. Null clears all fallbacks of the property.
function apply(container:Root|Rule, style:StylePatch) {
  for (const {prop,d} of changes(style)) {
    const matches = declarations(container).filter(node=>cssName(node.prop) === prop)
    if (!d) { for (const old of matches) old.remove(); continue }
    const winner = matches.findLast(n=>n.important) ?? matches.at(-1)
    if (winner) {
      const raw = winner.raws.value?.raw
      const tail = raw?.match(/(?:\s|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)+$/)?.[0]
      winner.value = d.value
      if (tail) winner.raws.value = {value:d.value,raw:d.value+tail}
      if (d.important) winner.important = true
    } else container.append(d.clone())
  }
}
export function patchInline(css:string, style:StylePatch) {
  const root = inline(css)
  apply(root,style)
  return root.toString()
}
export function patchRule(html:string,selector:string,style:StylePatch): string {
  selector = selector.trim()
  if (!selector || /[{};<]/.test(selector) || /^@/.test(selector)) throw Error('非法选择器')
  const probe = postcss.parse(`${selector}{}`,{map:false})
  if (probe.nodes.length !== 1 || probe.first?.type !== 'rule' || probe.first.selector !== selector) throw Error('非法选择器')
  const tree = checked(html), all = sheets(html,tree).filter(s=>!s.entry.attrs.media && !('disabled' in s.entry.attrs))
  const matches = all.flatMap(s=>s.root.nodes.filter((n):n is Rule=>n.type === 'rule' && n.selector.trim() === selector))
  if (matches.length) {
    for (const {prop,value} of changes(style)) {
      const important = matches.findLast(rule=>declarations(rule).some(d=>cssName(d.prop)===prop && d.important))
      for (const rule of value === null ? matches : [important ?? matches.at(-1)!]) apply(rule,{[prop]:value})
    }
  } else {
    const rule = probe.first
    apply(rule,style)
    if (!rule.nodes.length) return html
    const last = all.at(-1)
    if (last) last.root.append(rule)
    else {
      const pos = tree.headEnd ?? tree.bodyStart ?? tree.bodyEnd
      return splice(html,[[pos,pos,`<style>${rule.toString()}</style>`]])
    }
  }
  const edits:Edit[] = []
  for (const {offset,css,root} of all) {
    const next = root.toString()
    if (next !== css) edits.push([offset,offset+css.length,next])
  }
  return splice(html,edits)
}
