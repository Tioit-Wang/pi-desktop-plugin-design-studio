import {presentationPrototype,selectedFlows,closePresentation} from '../prototype/export'
import {setCaptureProvider} from '../exchange/capture'
import {captureProject} from './capture'
import type {StudioController} from './controller'
import {bridge,host,type Update} from './storage'
import type {Project} from '../model'

export interface Mark {sessionId:string;label:string;send:string}
export function append(mark:Mark){return host('composer.appendReference',mark)}
export function present(p:Project){
  if(bridge)return host('design.present',{projectId:p.id,flowId:selectedFlows.get(p.id)})
  const blob=URL.createObjectURL(new Blob([presentationPrototype(p)],{type:'text/html;charset=utf-8'}))
  const child=window.open(blob,'_blank','popup,width=1100,height=850')
  if(!child){URL.revokeObjectURL(blob);throw Error('无法打开演示窗口，请允许弹出窗口')}
  const timer=window.setInterval(()=>{if(child.closed){clearInterval(timer);URL.revokeObjectURL(blob);closePresentation(p.id)}},800)
}
type Render={id:string;request:{projectId:string;frameId:string;revision:number;scale:number;elementId?:string;crop?:import('../runtime/protocol').Rect}}
export function connect(c:StudioController){
  if(!bridge)return
  let disposed=false,cursor=0,timer=0
  setCaptureProvider(async(id,scale,elementId)=>{
    const p=c.current?.project;if(!p)throw Error('请先选择工程')
    return (await captureProject(p,id,scale,elementId)).dataUrl
  })
  async function capture({id,request:r}:Render){
    try{
      const p=c.current?.project
      if(!p||c.current?.detached||p.id!==r.projectId||p.revision!==r.revision)throw Error('当前画布不可见或已更新')
      const result=await captureProject(p,r.frameId,r.scale,r.elementId,true,r.crop)
      if(c.current?.project!==p||c.current.detached)throw Error('版本已更新')
      await host('design.rendered',{id,result})
    }catch{await host('design.rendered',{id,error:true})}
  }
  async function updates(){
    try{
      const result=await host<{cursor:number;events:Update[];render?:Render}>('design.events',{cursor:Math.max(cursor,c.cursor),client:c.client,active:c.active,visible:!document.hidden})
      if(disposed)return
      cursor=result.cursor;result.events.forEach(c.receive)
      if(result.render)void capture(result.render).catch(c.fail)
    }catch(e){if(!disposed)c.fail(e)}
    finally{if(!disposed)timer=window.setTimeout(updates,document.hidden?1200:280)}
  }
  void updates()
  window.addEventListener('pagehide',()=>{disposed=true;clearTimeout(timer);if(c.current?.pending&&!c.current.detached)void c.save().catch(c.fail)},{once:true})
}
