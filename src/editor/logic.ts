// Source offsets are UTF-16, end exclusive, like CodeMirror positions.
export interface LayerNode {
  id:string; tag:string; name:string; text:string; depth:number; parentId?:string
  start:number; end:number; attrs:Record<string,string>; style:Record<string,string>
}
export function ancestors(nodes:LayerNode[], id?:string) {
  const index=new Map(nodes.map(n=>[n.id,n]))
  const path:LayerNode[]=[]
  let node=id && index.get(id)
  while(node && !path.includes(node)) { path.unshift(node); node=node.parentId && index.get(node.parentId) }
  return path
}
export function selectedRoots(nodes:LayerNode[], ids:string[]) {
  const selected=new Set(ids)
  const roots:LayerNode[]=[]
  for(const n of nodes) if(selected.has(n.id) && (!roots.length || roots.at(-1)!.end<=n.start)) roots.push(n)
  return roots
}
export const isLocked=(n:LayerNode)=>['','true','1'].includes(n.attrs['data-ds-locked'])
export const isHidden=(n:LayerNode)=>n.attrs.hidden!==undefined || n.style.display==='none' || n.style.visibility==='hidden'
export const isGroup=(n:LayerNode)=>n.attrs['data-ds-group']!==undefined
export const container=(n:LayerNode)=>! /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|textarea|script|style|iframe|svg|path|select|option)$/i.test(n.tag)
export function visibility(n:LayerNode) {
  if(!isHidden(n)) return {attrs:{hidden:'','data-ds-display':n.style.display || null},style:{display:'none'}}
  const style:Record<string,string|null>={}
  if(n.style.display==='none') style.display=n.attrs['data-ds-display'] || null
  if(n.style.visibility==='hidden') style.visibility=null
  return {attrs:{hidden:null,'data-ds-display':null},style}
}
export function groupSource(html:string,nodes:LayerNode[],ids:string[],groupId:string) {
  const roots=selectedRoots(nodes,ids)
  if(!roots.length || roots.some(n=>n.parentId!==roots[0].parentId)) throw Error('只能编组同一父级下的图层')
  if(!/^[\w-]+$/.test(groupId) || nodes.some(n=>n.id===groupId)) throw Error('编组标识无效')
  const body=roots.map(n=>html.slice(n.start,n.end)).join('')
  for(const n of roots.slice().reverse()) html=html.slice(0,n.start)+(n===roots[0]?`<div data-ds-id="${groupId}" data-ds-group="true" data-ds-name="编组">${body}</div>`:'')+html.slice(n.end)
  return html
}
export function ungroupSource(html:string,n:LayerNode) {
  const raw=html.slice(n.start,n.end)
  const inner=raw.match(/^<div\b(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*)<\/div\s*>$/i)
  if(!isGroup(n)||!inner) throw Error('请选择有效编组')
  return html.slice(0,n.start)+inner[1]+html.slice(n.end)
}
export function moveBefore(html:string,n:LayerNode,offset:number) {
  if(offset===n.start||offset===n.end) return html
  if(offset>n.start && offset<n.end) throw Error('不能移入自身或后代')
  const raw=html.slice(n.start,n.end)
  if(offset>n.start) offset-=raw.length
  const rest=html.slice(0,n.start)+html.slice(n.end)
  return rest.slice(0,offset)+raw+rest.slice(offset)
}
export function nodeAt(nodes:LayerNode[],pos:number) {
  return nodes.findLast(n=>n.start<=pos && n.end>pos)
}
export function delta(before:string,after:string) {
  let start=0,end=before.length,otherEnd=after.length
  while(start<end && before[start]===after[start]) start++
  while(end>start && otherEnd>start && before[end-1]===after[otherEnd-1]) {end--;otherEnd--}
  return {from:start,to:end,insert:after.slice(start,otherEnd)}
}
export interface SourceDraft {base:string; text:string}
export function draftState(saved:string,draft?:SourceDraft,issues:string[]=[]) {
  if(!draft || draft.text===saved) return 'clean'
  if(draft.base!==saved) return 'conflict'
  return issues.length?'invalid':'pending'
}
export function mixed(values:(string|undefined)[]) { return values.every(x=>x===values[0])?values[0]??'':'混合' }
export const round=(n:number)=>Math.round(n*1000)/1000
export const clamp=(v:number,min=-Infinity,max=Infinity)=>Math.max(min,Math.min(max,v))
export const lengthUnits=['px','%','em','rem','vh','vw','svh','dvh','vmin','vmax','ch','pt','cm','mm','in','ex','lh','fr']
export function quantity(input:string,unit='px',min=-Infinity,max=Infinity) {
  // Dimension-aware arithmetic, never execute user expressions. Unitless sums use the other operand's unit.
  const src=input.trim().toLowerCase().replaceAll('×','*').replaceAll('÷','/')
  if(src.length>120) throw Error('表达式过长')
  let i=0
  const skip=()=>{while(/\s/.test(src[i]||'')) i++}
  function term():{v:number;u:string} {
    skip()
    if(src[i]==='-'||src[i]==='+') {const sign=src[i++];const a=term();return {...a,v:sign==='-'?-a.v:a.v}}
    if(src[i]==='('){i++;const a=sum();skip();if(src[i++]!==')') throw Error('括号不匹配');return a}
    const token=src.slice(i).match(/^(\d+(?:\.\d*)?|\.\d+)([a-z]+|%)?/)
    if(!token) throw Error('请输入有效数字或算式')
    i+=token[0].length
    const u=token[2]??''
    if(u && !(unit==='px'?lengthUnits.includes(u):unit===u)) throw Error('单位不适用')
    return {v:Number(token[1]),u}
  }
  function product(){
    const a=term();skip()
    while(src[i]==='*'||src[i]==='/') {
      const op=src[i++],b=term();skip()
      if(b.u && (a.u || op==='/')) throw Error('乘除请使用无单位倍数')
      a.v=op==='*'?a.v*b.v:a.v/b.v; a.u ||= b.u
    }
    return a
  }
  function sum(){
    const a=product();skip()
    while(src[i]==='+'||src[i]==='-') {
      const op=src[i++],b=product();skip()
      if(a.u && b.u && a.u!==b.u) throw Error('不能混合不同单位')
      a.v+=op==='+'?b.v:-b.v; a.u ||= b.u
    }
    return a
  }
  const {v,u}=sum()
  if(i!==src.length || !Number.isFinite(v)||v<min||v>max) throw Error('数值或范围无效')
  return `${round(v)}${u||unit}`
}
export function layout(mode:string):Record<string,string|null> {
  const patch:Record<string,string|null>={display:mode==='free'?'block':mode,'grid-template-columns':null,'flex-direction':null}
  if(mode==='free') patch.position='relative'
  if(mode==='grid') patch['grid-template-columns']='repeat(2, minmax(0, 1fr))'
  if(mode==='flex') patch['flex-direction']='row'
  return patch
}
export function splitCSS(s:string,sep=',') {
  const parts:string[]=[];let start=0,depth=0,quote=''
  for(let i=0;i<s.length;i++) {
    const c=s[i]
    if(c==='\\') {i++;continue}
    if(quote) {if(c===quote) quote='';continue}
    if(c==='"'||c==="'") quote=c
    else if(c==='(') depth++
    else if(c===')') depth--
    else if(!depth && c===sep) {parts.push(s.slice(start,i).trim());start=i+1}
  }
  return [...parts,s.slice(start).trim()].filter(Boolean)
}
export function hexColor(s:string) {
  s=s.trim().toLowerCase()
  if(s==='transparent') return '#00000000'
  if(/^#[a-f\d]{3,4}$/.test(s)) return '#'+s.slice(1).split('').map(x=>x+x).join('')
  if(/^#(?:[a-f\d]{6}|[a-f\d]{8})$/.test(s)) return s
  const m=s.match(/^(rgb|hsl)a?\(([^()]*)\)$/)
  if(!m) return ''
  const values=m[2].split(/[,\s/]+/).filter(Boolean)
  if(values.length<3||values.length>4||values.some(x=>!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:%|deg)?$/.test(x))) return ''
  const percent=(v:string)=>parseFloat(v)/(v.endsWith('%')?100:1)
  let rgb=values.slice(0,3).map(v=>percent(v)*(v.endsWith('%')?255:1))
  if(m[1]==='hsl') {
    const [h,s,l]=[parseFloat(values[0]),percent(values[1]),percent(values[2])]
    const a=s*Math.min(l,1-l)
    rgb=[0,8,4].map(n=>{const k=((n+h/30)%12+12)%12;return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))})
  }
  if(values[3]) rgb.push(percent(values[3])*255)
  return '#'+rgb.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('')
}
export type Stop={color:string;at:number}
export type Gradient={kind:'linear'|'radial';angle:number;stops:Stop[]}
export const defaultGradient=():Gradient=>({kind:'linear',angle:135,stops:[{color:'#7765fc',at:0},{color:'#53d8ee',at:100}]})
export function gradient(value:string):Gradient|undefined {
  const match=value.trim().match(/^(linear|radial)-gradient\(([\s\S]*)\)$/i)
  if(!match||splitCSS(value).length!==1) return
  const kind=match[1].toLowerCase() as Gradient['kind']
  const parts=splitCSS(match[2]);let angle=180
  const directions:Record<string,number>={'to top':0,'to top right':45,'to right':90,'to bottom right':135,'to bottom':180,'to bottom left':225,'to left':270,'to top left':315}
  if(/^-?(?:\d+\.?\d*|\.\d+)deg$/.test(parts[0])) angle=parseFloat(parts.shift()!)
  else if(Object.hasOwn(directions,parts[0])) angle=directions[parts.shift()!]
  if(kind==='radial' && /^(circle|ellipse)/.test(parts[0])) parts.shift()
  if(parts.length<2||!Number.isFinite(angle)) return
  const stops=parts.map((p,i)=>{
    const m=p.match(/\s+(-?(?:\d+\.?\d*|\.\d+))%$/)
    return {color:m?p.slice(0,m.index):p,at:m?parseFloat(m[1]):round(100*i/(parts.length-1))}
  })
  if(stops.some(s=>s.at<0||s.at>100||/\s[\d.]+(?:px|em|rem|%)$/.test(s.color))) return
  return {kind,angle,stops}
}
export function gradientCSS(g:Gradient) {
  if(g.stops.length<2 || g.stops.some(s=>!s.color.trim()||!(s.at>=0&&s.at<=100))) throw Error('渐变至少需要两个有效色标')
  return `${g.kind}-gradient(${g.kind==='linear'?g.angle+'deg':'circle'}, ${[...g.stops].sort((a,b)=>a.at-b.at).map(s=>`${s.color} ${s.at}%`).join(', ')})`
}
export function shadowParts(value:string) {
  const terms=splitCSS(value,' '), nums=terms.filter(s=>/^-?(?:\.\d+|\d+\.?\d*)(?:[a-z]+)?$/.test(s))
  const [x='0',y='0',blur='0',spread='0']=nums
  return {inset:terms.includes('inset'),x,y,blur,spread,color:terms.find(s=>!nums.includes(s)&&s!=='inset')||'currentColor'}
}
export function shadowCSS(s:ReturnType<typeof shadowParts>) {
  return `${s.inset?'inset ':''}${s.x} ${s.y} ${s.blur} ${s.spread} ${s.color}`
}
