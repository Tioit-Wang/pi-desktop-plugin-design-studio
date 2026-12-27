import { parseFragment, Parser, type DefaultTreeAdapterTypes as Tree, type Token } from 'parse5'

export type Edit = [start: number, end: number, value: string]
export function splice(source: string, edits: Edit[]) {
  let out = '', cursor = 0
  for (const [start, end, text] of edits.sort((a,b) => a[0]-b[0] || a[1]-b[1])) {
    if (start < cursor || end < start || end > source.length) throw Error('源码区间冲突')
    out += source.slice(cursor,start) + text
    cursor = end
  }
  return out + source.slice(cursor)
}

export const idAttr = 'data-ds-id'
export const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '))
const optional = new Set('html head body li dt dd p rt rp optgroup option colgroup thead tbody tfoot tr td th'.split(' '))
const excluded = new Set('head title script style link meta base noscript template noframes'.split(' '))
const htmlNS = 'http://www.w3.org/1999/xhtml'
export const binding = /^(?:v-|x-|ng-|data-ng-|[:@*\[(]|data-ds-(?:dynamic|readonly|generated)$)/i
export const interpolation = /{{[\s\S]*?}}|<%[\s\S]*?%>|\$\{[^}]*\}/
export type Location = NonNullable<Tree.Element['sourceCodeLocation']> & {startTag: Token.LocationWithAttributes}
export interface Entry {
  node: Tree.Element; loc: Location; attrs: Record<string,string>; id: string
  parent?: Entry; depth: number; reason?: string; text: string
}

// HTML recovery silently drops stray end tags. Track actual tokens (not strings
// in comments or scripts) and reconcile with the parser's source locations.
class SourceParser extends Parser<Tree.DefaultTreeAdapterMap> {
  ends = new Map<number,string>()
  override onEndTag(token: Token.TagToken) {
    if (token.location) this.ends.set(token.location.startOffset, token.tagName)
    super.onEndTag(token)
  }
}
export function index(source: string) {
  const errors: string[] = [], elements: Entry[] = [], styles: Entry[] = [], nodes: Entry[] = []
  const duplicateIds:Edit[] = []
  const parser = new SourceParser({sourceCodeLocationInfo:true, onParseError(e) {
    // parse5 reports duplicates at the end of the ignored attribute name.
    if (e.code === 'duplicate-attribute' && /\sdata-ds-id$/i.test(source.slice(e.startOffset-11,e.startOffset))) {
      const value = /^(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/.exec(source.slice(e.startOffset))![0]
      duplicateIds.push([e.startOffset-10,e.startOffset+value.length,''])
      return
    }
    if (!['missing-doctype','non-conforming-doctype','unexpected-question-mark-instead-of-tag-name'].includes(e.code))
      errors.push(`${e.startLine}:${e.startCol} ${e.code}`)
  }})
  parser.tokenizer.write(source,true)
  let bodyEnd = source.length, headEnd: number | undefined, bodyStart: number | undefined
  const seen = new Set<number>()
  function visit(root: Tree.ParentNode, parent?: Entry, hidden = false) {
    let text = ''
    for (const node of root.childNodes) {
      if ('value' in node) { text += node.value; continue }
      if (!('tagName' in node)) continue
      const tag = node.tagName, loc = node.sourceCodeLocation
      if (!loc?.startTag) { text += visit(node,parent,hidden); continue }
      if (seen.has(loc.startOffset)) { errors.push(`无法唯一定位 <${tag}>`); continue }
      seen.add(loc.startOffset)
      if (loc.endTag) parser.ends.delete(loc.endTag.startOffset)
      else if (node.namespaceURI === htmlNS ? !optional.has(tag) && !voidTags.has(tag) : source.slice(loc.startTag.endOffset-2,loc.startTag.endOffset) !== '/>')
        errors.push(`${loc.startLine}:${loc.startCol} <${tag}> 未闭合`)
      if (tag === 'html' && loc.endTag) bodyEnd = loc.endTag.startOffset
      if (tag === 'body') { bodyStart = loc.startOffset; if (loc.endTag) bodyEnd = loc.endTag.startOffset }
      if (tag === 'head') headEnd = loc.endTag?.startOffset ?? loc.endOffset
      const attrs: Record<string,string> = Object.fromEntries(node.attrs.map(a=>[a.prefix ? `${a.prefix}:${a.name}` : a.name,a.value]))
      const entry: Entry = {node,loc:loc as Location,attrs,id:attrs[idAttr] ?? '',parent,depth:parent ? parent.depth+1 : 0,text:''}
      nodes.push(entry)
      if (tag === 'style' && (!hidden || ('tagName' in root && root.tagName === 'head')) && (!attrs.type || attrs.type.toLowerCase() === 'text/css')) styles.push(entry)
      const skip = hidden || excluded.has(tag), visible = !skip && tag !== 'html' && tag !== 'body'
      const dynamic = Object.entries(attrs).find(([key,value])=>binding.test(key) || interpolation.test(value))
      entry.reason = parent?.reason ?? (dynamic ? `动态属性 ${dynamic[0]}，请编辑模板或创建静态副本` :
        node.childNodes.some(n=>'value' in n && interpolation.test(n.value)) ? '动态文本绑定，只读' : undefined)
      if (visible) elements.push(entry)
      entry.text = visit('content' in node ? (node as Tree.Template).content : node,visible ? entry : parent,skip)
      if (!skip) text += entry.text
    }
    return text
  }
  visit(parser.document)
  for (const tag of parser.ends.values()) if (!['body','html','head'].includes(tag)) errors.push(`多余的结束标签 </${tag}>`)
  const byId = new Map<string,Entry>()
  for (const entry of elements) if (entry.id && !byId.has(entry.id)) byId.set(entry.id,entry)
  return {elements,nodes,styles,duplicateIds,errors,bodyEnd,headEnd,bodyStart,byId}
}
export type SourceIndex = ReturnType<typeof index>
export function checked(source: string) {
  const tree = index(source)
  if (tree.errors.length) throw Error(tree.errors.join('；'))
  return tree
}
export function editable(tree: SourceIndex, id: string) {
  const entry = tree.byId.get(id)
  if (!entry) throw Error(`元素 ${id} 不存在或仅在运行时生成，无法定位源码`)
  if (entry.reason) throw Error(entry.reason)
  return entry
}
export const escapeText = (s:string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
// Preserve entities and CRLF outside a changed inline declaration. Attribute
// values from the tree are decoded, so their offsets cannot be used directly.
function rawBoundary(raw:string, decoded:string, pos:number) {
  let i=0, j=0
  while (i<raw.length && j<pos) {
    const entity = raw[i]==='&' && /^&(?:#(?:x[\da-f]+|\d+)|[a-z][a-z0-9]*);?/i.exec(raw.slice(i))?.[0]
    if (entity) {
      const probe = parseFragment(`<i v="${entity}"></i>`).childNodes[0] as Tree.Element
      const text = probe.attrs[0].value
      if (text!==entity && decoded.startsWith(text,j)) { i+=entity.length;j+=text.length;continue }
    }
    if (raw[i]==='\r' && raw[i+1]==='\n') i++
    i++;j++
  }
  return j===pos ? i : -1
}
export function attribute(source:string, entry:Entry, name:string, value:string|null):Edit[] {
  if (!/^[a-z_:][\w:.-]*$/i.test(name)) throw Error(`非法属性名 ${name}`)
  const {startTag} = entry.loc
  const region = startTag.attrs?.[name.toLowerCase()]
  if (value === null) return region ? [[region.startOffset,region.endOffset,'']] : []
  if (typeof value !== 'string' || value.includes('\0')) throw Error('非法属性值')
  if (region && entry.attrs[name] === value) return []
  const raw = region ? source.slice(region.startOffset,region.endOffset) : ''
  const prefix = raw.match(/^[^\s=]+\s*=\s*/)?.[0]
  const quote = prefix && raw[prefix.length] === "'" ? "'" : '"'
  const encode = (s:string) => escapeText(s).replaceAll(quote, quote === "'" ? '&#39;' : '&quot;')
  if (region && prefix && raw[prefix.length] === quote && name === 'style') {
    const old = entry.attrs.style, literal = raw.slice(prefix.length+1,-1)
    let left=0, right=0
    while (left<old.length && old[left]===value[left]) left++
    while (right<Math.min(old.length,value.length)-left && old.at(-right-1)===value.at(-right-1)) right++
    const begin = rawBoundary(literal,old,left), end = rawBoundary(literal,old,old.length-right)
    const offset = region.startOffset+prefix.length+1
    if (begin>=0 && end>=begin) return [[offset+begin,offset+end,encode(value.slice(left,value.length-right))]]
  }
  const encoded = quote + encode(value) + quote
  if (region) return [[region.startOffset+(prefix?.length ?? raw.length),region.endOffset,(prefix ? '' : '=') + encoded]]
  // Insert after the tag name, before whitespace, existing attributes or '/>'.
  const at = startTag.startOffset + 1 + entry.node.tagName.length
  return [[at,at,` ${name}=${encoded}`]]
}
