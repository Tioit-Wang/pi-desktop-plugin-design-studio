import { isDeepStrictEqual } from 'node:util';
import { applyChange, diffProjects, mergeProjects } from '../../src/core';
import { undoEntry, type HistoryEntry } from '../../src/core/history';
import { listElements } from '../../src/document';
import { framesOf, getFrame, uid, type Activity, type Project, type Selection } from '../../src/model';
import { change, type Effect } from './change';
import { query, visual } from './query';
import { checkArgs, requireThat, UserError, type Args } from './schema';
import { board, covers, denied, locked, preserveReference, protectedNode, scopeGeneration, selectionScope, stale, type Context, type Scope } from './scope';
export { toolDefinitions } from './schema';

type Api={list:()=>Project[];selection:()=>({projectId:string}&Selection)|undefined;
  save:(project:Project,label:string,activity:Activity,base:Project)=>Promise<void>;render:(request:Args)=>Promise<unknown>};
type Ref={projectId:string;revision:number;updatedAt:number;scope:Scope;expires:number;sessionId?:string;turn?:Turn;pinned?:Project;generation?:string};
type Entry=HistoryEntry & {scope:Scope;effect:Effect};
type Group={id:string;session:string;projectId:string;entries:Entry[];closed:boolean;undone:boolean};
type Turn={session:string;groups:Map<string,Group>;snapshots:Map<string,Project[]>;issued:Set<string>;
  requests:Map<string,{signature:string;result:Args}>;closed:boolean;refs?:Set<string>};
const conflict='版本冲突：目标已被修改，请重新查询目标与版本后确认';
const stopped='会话或轮次无效、已停止，不能执行本次操作';
const roleTools:Record<string,string[]>={ui:['design_edit','design_frames','design_redesign'],ux:['design_prototype'],
  component:['design_component'],system:['design_system'],review:[]};
function ensureLocks(current:Project,next:Project) {
  for(const f of framesOf(current)) {
    const other=getFrame(next,f.id);
    if(other?.html===f.html) continue;
    requireThat(!f.locked && !f.linkedTo && !framesOf(current).some(x=>x.linkedTo===f.id),locked);
    const protectedNodes=listElements(f.html).filter(protectedNode);
    if(!protectedNodes.length) continue;
    requireThat(other,locked);
    const nodes=listElements(other.html);
    for(const n of protectedNodes) {
      const dest=nodes.find(e=>e.id===n.id);
      requireThat(dest && dest.parentId===n.parentId && f.html.slice(n.start,n.end)===other.html.slice(dest.start,dest.end),locked);
    }
  }
}
function remember(turn:Turn,p:Project) {
  const snapshots=turn.snapshots.get(p.id)??[];
  if(!snapshots.some(v=>v.revision===p.revision)) snapshots.push(structuredClone(p));
  turn.snapshots.set(p.id,snapshots.slice(-12));
}
// External editors can replace HTML without advancing either manifest clock.
// Compare the actual draft target, not unrelated pages or the OS timestamp.
function matches(r:Ref,p:Project) {
  if(r.pinned) return true;
  if(p.revision!==r.revision || p.updatedAt!==r.updatedAt) return false;
  if(!r.scope.write) return true;
  try { return r.generation===scopeGeneration(p,r.scope); }
  catch { return false; }
}
function undo(current:Project,g:Group) {
  let restored=current;
  try { for(const entry of [...g.entries].reverse()) restored=undoEntry(restored,entry); }
  catch { throw new UserError(conflict); }
  // One save / one revision even if the original turn contained many tools.
  restored.revision=current.revision+1;
  const removed=new Set(framesOf(current).filter(f=>!getFrame(restored,f.id)).map(f=>f.id));
  requireThat(!restored.flows.some(f=>removed.has(f.start)) && !restored.links.some(l=>removed.has(l.from)||removed.has(l.to)) &&
    !restored.boards.some(b=>b.items.some(i=>i.targetId && removed.has(i.targetId))),conflict);
  for(const component of current.components) if(!restored.components.some(c=>c.id===component.id)) {
    requireThat(!framesOf(restored).some(f=>listElements(f.html).some(n=>n.attrs['data-ds-component']===component.id)),conflict);
  }
  return restored;
}
export function createTools(api:Api) {
  const refs=new Map<string,Ref>(), turns=new Map<string,Turn>(), groups:Group[]=[];
  const queues=new Map<string,Promise<void>>();
  const key=(ctx:Context)=>JSON.stringify([ctx.sessionId,ctx.turnId]);
  let lastTime=0;
  function current(id:string) {
    const matches=api.list().filter(p=>p.id===id && !p.archived);
    requireThat(matches.length===1,stale);
    return matches[0];
  }
  // The caller may pin a draft capability to its destination session before
  // insertion. The token contains no document, paths, names, or user text.
  function reference(p:Project,selection:Selection,role:string,ctx?:Pick<Context,'sessionId'>) {
    const scope=selectionScope(p,selection,role);
    const ref=`ds:${crypto.randomUUID()}`;
    for(const [k,r] of refs) if(r.expires<=Date.now()) refs.delete(k);
    if(refs.size>=2048) refs.delete(refs.keys().next().value!);
    const pinned=role==='开发交付'?structuredClone(p):undefined;
    const generation=scope.write?scopeGeneration(p,scope):undefined;
    refs.set(ref,{projectId:p.id,revision:p.revision,updatedAt:p.updatedAt,scope,pinned,generation,sessionId:ctx?.sessionId,expires:Date.now()+30*60*1000});
    return ref;
  }
  function started(ctx:Context & {references?:string[]}) {
    if(!ctx.sessionId || !ctx.turnId || turns.has(key(ctx))) return;
    const turn:Turn={session:ctx.sessionId,groups:new Map(),snapshots:new Map(),requests:new Map(),issued:new Set(),closed:false,
      refs:ctx.references?new Set(ctx.references):undefined};
    turns.set(key(ctx),turn);
    if(ctx.references) for(const id of ctx.references) {
      const r=refs.get(id);
      if(!r || r.turn || r.expires<=Date.now() || (r.sessionId && r.sessionId!==ctx.sessionId)) continue;
      const p=api.list().find(p=>p.id===r.projectId && !p.archived);
      if(!p || !matches(r,p)) { refs.delete(id); continue; }
      r.turn=turn; turn.issued.add(id); remember(turn,p);
    }
  }
  function ended(ctx:Context & {reason?:string}) {
    const t=turns.get(key(ctx));
    if(!t) return;
    t.closed=true; turns.delete(key(ctx));
    for(const g of t.groups.values()) g.closed=true;
    for(const id of t.issued) refs.delete(id);
    t.snapshots.clear(); t.requests.clear();
  }
  function check(t:Turn,r:Ref,ctx:Context) {
    requireThat(!t.closed && !ctx.signal?.aborted && turns.get(key(ctx))===t,stopped);
    requireThat(r.turn===t && r.expires>Date.now(),stale);
    const live=current(r.projectId), p=r.pinned??live;
    board(p,r.scope);
    return p;
  }
  function available(t:Turn,p:Project,s:Scope) {
    if(!s.write) return [];
    const grants=Array.from(t.issued,id=>refs.get(id)).filter(r=>r && r.projectId===p.id && r.expires>Date.now());
    return groups.filter(g=>g.session===t.session && g.projectId===p.id && g.closed && !g.undone && g.entries.length &&
      g.entries.every(e=>grants.some(r=>r && covers(r.scope,e.scope))));
  }
  async function invoke(name:string,args:Args,ctx:Context,t:Turn,r:Ref) {
    const p=structuredClone(check(t,r,ctx)), s=r.scope;
    // agentId identifies one delegated instance; agentRole is its trusted role.
    // A delegated caller without a role is not the main agent.
    const instance=ctx.agentId??null;
    const role=ctx.agentRole;
    const main=instance===null && role===undefined;
    const actor=role||instance||'main';
    const read=name==='design_query'||name==='design_render';
    const delegated=!!instance && !!role && Object.hasOwn(roleTools,role) && roleTools[role].includes(name);
    requireThat(read || (s.write && (main || delegated)),denied);
    if(r.pinned)requireThat(name==='design_query',denied);
    const candidates=available(t,p,s);
    if(read) {
      const data=name==='design_query'?query(p,s,args,candidates.map(g=>({groupId:g.id,count:g.entries.length,at:g.entries.at(-1)!.at})))
        :await visual(p,s,args,api.render);
      requireThat(isDeepStrictEqual(check(t,r,ctx),p),conflict);
      if(!r.pinned) remember(t,p);
      return structuredClone({revision:p.revision,...data});
    }
    const signature=JSON.stringify([name,args]), request=JSON.stringify([instance,args.requestId]);
    const previous=t.requests.get(request);
    if(previous) {
      requireThat(previous.signature===signature,'requestId 已用于其他请求');
      return structuredClone(previous.result);
    }
    requireThat(t.requests.size<100,'本轮写入次数已达上限');
    const base=t.snapshots.get(p.id)?.find(v=>v.revision===args.revision);
    requireThat(base && base.revision<=p.revision && (base.revision!==p.revision || base.updatedAt===p.updatedAt),conflict);
    let effect!:Effect, next:Project, undone:Group|undefined;
    if(name==='design_undo') {
      undone=candidates.find(g=>g.id===args.groupId);
      requireThat(undone && args.revision===p.revision,denied);
      next=undo(p,undone);
      effect={...undone.entries[0].effect,action:'撤销 AI 整轮',created:[]};
    } else {
      next=applyChange(base,draft=>{effect=change(draft,s,name,args);});
      if(!isDeepStrictEqual(base,p)) {
        const merged=mergeProjects(base,p,next);
        requireThat(!merged.conflicts.length,conflict);
        next=merged.project;
        next.revision=p.revision+1;
      }
    }
    requireThat(diffProjects(p,next).length,'内容未发生变化');
    ensureLocks(p,next);
    for(const id of t.issued) {
      const other=refs.get(id);
      if(other?.projectId===p.id && !other.scope.write) preserveReference(p,next,other.scope);
    }
    requireThat(isDeepStrictEqual(check(t,r,ctx),p),conflict);
    const activity:Activity={projectId:p.id,agent:actor,frameId:effect.frameId,elementId:effect.elementId,action:effect.action,time:lastTime=Math.max(lastTime+1,Date.now())};
    const group=t.groups.get(p.id)??{id:uid('turn'),session:t.session,projectId:p.id,entries:[],closed:false,undone:false};
    const label=`AI · ${effect.action} · ${undone?.id??group.id}`;
    const before=structuredClone(p), after=structuredClone(next);
    // Compare against the exact observed content, never a later verify() result.
    // Once accepted, cancellation stops future work; it never rolls a save back.
    try { await api.save(next,label,activity,before); } catch { throw new UserError('保存失败或版本冲突，请核对工程后重试'); }
    if(undone) undone.undone=true;
    else {
      if(!t.groups.has(p.id)) { groups.push(group); t.groups.set(p.id,group); }
      group.closed=t.closed;
      group.entries.push({before,after,label,at:activity.time,actor,scope:structuredClone(s),effect:structuredClone(effect)});
      if(groups.length>32) { const i=groups.findIndex(g=>g.closed); if(i>=0) groups.splice(i,1); }
      if(name==='design_redesign' && s.frames.length) s.frames.push(...effect.created);
    }
    const result={revision:after.revision,groupId:undone?.id??group.id,...effect};
    if(!t.closed) { remember(t,after); t.requests.set(request,{signature,result:structuredClone(result)}); }
    return result;
  }
  async function execute(name:string,params:Args,ctx:Context):Promise<unknown> {
    try {
      checkArgs(name,params);
      const args=structuredClone(params), id=String(args.ref);
      const t=turns.get(key(ctx)), r=refs.get(id);
      requireThat(t && !ctx.signal?.aborted,stopped);
      requireThat(r && (!t.refs || t.refs.has(id)) && (!r.sessionId || r.sessionId===ctx.sessionId) && (!r.turn || r.turn===t),stale);
      const live=current(r.projectId), p=r.pinned??live;
      if(!r.turn) {
        const snapshot=t.snapshots.get(p.id)?.find(v=>v.revision===r.revision && v.updatedAt===r.updatedAt);
        requireThat(matches(r,snapshot??p),stale);
        r.turn=t; t.issued.add(id);
        if(!snapshot) remember(t,live);
      }
      check(t,r,ctx);
      if(name==='design_query'||name==='design_render') return await invoke(name,args,ctx,t,r);
      const task=(queues.get(p.id)??Promise.resolve()).then(()=>invoke(name,args,ctx,t,r));
      const tail=task.then(()=>{},()=>{});
      queues.set(p.id,tail);
      try { return await task; } finally { if(queues.get(p.id)===tail) queues.delete(p.id); }
    } catch(error) {
      if(error instanceof UserError) throw error;
      throw new UserError('无法执行设计操作，请检查授权、目标、动态绑定和静态 HTML');
    }
  }
  function invalidate(projectId:string) {
    for(const [id,r] of refs) if(r.projectId===projectId) { r.expires=0; refs.delete(id); }
    for(const turn of turns.values())turn.snapshots.delete(projectId);
  }
  function target(ref:unknown) {return typeof ref==='string'?refs.get(ref)?.projectId:undefined;}
  return {execute,reference,started,ended,invalidate,target};
}
