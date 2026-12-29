import { createHash } from 'node:crypto';
import { listElements, type ElementInfo } from '../../src/document';
import type { Frame, Project, Selection } from '../../src/model';
import { requireThat } from './schema';

export type Context = {sessionId?:string;turnId?:string;agentId?:string;agentRole?:string;signal?:AbortSignal};
export type Scope = {boardId:string;frames:string[];elements:string[];itemId?:string;system:boolean;role:string;write:boolean};
export const denied = '目标不在本次授权范围，请重新引用具体对象';
export const stale = '引用已过期、失效或未授权，请从设计工坊重新引用';
export const locked = '目标只读、已锁定、关联其他画布或包含受保护内容';
export function board(p:Project,s:Scope) {
  const b=p.boards.find(b=>b.id===s.boardId);
  requireThat(b && !p.archived,stale);
  return b;
}
export const wholeBoard=(s:Scope)=>!s.system && !s.itemId && !s.frames.length;
export const allowsFrame=(s:Scope,id:string)=>wholeBoard(s) || s.frames.includes(id);
export function frame(p:Project,s:Scope,id?:string) {
  const target=id ?? (s.frames.length===1?s.frames[0]:undefined);
  requireThat(target && allowsFrame(s,target),denied);
  const f=board(p,s).frames.find(f=>f.id===target);
  requireThat(f,stale);
  return f;
}
export function element(f:Frame,s:Scope,id:string,edit=false) {
  requireThat(!s.elements.length || s.elements.includes(id),denied);
  const nodes=listElements(f.html), node=nodes.find(n=>n.id===id);
  requireThat(node,stale);
  if(edit) requireThat(!nodes.some(n=>n.start<=node.start && n.end>=node.end && protectedNode(n)),locked);
  return node;
}
export function protectedNode(n:ElementInfo) {
  return !!n.readOnlyReason || ['','1','true'].includes(n.attrs['data-ds-locked']);
}
// Bind capabilities to their selected content, not a full copy of every open
// project. Object field order can change on a disk round trip.
export function scopeGeneration(p:Project,s:Scope) {
  const b=board(p,s);
  const target=s.system?[p.design,p.tokens]:s.itemId?b.items.find(i=>i.id===s.itemId):wholeBoard(s)?b:
    s.frames.map(id=>{
      const f=frame(p,s,id);
      if(!s.elements.length) return f;
      return s.elements.map(eid=>{
        const n=element(f,s,eid);
        return [n.parentId,f.html.slice(n.start,n.end)];
      });
    });
  const links=s.system||s.itemId?[]:p.links.filter(l=>b.frames.some(f=>f.id===l.from) && allowsFrame(s,l.from) &&
    (!s.elements.length || (l.elementId && s.elements.includes(l.elementId))));
  const json=JSON.stringify([target,links],(_,value)=>value && typeof value==='object' && !Array.isArray(value)
    ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
  return createHash('sha256').update(json).digest('hex');
}
// A wider board grant must not override a separately bound read-only object.
export function preserveReference(before:Project,after:Project,s:Scope) {
  requireThat(scopeGeneration(before,s)===scopeGeneration(after,s),denied);
}
export function selectionScope(p:Project,sel:Selection,role:string):Scope {
  const system=['设计系统','设计规范','修改规范','design','system'].includes(role);
  const write=['修改','修改目标','编辑','edit','modify','target','修改规范'].includes(role);
  requireThat([sel.boardId,sel.frameId,sel.itemId,sel.elementId,...sel.frameIds??[],...sel.elementIds??[]]
    .every(id=>id===undefined || (typeof id==='string' && /^[\w-]+$/.test(id))),denied);
  const frames=system?[]:[...new Set([...(sel.frameId?[sel.frameId]:[]),...sel.frameIds??[]])];
  const elements=system?[]:[...new Set([...(sel.elementId?[sel.elementId]:[]),...sel.elementIds??[]])];
  const itemId=system?undefined:sel.itemId;
  requireThat(frames.length<=40 && elements.length<=40 && (!itemId || !frames.length) && (!elements.length || frames.length===1),denied);
  const label=system?(write?'修改规范':'约束'):write?'修改':({约束:'约束',constraint:'约束',说明:'说明',note:'说明'} as Record<string,string>)[role] || '参考';
  const scope={boardId:sel.boardId,frames,elements,itemId,system,write,role:typeof label==='string'?label:'参考'};
  const b=board(p,scope);
  if(itemId) requireThat(b.items.some(i=>i.id===itemId),stale);
  for(const id of frames) {
    const f=frame(p,scope,id);
    for(const e of elements) element(f,scope,e);
  }
  return scope;
}
export function covers(grant:Scope,needed:Scope) {
  if(!grant.write || grant.boardId!==needed.boardId || grant.system!==needed.system) return false;
  if(wholeBoard(grant)||grant.system) return true;
  if(needed.itemId || grant.itemId) return needed.itemId===grant.itemId;
  return needed.frames.length>0 && needed.frames.every(id=>grant.frames.includes(id)) &&
    (!grant.elements.length || (needed.elements.length>0 && needed.elements.every(id=>grant.elements.includes(id))));
}
