import {listElements} from '../src/document'
import type {Project,Selection} from '../src/model'
import type {createTools} from './agent'

type Tools=ReturnType<typeof createTools>
const short=(s:string,n=64)=>Array.from(s.replace(/[\u0000-\u001f\u2028\u2029\uE000-\uF8FF\uFFFC]/g,' ').trim()).slice(0,n).join('')
function title(p:Project,s:Selection){
  const b=p.boards.find(b=>b.id===s.boardId)
  if(!b)throw Error('画板已移除')
  const item=b.items.find(i=>i.id===s.itemId)
  if(item)return item.kind==='image'?'参考图':short(item.text,36)||item.kind
  const f=b.frames.find(f=>f.id===s.frameId)
  if(!f)return b.name
  const n=s.elementId?listElements(f.html).find(n=>n.id===s.elementId):null
  return n?`${f.name} / ${n.attrs['data-ds-name']||n.tag} · ${n.id}`:f.name
}
function mark(tools:Tools,p:Project,s:Selection,role:string,sessionId:string,name:string){
  const ref=tools.reference(p,s,role,{sessionId})
  const label=short(`${role} · ${name}`)
  return {label,sessionId,send:`[设计工坊 ${role} R${p.revision}] [[pi-ref:pi.design.studio:${ref}]]`}
}
export function selectionMarks(tools:Tools,p:Project,s:Selection,sessionId:string){
  const name=title(p,s)
  return Object.fromEntries(['修改','参考','约束','说明','设计规范','修改规范','开发交付'].map(role=>[
    role,mark(tools,p,s,role,sessionId,role.endsWith('规范')?'DESIGN.md':name)
  ]))
}
export function search(tools:Tools,projects:Project[],sessionId:string,query:string){
  const items:{id:string;label:string;description:string;send:string}[]=[]
  const q=query.trim().toLowerCase().slice(0,120)
  function add(p:Project,s:Selection,name:string,where:string,role='参考'){
    if(items.length>=30||!`${p.name} ${name} ${where} ${role}`.toLowerCase().includes(q))return
    const {label,send}=mark(tools,p,s,role,sessionId,name)
    items.push({id:`ref-${items.length}`,label,description:short(`设计工坊 · ${p.name} / ${where} · 只读`,120),send})
  }
  for(const p of projects){
    if(p.archived)continue
    add(p,{boardId:p.boards[0].id},'DESIGN.md','项目规范','设计规范')
    for(const b of p.boards){
      const boardId=b.id
      add(p,{boardId},b.name,'画板')
      for(const item of b.items)add(p,{boardId,itemId:item.id},item.kind==='image'?'参考图':short(item.text,40)||item.kind,b.name)
      for(const f of b.frames){
        if(items.length>=30)break
        add(p,{boardId,frameId:f.id},f.name,b.name)
        if(!q)continue
        const elements=listElements(f.html).map(n=>{
          const label=n.attrs['data-ds-name']||n.attrs['aria-label']||(!['textarea','input'].includes(n.tag)&&n.text.length<50?n.text:'')||n.tag
          const text=label.toLowerCase()
          const rank=text===q||n.id.toLowerCase()===q?0:text.startsWith(q)?1:2
          return {n,label,rank}
        })
        // An ancestor's combined text can also match a button. Prefer exact names.
        for(const {n,label} of elements.sort((a,b)=>a.rank-b.rank)){
          if(items.length>=30)break
          add(p,{boardId,frameId:f.id,elementId:n.id},`${label} · ${n.id}`,`${b.name} / ${f.name}`)
        }
      }
    }
  }
  return {items}
}
