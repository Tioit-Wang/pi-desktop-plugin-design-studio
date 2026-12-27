import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5'
import { makeFrame, makeProject, uid, type Frame, type Project } from '../model'
import { normalizeHtml, listElements } from '../document'
import { validImage } from '../resources/assets/library'
import { validateProject } from '../core'
import { base64, bytes, checkedFiles, MAX, MAX_FILE, MAX_FILES, parseJson, pathOf, required, text, unzip, type Files } from './archive'
import { readProject } from './project'
import { adaptDesign, escapeHtml } from './design'

export type ImportResult={project:Project;warnings:string[]}
const image=/\.(png|jpg|jpeg|webp|gif|svg)$/i
const label=(path:string)=>path.split('/').at(-1)!.replace(/\.[^.]*$/,'')
export async function importSelection(files:File[]):Promise<ImportResult> {
  if(files.length>MAX_FILES || files.reduce((n,f)=>n+f.size,0)>MAX) throw Error('最多选择 1024 个文件、64 MiB')
  const rows:[string,Uint8Array][]=[]
  for(const file of files) {
    const path=file.webkitRelativePath?.replace(/^[^/]+\//,'') || file.name
    if(!/\.(zip|sketch|penpot)$/i.test(path) && file.size>MAX_FILE) throw Error(`文件过大：${path}`)
    rows.push([path,new Uint8Array(await file.arrayBuffer())])
  }
  if(rows.length===1 && /\.(zip|sketch|penpot)$/i.test(rows[0][0])) {
    const [name,data]=rows[0]
    if(!/\.penpot$/i.test(name)||data[0]===80) return importFiles(unzip(data),label(name))
  }
  return importFiles(checkedFiles(rows),files[0]?.webkitRelativePath?.split('/')[0]||undefined)
}
export function resolveLocal(base:string,url:string) {
  const raw=url.trim().split(/[?#]/)[0]
  if(!raw || /^(?:[\w+.-]+:|\/\/)/.test(raw)) return undefined
  const parts=raw.startsWith('/')?[]:base.split('/').slice(0,-1)
  for(const piece of decodeURIComponent(raw).split('/')) {
    if(piece==='.' || !piece) continue
    if(piece==='..') { if(!parts.pop()) throw Error(`依赖越出目录：${url}`) }
    else parts.push(piece)
  }
  return pathOf(parts.join('/'))
}
export function snippet(html:string,css:string) {
  const files:Files=new Map([['片段.html',bytes(html||'<main></main>')]])
  if(css.trim()) files.set('片段.css',bytes(css))
  return importFiles(files)
}
function importedProject(project:Project):ImportResult {
  const warnings=['工程源文件可能含脚本，设计视图默认禁用。导入为新副本，不覆盖原工程。']
  for(const asset of project.assets) {
    if(!/^data:(?:image|video|font)\/[\w.+-]+(?:;[^,]*)?,/i.test(asset.data)) throw Error(`素材必须为本地内嵌数据：${asset.name}`)
    if((asset.kind==='image'||asset.kind==='svg') && !validImage(asset.data)) warnings.push(`素材库不支持此图片格式或内容，无法直接插入：${asset.name}`)
  }
  if(project.boards.length>100 || project.boards.reduce((n,b)=>n+b.frames.length,0)>1000) throw Error('工程画板或画布过多')
  return {project,warnings:warnings.slice(0,30)}
}
export async function importFiles(input:Files,name?:string):Promise<ImportResult> {
  let files=checkedFiles(input)
  const first=files.keys().next().value
  if(!first) throw Error('没有可读取的文件')
  const prefix=first.split('/')[0]+'/'
  if([...files.keys()].every(k=>k.startsWith(prefix))) files=new Map([...files].map(([k,v])=>[k.slice(prefix.length),v]))
  const paths=[...files.keys()], single=paths.length===1
  if(files.has('project.json')) return importedProject(await readProject(files))
  if(files.has('document.json')) return adaptDesign(parseJson(required(files,'document.json')),files)
  if(single && /\.(json|penpot|fig)$/i.test(paths[0])) {
    let data
    try { data=parseJson(required(files,paths[0])) } catch { throw Error('不支持私有二进制设计稿，请导出 Figma REST JSON、Penpot 页面 JSON 或 SVG / PNG') }
    if(data?.boards) return importedProject(validateProject(data))
    return adaptDesign(data)
  }
  const pages=paths.filter(k=>/\.html?$/i.test(k)), sheets=paths.filter(k=>/\.css$/i.test(k))
  const start=pages.findIndex(k=>/^index\.html?$/i.test(k))
  if(start>0) pages.unshift(...pages.splice(start,1))
  const project=makeProject(name||label(paths[0])), board=project.boards[0], warnings=new Set<string>()
  let remaining=MAX
  function charge(s:string) { if((remaining-=s.length)<0) throw Error('依赖展开后超过 64 MiB'); return s }
  const images=new Map<string,string>(), frames=new Map<string,Frame>()
  for(const path of paths.filter(k=>image.test(k))) {
    const ext=image.exec(path)![1].toLowerCase(), mime=ext==='jpg'?'jpeg':ext==='svg'?'svg+xml':ext
    const data=`data:image/${mime};base64,${base64(required(files,path))}`
    if(!validImage(data)) throw Error(`图片无效、过大或 SVG 含非被动图形：${path}`)
    images.set(path,data); project.assets.push({id:uid('asset'),kind:ext==='svg'?'svg':'image',name:path,data})
  }
  function add(path:string,html:string) {
    const frame=makeFrame(label(path),html,390,844,board.frames.length*470)
    board.frames.push(frame);frames.set(path,frame)
  }
  for(const path of pages) add(path,text(required(files,path)))
  if(!pages.length) {
    for(const [path,data] of images) add(path,`<img alt="${escapeHtml(label(path))}" style="max-width:100%" src="${data}">`)
    if(!images.size && sheets.length) add('样式.html','<main></main>')
  }
  if(!frames.size) throw Error('未找到 HTML、CSS、图片或工程。设计稿请使用 Figma / Penpot JSON、Sketch 或 SVG。')
  if(frames.size>100) throw Error('一次最多导入 100 张画布')
  function local(base:string,url:string) {
    const path=resolveLocal(base,url)
    if(!path || !files.has(path)) warnings.add(`外部或缺失依赖（未请求）：${url.slice(0,100)}`)
    return path
  }
  function asset(base:string,url:string) {
    if(/^(data:|#)/i.test(url)) return url
    const path=local(base,url), data=path && images.get(path)
    if(!data) {warnings.add(`未内联的资源：${url.slice(0,100)}`);return url}
    return charge(data)
  }
  const used=new Set<string>()
  function css(path:string,source:string,stack:string[]=[]):string {
    if(stack.length>=16 || stack.includes(path)) throw Error('CSS 循环引用或嵌套过深')
    charge(source); used.add(path)
    return source.replace(/@import\s+(?:url\(\s*)?["']?([^"'\s;)]+)["']?\s*\)?\s*([^;]*);|url\(\s*(["']?)([^'"()]+)\3\s*\)/gi,(all,ref,media,quote,url)=>{
      if(!ref) return `url(${quote}${asset(path,url.trim())}${quote})`
      const target=local(path,ref)
      if(!target || !sheets.includes(target)) return ''
      const inner=css(target,text(required(files,target)),[...stack,path])
      return media?`@media ${media}{${inner}}`:inner
    }).replaceAll('<','\\3c ')
  }
  if(paths.some(k=>/\.(js|mjs)$/i.test(k))) warnings.add('外部脚本不加载；动态内容可能缺失。')
  for(const [path,frame] of frames) {
    const original=frame.html, root=parse(original,{sourceCodeLocationInfo:true}), edits:[number,number,string][]=[]
    let hasStylesheet=false
    const visit=(parent:Tree.ParentNode,depth:number)=>{
      if(depth>256) throw Error('HTML 嵌套过深')
      for(const node of parent.childNodes) if('tagName' in node) {
        const loc=node.sourceCodeLocation, attrs=Object.fromEntries(node.attrs.map(a=>[a.name,a.value]))
        if(loc) {
          if(node.tagName==='script'||node.attrs.some(a=>/^on/i.test(a.name))) warnings.add('发现脚本或事件属性；保留源码，设计时禁用。')
          if(node.tagName==='link' && /stylesheet/i.test(attrs.rel) && attrs.href) {
            hasStylesheet=true
            const target=local(path,attrs.href)
            if(target && sheets.includes(target)) edits.push([loc.startOffset,loc.endOffset,`<style${attrs.media?` media="${escapeHtml(attrs.media)}"`:''}>${css(target,text(required(files,target)))}</style>`])
          } else if(node.tagName==='style' && loc.startTag && loc.endTag) {
            const start=loc.startTag.endOffset,end=loc.endTag.startOffset
            edits.push([start,end,css(path,original.slice(start,end))])
          } else for(const a of node.attrs) {
            const pos=loc.attrs?.[a.name]
            if(!pos) continue
            let value=a.value
            if(a.name==='style') value=css(path,value)
            else if(a.name==='poster'||a.name==='src' && ['img','source','input'].includes(node.tagName)) value=asset(path,value)
            if(value!==a.value) edits.push([pos.startOffset,pos.endOffset,`${a.name}="${escapeHtml(value)}"`])
          }
        }
        visit(node,depth+1)
      }
    }
    visit(root,0)
    let html=original
    for(const [a,b,v] of edits.sort((a,b)=>b[0]-a[0])) html=html.slice(0,a)+v+html.slice(b)
    if(!hasStylesheet && sheets.length && pages.length<=1) {
      const styles=sheets.filter(s=>!used.has(s)).map(s=>`<style>${css(s,text(required(files,s)))}</style>`).join('')
      html=/<\/head\s*>/i.test(html)?html.replace(/<\/head\s*>/i,m=>styles+m):html.replace(/^(\s*<!doctype[^>]*>)?/i,m=>m+styles)
    }
    frame.html=normalizeHtml(html)
    for(const el of listElements(frame.html)) if(el.tag==='a' && el.attrs.href && !el.attrs.href.startsWith('#')) {
      const dest=frames.get(local(path,el.attrs.href)??'')
      if(dest) project.links.push({id:uid('link'),from:frame.id,to:dest.id,elementId:el.id,trigger:'click',action:'navigate',transition:'fade',duration:250})
    }
  }
  if(sheets.some(s=>!used.has(s))) warnings.add('未引用的样式表未应用。')
  return {project:validateProject(project),warnings:[...warnings].slice(0,30)}
}
