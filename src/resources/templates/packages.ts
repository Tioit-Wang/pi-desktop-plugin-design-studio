import bootstrap from 'bootstrap/package.json'
import lucide from 'lucide-react/package.json'
import {kits,catalog} from '../../components/catalog'
import {uid,framesOf,type Project} from '../../model'
import {validateProject} from '../../core/validate'
import {guides,templates} from '../templates'
import {platforms,styles} from '../styles/catalog'

export const limit=4*1024*1024
export const storageKey='ds.templates.v1'
const format='design-studio/template'
const file='project.json'
export type Bundle={format:string;version:number;id:string;release:number;name:string;source:string;license:string;files:{'project.json':Project}}
export function pack(project:Project,name:string,license:string):Bundle{
  return unpack(JSON.stringify({format,version:1,id:uid('custom'),release:1,name:name.trim(),source:'本地用户',license:license.trim(),files:{[file]:project}}))
}
export function unpack(raw:string):Bundle{
  if(new Blob([raw]).size>limit)throw Error('模板超过 4 MB')
  const b=JSON.parse(raw,(key,v)=>{
    if(['__proto__','constructor','prototype'].includes(key))throw Error('不安全的字段')
    return v
  })
  if(b?.format!==format||b.version!==1||!Number.isSafeInteger(b.release)||b.release<1)throw Error('不兼容的模板版本')
  if(typeof b.id!=='string'||!/^custom-[\w-]{1,80}$/.test(b.id)||[b.name,b.source,b.license].some(v=>typeof v!=='string'||!v.trim()||v.length>200))throw Error('缺少有效名称、来源或许可证')
  if(!b.files||Object.keys(b.files).length!==1||!Object.hasOwn(b.files,file)||Object.keys(b).some(k=>!['format','version','release','id','name','source','license','files'].includes(k)))throw Error('模板包路径无效，仅允许 project.json')
  if(b.files[file]?.version!==1)throw Error('不兼容的工程版本')
  const p=validateProject(b.files[file])
  const frames=new Set(framesOf(p).map(f=>f.id))
  if(p.links.some(l=>!frames.has(l.from)||(['navigate','overlay'].includes(l.action)&&!frames.has(l.to)))||p.flows.some(f=>!frames.has(f.start)))throw Error('模板缺少原型目标画布')
  if(p.assets.some(a=>!/^data:(?:image|video|font|application)\//i.test(a.data)))throw Error('素材必须嵌入模板')
  b.files[file]=p
  return b
}
export function instantiate(bundle:Bundle){
  const p=validateProject(bundle.files[file])
  p.id=uid('project');p.name=bundle.name;p.revision=0;p.updatedAt=Date.now();delete p.archived
  // Element IDs and definitions are scoped to their frame/project. Keep them stable
  // so inline HTML, nested instances, states and opaque metadata still resolve.
  const ids=new Map<string,string>()
  const remap=(id:string)=>{if(!ids.has(id))ids.set(id,uid('node'));return ids.get(id)!}
  for(const board of p.boards){
    board.id=uid('board')
    for(const node of [...board.frames,...board.items])node.id=remap(node.id)
  }
  for(const board of p.boards){
    for(const f of board.frames){
      if(f.linkedTo)f.linkedTo=remap(f.linkedTo)
      if(f.sectionId)f.sectionId=remap(f.sectionId)
      if(f.variantGroup)f.variantGroup=remap(f.variantGroup)
    }
    for(const item of board.items)if(item.targetId)item.targetId=ids.get(item.targetId)??item.targetId
  }
  for(const link of p.links){link.id=uid('link');link.from=remap(link.from);link.to=ids.get(link.to)??link.to}
  for(const flow of p.flows){flow.id=uid('flow');flow.start=remap(flow.start)}
  return p
}
export function installed(list:Bundle[],next:Bundle){
  const old=list.find(x=>x.id===next.id)
  if(old&&old.release>next.release)throw Error('已安装更新版本，拒绝降级')
  return [next,...list.filter(x=>x.id!==next.id)]
}
export function loadShelf(raw:string|null):Bundle[]{
  const data=JSON.parse(raw??'[]')
  if(!Array.isArray(data))throw Error('模板库损坏')
  return data.map(v=>unpack(JSON.stringify(v)))
}
function records(entries:{id:string;name:string}[],category:string,coverage:string){
  return entries.map(({id,name})=>({id,name,category,coverage,source:'Design Studio 原创',version:'1.0.0',license:'随插件使用，可编辑及导出设计',offline:true}))
}
export const inventory=[
  ...templates.flatMap(t=>records([t],t.category,`HTML / CSS · ${t.platform.name} · ${t.style.name}`)),
  ...records(guides,'技能 · AI 指引','可编辑提示文本，不含模型'),
  ...records(platforms,'平台','安全区、间距和触控变量'),
  ...records(styles,'风格','可编辑 HTML 样板和变量'),
  {id:'lucide',name:'Lucide React',category:'图标库',coverage:'内联 SVG · 许可见素材',source:'lucide-react',version:lucide.version,license:'ISC / MIT',offline:true},
  ...kits.flatMap(kit=>{
    const coverage=`${kit.detail} · HTML / CSS · ${catalog(kit).map(c=>c.name).join('、')}`
    const id='kit-'+kit.id,name=kit.name
    return kit.id==='bootstrap'?[{id,name,category:'组件库',coverage,source:'bootstrap',version:bootstrap.version,license:'MIT',offline:true}]:records([{id,name}],'组件库 · 设计适配',coverage)
  })
]
