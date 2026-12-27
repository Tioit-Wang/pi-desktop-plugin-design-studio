import { makeFrame, makeProject } from '../model'
import { normalizeHtml } from '../document'
import { parseJson, type Files } from './archive'

export const escapeHtml=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
type NodeData=Record<string,any>
const list=(v:unknown):NodeData[]=>Array.isArray(v)?v.filter(n=>n && typeof n==='object'):[]
const num=(v:unknown,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?Math.max(-100000,Math.min(100000,v)):fallback
const box=(n:NodeData)=>n.absoluteBoundingBox??n.frame??n.selrect??n
function fill(n:NodeData) {
  const f=list(n.fills??n.style?.fills).find(f=>f.visible!==false && f.isEnabled!==false)
  const c=f?.color??f?.['fill-color']??n.backgroundColor??n['fill-color']
  if(typeof c==='string' && /^#[\da-f]{3,8}$/i.test(c)) return c
  if(!c || typeof c!=='object') return ''
  const rgb=[c.r??c.red,c.g??c.green,c.b??c.blue].map(v=>Math.round(255*num(v)))
  return `rgba(${rgb},${num(c.a??c.alpha,1)})`
}
function content(n:NodeData,budget:{nodes:number;chars:number},depth=0):string {
  if(depth>30 || --budget.nodes<0) throw Error('文本层级或数量超限')
  const s=n.characters??n.attributedString?.string??n.text
  if(typeof s==='string') {
    if((budget.chars-=s.length)<0) throw Error('文本内容过大')
    return s
  }
  return list(n.content?.children??n.children).map(c=>content(c,budget,depth+1)).join('')
}
// Only geometry, paint and literal text enter the HTML. Do not copy CSS, SVG,
// arbitrary attributes, plugin metadata, URLs or scripts from design documents.
export function adaptDesign(input:NodeData,files:Files=new Map()) {
  const format=input.document?.type==='DOCUMENT'||input.document?.children?'Figma':input._class==='document'||input._class==='page'||input.layers?'Sketch':input['pages-index']||input.data?.['pages-index']||input.objects||input.type==='penpot'?'Penpot':''
  if(!format) throw Error('未识别设计格式，请提供 Figma REST JSON、Sketch 文档或 Penpot 页面 JSON')
  const project=makeProject(String(input.name||format)), board=project.boards[0]
  const roots:NodeData[]=[]
  if(format==='Figma') {
    for(const page of list(input.document.children)) roots.push(...(page.type==='CANVAS'?list(page.children):[page]))
  } else if(format==='Sketch') {
    if(input.layers) roots.push(...list(input.layers))
    const visited=new Set<string>()
    for(const page of list(input.pages)) {
      const file=typeof page._ref==='string'?files.get(page._ref+'.json'):undefined
      if(file && visited.has(page._ref)) throw Error('重复的 Sketch 页面引用')
      if(file) visited.add(page._ref)
      roots.push(...list(file?parseJson(file).layers:page.layers))
    }
  } else {
    const pages=input.objects?[input]:Object.values(input['pages-index']??input.data?.['pages-index']??{}) as NodeData[]
    for(const page of pages) {
      const objects:Record<string,NodeData>=Object.fromEntries(Object.entries(page.objects??{}).map(([key,value])=>[key,{...value as NodeData}]))
      for(const node of Object.values(objects) as NodeData[]) {
        if(Array.isArray(node.shapes)) node.children=node.shapes.filter((id:string)=>Object.hasOwn(objects,id)).map((id:string)=>objects[id])
        if(node.type==='frame' && node.id!=='00000000-0000-0000-0000-000000000000' && (!node['parent-id'] || node['parent-id']==='00000000-0000-0000-0000-000000000000')) roots.push(node)
      }
    }
  }
  let count=0,x=0,approx=0
  const budget={nodes:50000,chars:4000000}
  function layer(n:NodeData,parent:NodeData,depth:number):string {
    if(++count>10000 || depth>64) throw Error('图层过多或存在循环引用')
    if(n.visible===false || n.isVisible===false || n.hidden) return ''
    const b=box(n), base=box(parent), kind=String(n.type??n._class).toLowerCase(), color=fill(n)
    const left=num(b.x)-(format==='Sketch'?0:num(base.x)), top=num(b.y)-(format==='Sketch'?0:num(base.y))
    const isText=kind==='text', radius=['ellipse','circle','oval'].includes(kind)?'50%':`${num(n.cornerRadius??n.r1)}px`
    if(!['rectangle','rect','ellipse','oval','circle','text','frame','group','artboard'].includes(kind)) approx++
    const css=`position:absolute;left:${left}px;top:${top}px;width:${num(b.width)}px;height:${num(b.height)}px;border-radius:${radius};font-size:${num(n.style?.fontSize,16)}px;white-space:pre-wrap;${color?(isText?'color:':'background:')+color:''}`
    return `<div data-ds-name="${escapeHtml(String(n.name??kind).slice(0,256))}" style="${css}">${isText?escapeHtml(content(n,budget)):list(n.children??n.layers).map(c=>layer(c,n,depth+1)).join('')}</div>`
  }
  for(const root of roots) {
    if(board.frames.length>=100) throw Error('设计页面超过 100 张')
    const b=box(root), width=Math.max(1,num(b.width,390)), height=Math.max(1,num(b.height,844))
    const inner=list(root.children??root.layers).map(c=>layer(c,root,0)).join('')
    const html=`<style>body{margin:0}</style><main style="position:relative;width:${width}px;height:${height}px;background:${fill(root)||'transparent'}">${inner||layer(root,root,0)}</main>`
    board.frames.push(makeFrame(String(root.name||format),normalizeHtml(html),width,height,x)); x+=width+80
  }
  if(!board.frames.length) throw Error(`${format} 未找到可转换的画布，请改用页面 JSON 或导出 SVG / PNG`)
  return {project,warnings:[`${format} 有损转换：${board.frames.length} 张画布，${count} 个图层；保留位置、尺寸、文本和基础填充。`,`${approx} 个复杂图层仅按边界框近似；位图填充、路径、蒙版、字体、特效、自动布局、组件关联和交互不保留。`]}
}
