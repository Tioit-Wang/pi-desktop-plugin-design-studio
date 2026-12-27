import { listElements } from '../document'
import { framesOf, type Project, type Selection } from '../model'
import { safeDocument } from '../runtime/html'
import { bytes, json, type Files } from './archive'
import { distributable } from './project'

export function developmentRef(project:Project,selection:Selection) {
  return JSON.stringify({type:'design-studio/reference',role:'reference',readOnly:true,projectId:project.id,revision:project.revision,boardId:selection.boardId,frameId:selection.frameId,elementId:selection.elementId})
}
// Explicitly pinned in this workspace session. Never store a second copy of a
// private project in localStorage, project.data, or exported prototype data.
const pinned=new Map<string,Project>()
export function pinBaseline(project:Project) { pinned.set(project.id,structuredClone(project)) }
export function getBaseline(id:string) { const p=pinned.get(id);return p && structuredClone(p) }
function manifest(project:Project) {
  const files:Files=new Map(), dependencies=new Map<string,Set<string>>()
  const frames=framesOf(project).filter(f=>!f.hidden)
  function collect(path:string,source:string) {
    const deps=new Set<string>()
    for(const el of listElements(source)) {
      const component=el.attrs['data-ds-component']
      if(component) deps.add(`components/${component}.json`)
    }
    for(const match of source.matchAll(/var\(\s*--([\w-]+)/g)) deps.add(`tokens/${match[1]}.json`)
    dependencies.set(path,deps)
  }
  for(const component of project.components) {
    const path=`components/${component.id}.json`
    files.set(path,json({...component,html:safeDocument(component.html,{})}));collect(path,component.html)
  }
  for(const [k,v] of Object.entries(project.tokens)) {
    if(!/^[\w-]+$/.test(k)) throw Error('令牌名称不适合交付')
    files.set(`tokens/${k}.json`,json({[k]:v}));collect(`tokens/${k}.json`,v)
  }
  for(const f of frames) {
    const path=`frames/${f.id}.html`, board=project.boards.find(b=>b.frames.includes(f))!
    files.set(path,bytes(safeDocument(f.html,{})));collect(path,f.html)
    files.set(`specs/${f.id}.json`,json({id:f.id,name:f.name,boardId:board.id,boardName:board.name,x:f.x,y:f.y,width:f.width,height:f.height,linkedTo:f.linkedTo,
      links:project.links.filter(l=>l.from===f.id),elements:listElements(f.html).map(({id,tag,parentId,style,attrs})=>({id,tag,parentId,style,component:attrs['data-ds-component']}))}))
  }
  files.set('DESIGN.md',bytes(project.design))
  files.set('libraries.json',json(project.libraries))
  return {files,dependencies}
}
export function handoff(project:Project,baseline?:Project) {
  if(baseline && (baseline.id!==project.id || baseline.revision>project.revision)) throw Error('交付基准与当前工程或版本不符')
  const now=manifest(distributable(project)), before=baseline?manifest(distributable(baseline)):undefined
  const changed=new Set<string>(), removed:string[]=[], affected=new Set<string>()
  for(const [path,data] of now.files) {
    const old=before?.files.get(path)
    if(!old || old.length!==data.length || !data.every((v,i)=>old[i]===v)) changed.add(path)
  }
  if(before) for(const path of before.files.keys()) if(!now.files.has(path)) removed.push(path)
  const dirty=new Set([...changed,...removed])
  for(;;) {
    const size=dirty.size
    for(const [path,deps] of now.dependencies) if([...deps].some(dep=>dirty.has(dep))) {
      dirty.add(path); if(!changed.has(path)) affected.add(path)
    }
    if(dirty.size===size) break
  }
  const files:Files=new Map([...now.files].filter(([path])=>dirty.has(path)))
  const report={projectId:project.id,name:project.name,revision:project.revision,baseRevision:baseline?.revision,readOnly:true,changed:[...changed],affected:[...affected],removed}
  files.set('handoff.json',json(report))
  return {files,report}
}
