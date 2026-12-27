import { validateProject } from '../core'
import { framesOf, type Project, type Frame, type Asset, type ComponentDef } from '../model'
import { base64, bytes, checkedFiles, decode64, json, MAX, parseJson, required, text, type Files } from './archive'

// Match plugin/projects/format.ts without importing node:fs into the browser.
const parts={tokens:'design-system/tokens.json',libraries:'libraries/index.json',data:'mock-data/data.json',links:'prototypes/links.json',flows:'prototypes/flows.json',components:'components/index.json',design:'DESIGN.md'}
const types:Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/jpg':'jpg','image/gif':'gif','image/webp':'webp','image/avif':'avif','image/svg+xml':'svg','image/bmp':'bmp','image/x-icon':'ico','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/ogg':'ogv','font/woff':'woff','font/woff2':'woff2','font/ttf':'ttf','font/otf':'otf'}
function assetPath(id:string,type:string) {
  const ext=types[type.split(';')[0].toLowerCase()]
  if(!/^[\w-]{1,160}$/.test(id) || !ext || !/^[\w+./;-]+(?:=[\w-]+)?(?:;base64)?$/i.test(type)) throw Error('无法识别的素材类型或标识')
  return `assets/${id}.${ext}`
}
async function digest(b:Uint8Array) {
  const data=await crypto.subtle.digest('SHA-256',b.slice())
  return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('')
}
// No font redistribution permission exists in the shared model. Don't silently
// accept a permission claim in imported metadata or include a font via HTML.
export function distributable(project:Project) {
  const p=validateProject(project)
  p.assets=p.assets.filter(a=>a.kind!=='font')
  if (/data:(?:font\/|application\/(?:font|x-font|octet-stream|vnd.ms-fontobject))/i.test(JSON.stringify(p))) throw Error('包含未确认分发许可的内嵌字体或二进制数据，请先移除再导出')
  return p
}
function sourceOf(frames:Pick<Frame,'id'|'linkedTo'>[]) {
  const byId=new Map(frames.map(f=>[f.id,f]))
  return (f:Pick<Frame,'id'|'linkedTo'>)=>{
    let n=0
    while(f.linkedTo) {
      if(++n>frames.length || !byId.has(f.linkedTo)) throw Error('关联画布无效')
      f=byId.get(f.linkedTo)!
    }
    return `frames/${f.id}/index.html`
  }
}
export async function projectFiles(project:Project):Promise<Files> {
  const {boards,assets,components,design,tokens,data,links,flows,libraries,...meta}=distributable(project)
  const files:Files=new Map(), refs=new Map<string,string>(), source=sourceOf(framesOf(project))
  const assetRows=assets.map(({data,...a})=>{
    const match=/^data:([^,]+),([\s\S]*)$/.exec(data)
    if(!match) throw Error('素材必须为内嵌数据')
    const [,mediaType,payload]=match, path=assetPath(a.id,mediaType), binary=/;base64$/i.test(mediaType)
    const encoding=binary?(payload.endsWith('=')?'base64':'unpadded'):payload.includes('%')?'uri':'raw'
    files.set(path,binary?decode64(payload):bytes(decodeURIComponent(payload)))
    if(!refs.has(data)) refs.set(data,`../../${path}`)
    return {...a,path,mediaType,encoding}
  })
  function save(path:string,html:string) {
    for(const [src,ref] of refs) html=html.replaceAll(src,(match,i)=>/[\s'"`)>,;]/.test(html[i+match.length]??' ')?ref:match)
    files.set(path,bytes(html)); return path
  }
  const boardRows=boards.map(({items,frames,...b})=>{
    const path=`boards/${b.id}/board.json`, annotations=`annotations/${b.id}.json`
    files.set(annotations,json(items))
    files.set(path,json({...b,annotations,frames:frames.map(({html,...f})=>({...f,source:f.linkedTo?source(f):save(source(f),html)}))}))
    return {id:b.id,path}
  })
  files.set(parts.components,json(components.map(({html,...c})=>({...c,source:save(`components/${c.id}/index.html`,html)}))))
  files.set(parts.design,bytes(design))
  for(const [k,v] of Object.entries({tokens,data,links,flows,libraries})) files.set(parts[k as keyof typeof parts],json(v))
  const checksums=Object.fromEntries(await Promise.all([...files].map(async ([path,b])=>[path,await digest(b)])))
  files.set('project.json',json({...meta,format:'design-studio/1',boards:boardRows,assets:assetRows,...parts,checksums}))
  return checkedFiles(files)
}
export async function readProject(files:Files):Promise<Project> {
  const read=(path:string)=>parseJson(required(files,path)), index=read('project.json')
  if(index.format===undefined) return validateProject(index)
  if(index.format!=='design-studio/1' || index.version!==1) throw Error('不支持的工程版本')
  function path(value:string,expected:string) {
    if(value!==expected) throw Error(`工程路径无效：${expected}`)
    return expected
  }
  for(const [k,v] of Object.entries(parts)) path(index[k],v)
  const {format,checksums,boards,assets,...meta}=index
  function unique(rows:{id:string}[],limit:number) {
    if(!Array.isArray(rows) || rows.length>limit || rows.some(row=>!row || !/^[\w-]{1,160}$/.test(row.id)) || new Set(rows.map(r=>r.id)).size!==rows.length) throw Error('工程条目过多、重复或标识无效')
  }
  unique(boards,100);unique(assets,1024)
  const components=read(parts.components)
  unique(components,1024)
  for(const [name,content] of files) if(name!=='project.json' && checksums?.[name]!==await digest(content)) throw Error(`工程校验失败：${name}`)
  const refs=new Map<string,string>()
  const rows=assets.map(({path:file,mediaType,encoding,...asset}:Asset&{path:string;mediaType:string;encoding:string})=>{
    const b=required(files,path(file,assetPath(asset.id,mediaType)))
    if(!['base64','unpadded','uri','raw'].includes(encoding)) throw Error('素材编码无效')
    const payload=encoding==='uri'?encodeURIComponent(text(b)):encoding==='raw'?text(b):encoding==='base64'?base64(b):base64(b).replace(/=+$/,'')
    const data=`data:${mediaType},${payload}`
    refs.set(`../../${file}`,data); return {...asset,data}
  })
  let remaining=MAX
  function html(file:string) {
    let s=text(required(files,file)); remaining-=s.length
    for(const [ref,data] of refs) s=s.replaceAll(ref,(_,i)=>{
      if(!/[\s'"`)>,;]/.test(s[i+ref.length]??' ')) return ref
      if((remaining-=data.length)<0) throw Error('资源展开后过大')
      return data
    })
    if(remaining<0) throw Error('源码过大')
    return s
  }
  type Layout={id:string;annotations:string;frames:(Frame&{source:string})[]}
  const layouts:Layout[]=boards.map((b:{id:string;path:string})=>{
    const layout=read(path(b.path,`boards/${b.id}/board.json`))
    if(layout.id!==b.id) throw Error('画板标识不一致')
    return layout
  })
  unique(layouts.flatMap(b=>b.frames),1000)
  const sourceOfFrame=sourceOf(layouts.flatMap(b=>b.frames))
  return validateProject({...meta,assets:rows,design:text(required(files,parts.design)),tokens:read(parts.tokens),libraries:read(parts.libraries),data:read(parts.data),links:read(parts.links),flows:read(parts.flows),
    boards:layouts.map(({frames,annotations,...board})=>({...board,items:read(path(annotations,`annotations/${board.id}.json`)),frames:frames.map(({source,...f})=>({...f,html:html(path(source,sourceOfFrame(f)))}))})),
    components:components.map(({source,...c}:ComponentDef&{source:string})=>({...c,html:html(path(source,`components/${c.id}/index.html`))}))})
}
