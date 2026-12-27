import {useMemo,useState} from 'react'
import {ChevronRight,CodeXml,Eye,EyeOff,Link2,Link2Off,Lock,RotateCcw,Unlock} from 'lucide-react'
import {getFrame,type Frame,type Item,type Project,type StudioProps} from '../model'
import {inspectStyles,listElements,patchElement,patchRule,type ElementInfo,type ElementPatch} from '../document'
import {ancestors,container,isLocked,mixed,round,selectedRoots} from './logic'
import {Color,Field,Icon,Pick,Section} from './controls'
import {itemNames,layerName} from './Layers'
import {Appearance} from './Appearance'
import {Layout,Typography} from './Layout'

type Geometry=Pick<Frame,'x'|'y'|'width'|'height'>
function Rectangle({objects,change}:{objects:Geometry[];change:(v:Partial<Geometry>)=>void}) {
  const [ratio,lock]=useState(false)
  return <Section title="位置与尺寸" extra={<Icon title="锁定宽高比例" active={ratio} run={()=>lock(!ratio)}>{ratio?<Link2/>:<Link2Off/>}</Icon>}>
    <div className="de-grid">{(['x','y','width','height'] as const).map((key,i)=><Field key={key} label={['X 坐标','Y 坐标','宽度','高度'][i]} prefix={['X','Y','W','H'][i]} value={mixed(objects.map(o=>String(round(o[key]))))} unit="" min={i>1?1:undefined} required change={v=>{
      const other=key==='width'?'height':'width',o=objects[0]
      change({[key]:+v,...(ratio&&i>1?{[other]:Math.max(1,Math.round(o[other]*+v/o[key]))}:{})})
    }}/>)}</div>
  </Section>
}
function BoardFields({board,commit,select}:StudioProps) {
  const update=(key:'background'|'name',value:string)=>commit('修改画板',d=>{d.boards.find(b=>b.id===board.id)![key]=value})
  return <><Section title="画板"><Field label="画板名称" value={board.name} required change={v=>update('name',v)}/><Color label="画板背景" value={board.background||''} change={v=>update('background',v)}/></Section>
    <Section title={`画布 · ${board.frames.length}`}>{board.frames.map(f=><button key={f.id} className="de-list" onClick={()=>select({boardId:board.id,frameId:f.id})}><span>{f.name}</span><small>{Math.round(f.width)} × {Math.round(f.height)}</small><ChevronRight/></button>)}</Section></>
}
function ItemFields({p,a}:{p:StudioProps;a:Item}) {
  const update=(fields:Partial<Item>)=>p.commit(`修改${itemNames[a.kind]}`,d=>{Object.assign(d.boards.find(b=>b.id===p.board.id)!.items.find(i=>i.id===a.id)!,fields)})
  return <><Section title={itemNames[a.kind]} extra={<Icon title={a.locked?'解锁对象':'锁定对象'} run={()=>update({locked:!a.locked})}>{a.locked?<Lock/>:<Unlock/>}</Icon>}>
    <fieldset disabled={a.locked} className="de-body">
      {a.kind!=='image'?<Field multiline label="对象内容" value={a.text} change={text=>update({text})}/>:<Pick label="关联图片" value="" options={{'':'替换图片',...Object.fromEntries(p.project.assets.filter(x=>x.kind==='image').map(x=>[x.id,x.name]))}} change={id=>update({text:p.project.assets.find(x=>x.id===id)!.data})}/>}
      {a.kind!=='image'&&<Color label="对象颜色" value={a.color||''} change={color=>update({color})}/>}
      {a.kind==='section'&&<label><input type="checkbox" checked={!!a.collapsed} onChange={e=>update({collapsed:e.target.checked})}/> 折叠分区</label>}
      {['arrow','comment'].includes(a.kind)&&<Pick label="目标画布" value={a.targetId||''} options={{'':'未关联画布',...Object.fromEntries(p.board.frames.map(f=>[f.id,f.name]))}} change={v=>update({targetId:v||undefined})}/>}
    </fieldset>
  </Section><fieldset disabled={a.locked}><Rectangle objects={[a]} change={update}/></fieldset></>
}
function FrameFields({p,frame:f}:{p:StudioProps;frame:Frame}) {
  const frames=p.selection.frameIds?.length?p.board.frames.filter(a=>p.selection.frameIds!.includes(a.id)):[f]
  const multi=frames.length>1,locked=frames.some(a=>a.locked),hidden=frames.every(a=>a.hidden)
  const update=(fields:Partial<Frame>)=>p.commit('修改画布属性',d=>{for(const a of frames) Object.assign(getFrame(d,a.id)!,fields)})
  const sections=p.board.items.filter(x=>x.kind==='section')
  return <><Section title={multi?`已选 ${frames.length} 个画布`:'画布'} extra={<>
    <Icon title={hidden?'显示画布':'隐藏画布'} run={()=>update({hidden:!hidden})}>{hidden?<EyeOff/>:<Eye/>}</Icon>
    <Icon title={locked?'解锁画布':'锁定画布'} run={()=>update({locked:!locked})}>{locked?<Lock/>:<Unlock/>}</Icon></>}>
    {!multi&&<fieldset disabled={locked}><Field label="画布名称" value={f.name} required change={name=>update({name})}/></fieldset>}
    {!multi&&f.linkedTo&&<small>共享源文件 · {getFrame(p.project,f.linkedTo)?.name}</small>}
  </Section>
  <fieldset disabled={locked}>
    <Rectangle objects={frames} change={update}/>
    <Section title="视口">
      <Pick label="设备预设" value="" options={{'':'选择设备尺寸','390x844':'手机 · 390 × 844','430x932':'大屏手机 · 430 × 932','768x1024':'平板 · 768 × 1024','1440x900':'桌面 · 1440 × 900','1920x1080':'宽屏 · 1920 × 1080'}} change={v=>{const [width,height]=v.split('x').map(Number);update({width,height,autoHeight:false})}}/>
      <label><input type="checkbox" checked={frames.every(x=>!!x.autoHeight)} onChange={e=>update({autoHeight:e.target.checked})}/> 高度适应内容</label>
      {!!sections.length&&<Pick label="所属分区" value={f.sectionId||''} options={{'':'不属于分区',...Object.fromEntries(sections.map(x=>[x.id,x.text]))}} change={v=>update({sectionId:v||undefined})}/>}
    </Section>
  </fieldset></>
}
function inspect(html:string,id:string) {
  try {return inspectStyles(html,id)} catch {return undefined}
}
function ElementFields({p,frame:f,nodes,chosen}:{p:StudioProps;frame:Frame;nodes:ElementInfo[];chosen:ElementInfo[]}) {
  const [scope,setScope]=useState(''),[variable,setVar]=useState('color')
  const first=chosen[0],single=chosen.length===1,id=first.id,path=ancestors(nodes,id)
  const reason=chosen.find(n=>n.readOnlyReason)?.readOnlyReason
  const locked=f.locked||!!reason||chosen.some(n=>ancestors(nodes,n.id).some(isLocked))
  const info=useMemo(()=>chosen.map(n=>inspect(f.html,n.id)),[f.html,chosen.map(n=>n.id).join(',')])
  const parent=useMemo(()=>first.parentId?inspect(f.html,first.parentId)?.properties.display?.value:undefined,[first.parentId,f.html])
  const sources=info[0]?.properties||{},classes=(first.attrs.class||'').split(/\s+/).filter(c=>/^[a-zA-Z_][\w-]*$/.test(c))
  const rules=new Map<string,number>()
  for(const cls of classes) rules.set('.'+cls,nodes.filter(n=>n.attrs.class?.split(/\s+/).includes(cls)).length)
  for(const source of Object.values(sources)) if(source.selector!=='inline'&&!source.inherited) rules.set(source.selector,source.affected.length)
  rules.set(first.tag,nodes.filter(n=>n.tag===first.tag).length)
  const get=(key:string)=>mixed(chosen.map((n,i)=>info[i]?.properties[key]?.value??n.style[key]))
  const edit=(label:string,fn:(html:string)=>string)=>{
    if(locked) return p.notify('请先解锁图层')
    try {
      const html=fn(f.html)
      if(html!==f.html) p.commit(label,(d:Project)=>{const frame=getFrame(d,f.id)!;if(frame.html!==f.html) throw Error('画布已更改');frame.html=html})
    } catch(e){p.notify((e as Error).message)}
  }
  const local=(patch:ElementPatch)=>edit('编辑图层',html=>chosen.reduce((source,n)=>patchElement(source,n.id,patch),html))
  const patch=(style:Record<string,string|null>)=>{
    for(const [k,v] of Object.entries(style)) if(v!==null&&!CSS.supports(k,v)) return p.notify(`无效的 ${k} 值`)
    if(scope) edit(`修改共享规则 ${scope}`,html=>patchRule(html,scope,style));else local({style})
  }
  const attr=(k:string,label:string)=><Field key={k} label={label} prefix={label} value={first.attrs[k]||''} placeholder="—" change={v=>local({attrs:{[k]:v||null}})}/>
  const tokens={...p.project.tokens,...Object.fromEntries(Object.entries(sources).filter(([key])=>key.startsWith('--')).map(([key,s])=>[key.slice(2),s.value]))}
  const style={get,patch,tokens}
  const text=single&&!nodes.some(n=>n.parentId===id)&&(container(first)||first.tag==='textarea')?first.text:undefined
  const select=(elementId?:string)=>p.select({boardId:p.board.id,frameId:f.id,elementId})
  const bound=get(variable).match(/^var\(--([\w-]+)\)$/)?.[1]
  return <>
    <div className="de-crumbs"><button onClick={()=>select()}>{f.name}</button>{path.map(n=><button key={n.id} title={layerName(n)} onClick={()=>select(n.id)}><ChevronRight/><span>{layerName(n)}</span></button>)}</div>
    {locked&&<div className="de-message"><Lock/>{reason||'已锁定 · 请在图层中解锁'}</div>}
    <fieldset disabled={locked}>
      <Section title={single?`<${first.tag}>`:`已选 ${chosen.length} 个图层`} extra={<Icon title="定位到源码" run={()=>p.setMode('source')}><CodeXml/></Icon>}>
        {single&&<><Field label="图层名称" value={layerName(first)} change={v=>local({attrs:{'data-ds-name':v||null}})}/>
          <Pick label="样式作用域" value={scope} options={{'':'局部 · 仅当前元素',...Object.fromEntries([...rules].map(([selector,count])=>[selector,`共享 ${selector} · ${count} 处`]))}} change={setScope}/>
          {scope&&<small className="de-message">共享样式影响 {rules.get(scope)} 处，行内覆盖优先。内容和属性仍为局部。</small>}
          {first.tag==='img'&&<>{attr('alt','替代文本')}<Pick label="图片适应" value={get('object-fit')} options={{'':'图片适应',cover:'裁剪填充',contain:'完整显示',fill:'拉伸',none:'原始大小'}} change={v=>patch({'object-fit':v||null})}/></>}
          {first.tag==='a'&&attr('href','链接')}
          {first.tag==='input'&&<>{attr('placeholder','占位文字')}{attr('value','初始值')}<Pick label="输入类型" value={first.attrs.type||'text'} options={{text:'文本',email:'邮箱',password:'密码',number:'数字',checkbox:'复选框'}} change={type=>local({attrs:{type}})}/></>}
        </>}
      </Section>
      <Layout {...style} parent={parent} canContain={chosen.every(container)}/>
      <Typography {...style} fonts={p.project.assets.filter(a=>a.kind==='font').map(a=>a.name)} text={text} write={v=>local({text:v})}/>
      <Appearance {...style}/>
      <Section title="变量与来源" closed>
        <Pick label="绑定属性" value={variable} options={{color:'文字颜色','background-color':'填充颜色','border-color':'描边颜色','font-size':'字号','font-family':'字体','border-radius':'圆角',width:'宽度',height:'高度',padding:'内边距',gap:'间距','box-shadow':'阴影'}} change={setVar}/>
        <Pick label="设计变量" value={bound||''} options={{'':bound?'解除绑定':'选择设计变量',...Object.fromEntries(Object.entries(tokens).filter(([,v])=>CSS.supports(variable,v)).map(([k,v])=>[k,`${k} · ${v}`]))}} change={v=>patch({[variable]:v?`var(--${v})`:tokens[bound!]||null})}/>
        {single&&Object.entries(sources).map(([name,s])=><div key={name} className="de-origin"><span title={`${name}: ${s.value}`}>{name} · {s.value}</span><small>{s.inherited?'继承 · ':''}{s.selector==='inline'?'行内':s.selector}{s.important?' !important':''}</small>{s.selector==='inline'&&!s.inherited&&<Icon title={`移除局部 ${name}`} run={()=>local({style:{[name]:null}})}><RotateCcw/></Icon>}</div>)}
        {!!info[0]?.unresolved.length&&<small>动态和条件规则请在运行预览中确认。</small>}
      </Section>
      {single&&<Section title="HTML 属性" closed>{attr('class','类名')}{attr('id','ID')}{attr('title','提示')}{attr('aria-label','无障碍名称')}{attr('role','角色')}</Section>}
    </fieldset>
  </>
}
export function Inspector(p:StudioProps) {
  const {selection:s,board}=p,frame=board.frames.find(f=>f.id===s.frameId),item=board.items.find(a=>a.id===s.itemId)
  const nodes=useMemo(()=>frame&&s.elementId?listElements(frame.html):[],[frame?.html,!!s.elementId])
  const chosen=selectedRoots(nodes,s.elementIds?.length?s.elementIds:s.elementId?[s.elementId]:[]) as ElementInfo[]
  return <div className="de-root de-inspector" data-testid="editor-inspector" key={`${board.id}:${item?.id}:${frame?.id}:${chosen.map(n=>n.id).join()}`}>
    {item?<ItemFields p={p} a={item}/>:!frame?<BoardFields {...p}/>:chosen.length?<ElementFields p={p} frame={frame} nodes={nodes} chosen={chosen}/>:<FrameFields p={p} frame={frame}/>}
  </div>
}
