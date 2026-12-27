import type { Activity } from '../model'

export type Rect = {x:number; y:number; width:number; height:number}
export type Issue = {elementId:string; kind:'overflow'|'contrast'|'occluded'|'image'; message:string}
export type Inspection = {frameId:string; elementId?:string; rect?:Rect; style?:Record<string,string>; issues:Issue[]}
export type Viewport = [string, number, number][]
export type Update = {
  channel:string; frameId:string; type:'sync'; editing:boolean; scale:number; ids:string[];
  activity?: Pick<Activity,'agent'|'action'|'elementId'|'time'>; restore?:Viewport; reveal?:string; check?:boolean
}
export type Outgoing =
  | {type:'ready'}
  | {type:'inspect'; elementId?:string; rect?:Rect; style?:Record<string,string>; issues:Issue[]; height:number; scroll:Viewport}
  | {type:'select'; ids:string[]}
  | {type:'text'; id:string; text:string}
  | {type:'move'; id:string; parentId:string; beforeId?:string}
  | {type:'geometry'; id:string; style:Record<string,string>}

const record = (v:unknown): v is Record<string,unknown> => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
const number = (v:unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e8
const length = (v:unknown): v is number => number(v) && v >= 0
const keys = (d:Record<string,unknown>, allowed:string[]) => Object.keys(d).every(k=>allowed.includes(k))
function validGeometry(style:unknown) {
  if (!record(style) || !Object.keys(style).length) return false
  return Object.entries(style).every(([key,value])=>{
    if (typeof value !== 'string') return false
    if (key === 'position') return value === 'relative'
    if (key === 'display') return value === 'inline-block'
    if (key === 'flex-shrink') return value === '0'
    if (!['width','height','left','top','gap','row-gap','column-gap'].includes(key) || !/^-?\d{1,6}(?:\.\d{1,3})?px$/.test(value)) return false
    return ['left','top'].includes(key) || !value.startsWith('-')
  })
}

/** A WindowProxy can survive a navigation. Re-key on every document, not just per frame. */
export function readMessage(event:Pick<MessageEvent,'source'|'origin'|'data'>, source:Window|null,
  context:{channel:string; frameId:string; ids:Set<string>; locked:Set<string>}, editing:boolean): Outgoing | undefined {
  const d:unknown = event.data
  if (!source || event.source !== source || event.origin !== 'null' || !record(d) ||
      d.channel !== context.channel || d.frameId !== context.frameId) return
  const shape = (...fields:string[])=>keys(d,['channel','frameId','type',...fields])
  const known = (id:unknown): id is string => typeof id === 'string' && context.ids.has(id)
  const writable = (id:unknown): id is string => known(id) && !context.locked.has(id)
  if (d.type === 'ready' && shape()) return {type:'ready'}
  if (d.type === 'inspect' && shape('elementId','rect','style','issues','height','scroll')) {
    if (d.elementId !== undefined && !known(d.elementId)) return
    const r = d.rect
    if (r !== undefined && (!record(r) || !keys(r,['x','y','width','height']) || !number(r.x) || !number(r.y) || !length(r.width) || !length(r.height))) return
    if (d.style !== undefined && (!record(d.style) || Object.keys(d.style).length > 100 || !Object.entries(d.style).every(([key,value])=>/^[a-z][a-z-]{0,60}$/.test(key) && typeof value === 'string' && value.length <= 2048))) return
    if (!length(d.height) || !Array.isArray(d.scroll) || d.scroll.length > 128 || !d.scroll.every(s=>Array.isArray(s) && s.length === 3 && (s[0] === '' || known(s[0])) && number(s[1]) && number(s[2]))) return
    if (!Array.isArray(d.issues) || d.issues.length > 200 || !d.issues.every(i=>record(i) && keys(i,['elementId','kind','message']) && known(i.elementId) &&
      typeof i.kind === 'string' && ['overflow','contrast','occluded','image'].includes(i.kind) && typeof i.message === 'string' && i.message.length <= 512)) return
    return d as Outgoing
  }
  if (!editing) return
  if (d.type === 'select' && shape('ids') && Array.isArray(d.ids) && d.ids.length <= 200 && d.ids.every(writable) && new Set(d.ids).size === d.ids.length) return {type:'select',ids:d.ids}
  if (!writable(d.id)) return
  if (d.type === 'text' && shape('id','text') && typeof d.text === 'string' && d.text.length <= 100000) return {type:'text',id:d.id,text:d.text}
  if (d.type === 'move' && shape('id','parentId','beforeId') && writable(d.parentId) && d.id !== d.parentId &&
      (d.beforeId === undefined || (known(d.beforeId) && d.beforeId !== d.id && d.beforeId !== d.parentId))) return {type:'move',id:d.id,parentId:d.parentId,beforeId:d.beforeId}
  if (d.type === 'geometry' && shape('id','style') && validGeometry(d.style)) return {type:'geometry',id:d.id,style:d.style as Record<string,string>}
}

export function liveActivity(activity:Activity|undefined, projectId:string, frameId:string, now:number) {
  if (!activity || activity.frameId !== frameId || (activity.projectId && activity.projectId !== projectId) ||
      !Number.isFinite(activity.time) || activity.time > now + 1000 || now - activity.time >= 6000) return
  const {agent,action,time,elementId} = activity
  return {agent:agent.slice(0,80),action:action.slice(0,100),time,elementId}
}

// Anchor viewport-dependent content to the last measurement. A min-height:100vh page with
// margins must not trigger a fresh commit every time the parent increases the iframe height.
export function autoHeight(measured:number, current:number, attempts:number) {
  if (!Number.isFinite(measured) || measured < 1 || attempts >= 2) return
  const height = Math.min(32000, Math.max(1,Math.ceil(measured)))
  if (Math.abs(height-current) >= 1) return height
}
