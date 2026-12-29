import {useEffect, useRef, useState} from 'react'
import {Play, Plus, Trash2} from 'lucide-react'
import {framesOf,getFrame,uid,type StudioProps,type Link,type Flow,type Project} from '../model'
import {simulationData,replaceSimulationData} from './data'
import {listElements,normalizeHtml,patchElement} from '../document'
import {engine} from './engine'
import {needsFrame,startSelection} from './routes'
import {bootstrap,selectedFlows as selected,snapshot} from './export'
import {mount,playerCSS} from './player'
import './panel.css'

function focusStart(props:StudioProps,start?:string) {
  if(!start || start===props.frame?.id) return
  const target=startSelection(props.project,start)
  if(target) props.select(target)
}

const rules=engine({id:'',flows:[],links:[],screens:[],data:{}})
const options=(labels:Record<string,string>)=>Object.entries(labels).map(([id,text])=><option key={id} value={id}>{text}</option>)
const devices=Object.fromEntries(Object.entries(rules.devices).map(([key,[label]])=>[key,label]))
function Field({label,value,onSave,multi=false,hint=''}:{label:string;value:string;onSave:(v:string)=>void;multi?:boolean;hint?:string}) {
  const attrs={className:'field','aria-label':label,defaultValue:value,placeholder:hint,
    onBlur:(e:React.FocusEvent<HTMLInputElement|HTMLTextAreaElement>)=>{if(value!==e.target.value)onSave(e.target.value)}}
  return <label className={multi?'dsp-block':''}>{label}{multi?<textarea key={value} {...attrs}/>:<input key={value} {...attrs} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>}</label>
}
function Choice({label,value,items,change}:{label:string;value:string;items:Record<string,string>;change:(id:string)=>void}) {
  return <label>{label}<select className="field" aria-label={label} value={value} onChange={e=>change(e.target.value)}>
    {!Object.hasOwn(items,value)&&<option value={value}>已失效 · {value}</option>}{options(items)}</select></label>
}
function elements(html:string) {
  try {return listElements(html)} catch {return []}
}
const namesByFrame=new WeakMap<NonNullable<StudioProps['frame']>,Record<string,string>>()
function triggerNames(source:StudioProps['frame']) {
  if(!source) return {}
  const cached=namesByFrame.get(source)
  if(cached) return cached
  const names=Object.fromEntries([source.html,...Object.values(source.states||{})].flatMap(html=>elements(html).map(n=>[n.id,`${n.name.slice(0,20)} · ${n.id}`])))
  namesByFrame.set(source,names)
  return names
}
function LinkEditor({link,props,frames}:{link:Link;props:StudioProps;frames:Record<string,string>}) {
  const {project,commit}=props, source=getFrame(project,link.from), {value,when}=rules.options(link)
  const names=triggerNames(source)
  function patch(change:Partial<Link>) {
    commit('修改原型交互',p=>{
      const next=p.links.find(l=>l.id===link.id)!
      Object.assign(next,change)
      if(!next.elementId) delete next.elementId
      if(!next.targetElement) delete next.targetElement
    })
  }
  const payload=(val:string,expr=when)=>patch({value:expr?JSON.stringify({value:val,when:expr}):val})
  const destination=needsFrame(link.action)
  const broken=!source || (link.elementId && !Object.hasOwn(names,link.elementId)) || (destination&&!Object.hasOwn(frames,link.to))
    || (link.action==='scroll' && (!link.targetElement || !Object.hasOwn(names,link.targetElement)))
    || (link.action==='state' && value && !Object.hasOwn(source?.states||{},value))
  return <article data-testid="prototype-link">
    <div className="row"><strong>{broken?'断开的交互':source?.name}</strong><button className="icon" aria-label="删除交互" onClick={()=>commit('删除原型交互',p=>{p.links=p.links.filter(l=>l.id!==link.id)})}><Trash2 size={15}/></button></div>
    <Choice label="来源画布" items={frames} value={link.from} change={from=>patch({from,elementId:''})}/>
    <Choice label="触发元素" items={{'':'整个画布',...names}} value={link.elementId||''} change={elementId=>patch({elementId})}/>
    <Choice label="触发事件" items={rules.triggers} value={link.trigger} change={trigger=>patch({trigger})}/>
    {link.trigger==='delay'&&<Field label="延时 ms" value={String(link.delay??500)} onSave={s=>patch({delay:Math.min(3600000,Math.max(0,Number(s)||0))})}/>}
    <Choice label="执行动作" items={rules.actions} value={link.action} change={action=>patch({action,value:'',targetElement:''})}/>
    {destination&&<Choice label="目标画布" items={frames} value={link.to} change={to=>patch({to})}/>}
    {link.action==='scroll'&&<Choice label="滚动目标" items={{'':'选择元素',...names}} value={link.targetElement||''} change={targetElement=>patch({targetElement})}/>}
    {link.action==='state'&&<Choice label="目标状态" items={{'':'默认',...Object.fromEntries(Object.keys(source?.states||{}).map(k=>[k,k]))}} value={value} change={v=>payload(v)}/>}
    {['set','toggle'].includes(link.action)&&<Field label="数据操作" value={value} hint={link.action==='toggle'?'page.open':'cart += $item'} onSave={v=>payload(v)}/>}
    <Field label="生效条件" value={when} hint="如 count > 0" onSave={expr=>payload(value,expr.trim())}/>
    {!['set','toggle','scroll','restart'].includes(link.action)&&<>
      <Choice label="过渡" items={rules.transitions} value={link.transition} change={transition=>patch({transition})}/>
      {link.transition!=='none'&&<Field label="时长 ms" value={String(link.duration)} onSave={s=>patch({duration:Math.max(0,Math.min(5000,Number(s)||0))})}/>}
    </>}
  </article>
}
function DataField({label,data,save,notify}:{label:string;data?:Record<string,unknown>;save:(value:Record<string,unknown>)=>void;notify:StudioProps['notify']}) {
  return <Field multi label={label} value={JSON.stringify(data||{},null,2)} onSave={s=>{
    try {
      const value=JSON.parse(s)
      if(!value || Array.isArray(value)||typeof value!=='object') throw Error()
      save(value)
    } catch {notify('未保存：请输入有效的 JSON 对象')}
  }}/>
}
export function PrototypePanel(props:StudioProps) {
  const {project,frame,selection,commit,notify}=props
  const [flowId,setFlow]=useState(selected.get(project.id)),[state,setState]=useState(''),[name,setName]=useState('')
  const frames=Object.fromEntries(project.boards.flatMap(b=>b.frames.map(f=>[f.id,`${b.name} / ${f.name}`])))
  const flow=project.flows.find(f=>f.id===flowId)||project.flows[0]
  const choose=(id:string)=>{
    setFlow(id);selected.set(project.id,id)
    focusStart(props,project.flows.find(f=>f.id===id)?.start)
  }
  function addFlow() {
    const start=frame?.id||framesOf(project)[0]?.id
    if(!start) return notify('请先创建画布')
    const id=uid('flow')
    commit('新建原型流程',p=>{p.flows.push({id,start,name:`流程 ${p.flows.length+1}`,device:'frame'})});choose(id)
  }
  const editFlow=(patch:Partial<Flow>)=>commit('修改原型流程',p=>{Object.assign(p.flows.find(f=>f.id===flow!.id)!,patch)})
  const add=()=>{
    if(!frame) return notify('请先选择来源画布')
    const to=framesOf(project).find(f=>f.id!==frame.id)?.id||frame.id
    commit('添加原型交互',p=>{p.links.push({id:uid('link'),from:frame.id,...(selection.elementId?{elementId:selection.elementId}:{}),to,trigger:'click',action:'navigate',transition:'fade',duration:250})})
  }
  const links=project.links.filter(l=>l.from===frame?.id||!Object.hasOwn(frames,l.from))
  const states=frame?.states||{},current=Object.hasOwn(states,state)?state:''
  const element=frame && elements(frame.html).find(e=>e.id===selection.elementId)
  function saveState(key:string,html:string) {
    if(!frame||!key||['constructor','prototype','__proto__'].includes(key)) return notify('请填写有效状态名')
    let source:string
    try {source=normalizeHtml(html)} catch {return notify('状态 HTML 格式错误，已保留上次保存的内容')}
    commit('保存页面状态',p=>{const f=getFrame(p,frame.id)!;f.states={...f.states,[key]:source}})
    setState(key);setName('')
  }
  return <div className="ds-proto-panel" data-testid="prototype-panel">
    <section><div className="row"><strong>演示流程</strong><button className="icon" aria-label="新建流程" onClick={addFlow}><Plus size={16}/></button></div>
      {flow?<>
        <Choice label="当前流程" value={flow.id} items={Object.fromEntries(project.flows.map(f=>[f.id,f.name]))} change={choose}/>
        <Field label="流程名称" value={flow.name} onSave={name=>name.trim()?editFlow({name:name.trim()}):notify('名称不能为空')}/>
        <Choice label="启动画布" items={frames} value={flow.start} change={start=>{editFlow({start});focusStart(props,start)}}/>
        <Choice label="默认设备" items={devices} value={flow.device||'frame'} change={device=>editFlow({device})}/>
        <Field label="说明" value={flow.description||''} onSave={description=>editFlow({description})}/>
        <div className="row"><button className="btn primary" onClick={()=>{choose(flow.id);props.setMode('preview')}}><Play size={14}/> 播放流程</button>
        <button className="btn" onClick={()=>{
          const next=project.flows.find(f=>f.id!==flow.id)
          commit('删除原型流程',p=>{p.flows=p.flows.filter(f=>f.id!==flow.id)})
          if(next) choose(next.id)
          else {selected.delete(project.id);setFlow(undefined)}
        }}>删除流程</button></div>
      </>:<button className="btn" onClick={addFlow}>从当前画布创建流程</button>}
    </section>
    <section><div className="row"><strong>交互 · {links.length}</strong><button className="btn" onClick={add}><Plus size={14}/>添加交互</button></div>
      {!links.length&&<p>从画布或选中元素拖线，也可在这里指定跨画板目标。</p>}
      {links.map(link=><LinkEditor key={link.id} props={props} frames={frames} link={link}/>)}
      <p>原生脚本取消事件时不执行交互。否则先更新数据，再执行首个符合条件的跳转或状态动作。</p>
    </section>
    {frame&&<section><strong>页面状态</strong>
      <div className="row"><input aria-label="新状态名" className="field" value={name} onChange={e=>setName(e.target.value)} placeholder="如 空状态、错误"/>
        <button className="btn" onClick={()=>Object.hasOwn(states,name.trim())?notify('已有同名状态'):saveState(name.trim(),frame.html)}>保存副本</button></div>
      <Choice label="编辑状态" value={current} items={{'':'默认',...Object.fromEntries(Object.keys(states).map(k=>[k,k]))}} change={setState}/>
      {current&&<Field multi label="状态 HTML" value={states[current]} onSave={html=>saveState(current,html)}/>}
      <div className="row"><button className="btn" onClick={()=>commit('设置初始状态',p=>{getFrame(p,frame.id)!.state=current})}>设为初始状态</button>
        {current&&<button className="btn" onClick={()=>commit('删除页面状态',p=>{const f=getFrame(p,frame.id)!;delete f.states![current];if(f.state===current)delete f.state})}>删除状态</button>}</div>
      <p>初始：{frame.state||'默认'}。在交互中选择「切换页面状态」。</p>
    </section>}
    <section><strong>模拟数据 · JSON</strong>
      <DataField label="运行初值" data={simulationData(project)} save={data=>commit('修改模拟数据',p=>replaceSimulationData(p,data))} notify={notify}/>
      {flow&&<DataField label="流程覆盖" data={flow.data} save={data=>editFlow({data})} notify={notify}/>}
      <p>流程覆盖同名字段。页面初值写在 pages.画布ID 下，以 page.name 访问。操作示例：count += 1、cart += $item、page.name = $input。</p>
      {frame && element && ['bind','if','repeat'].map((key,i)=>{
        const attr=`data-ds-${key}`
        return <Field key={attr+element.id} label={['绑定字段','显示条件','列表字段'][i]} value={element.attrs[attr]||''} onSave={v=>commit('绑定模拟数据',p=>{
          const f=getFrame(p,frame.id)!;f.html=patchElement(f.html,element.id,{attrs:{[attr]:v||null}})
        })}/>
      })}
      <p>选择元素可配置绑定。文本支持 {'{{name}}'}；data-ds-bind 双向绑定输入框，data-ds-if 控制显示，data-ds-repeat 重复容器的子元素，行内用 {'{{item.name}}'}。</p>
    </section>
  </div>
}

export function Player(props:StudioProps & {onPresent?:()=>void}) {
  const root=useRef<HTMLDivElement>(null), latest=useRef(props), instance=useRef<ReturnType<typeof mount>|null>(null)
  const previous=useRef<Project|null>(null)
  latest.current=props
  useEffect(()=>{
    const {project,onPresent}=latest.current
    previous.current=project
    const player=mount(root.current!,snapshot(project,selected.get(project.id)),engine,bootstrap(),{
      exit:()=>latest.current.setMode('design'),select:id=>{
        if(!id) return
        selected.set(project.id,id)
        focusStart(latest.current,latest.current.project.flows.find(f=>f.id===id)?.start)
      },
      present:onPresent?()=>latest.current.onPresent?.():undefined})
    instance.current=player
    return ()=>{player.dispose();instance.current=null}
  },[props.project.id,!!props.onPresent])
  useEffect(()=>{
    if(previous.current!==props.project){previous.current=props.project;instance.current?.update(snapshot(props.project))}
  },[props.project])
  return <><style>{playerCSS}</style><div ref={root} style={{height:'100%',width:'100%',minHeight:0}}/></>
}
