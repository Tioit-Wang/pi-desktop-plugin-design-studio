import {useState} from 'react'
import {Scan as CornersIcon,Copy,Plus,Minus,RotateCcw} from 'lucide-react'
import {Color,Field,Icon,Pick,Section,Segments} from './controls'
import {clamp,defaultGradient,gradient,gradientCSS,hexColor,shadowCSS,shadowParts,splitCSS,type Gradient} from './logic'

export type StyleEditor={get:(k:string)=>string;patch:(s:Record<string,string|null>)=>void;tokens:Record<string,string>}
function Ramp({g,write,tokens}:{g:Gradient;write:(g:Gradient)=>void;tokens:Record<string,string>}) {
  const [moving,move]=useState<{i:number;at:number}>()
  const stops=g.stops.map((s,i)=>i===moving?.i?{...s,at:moving.at}:s)
  const safe=stops.map(s=>({...s,at:clamp(s.at,0,100),color:hexColor(s.color)||hexColor(tokens[s.color.slice(6,-1)]||'')||'#999999'}))
  const change=(i:number,s:Partial<Gradient['stops'][number]>)=>write({...g,stops:stops.map((x,j)=>i===j?{...x,...s}:x)})
  return <>
    <div className="de-line">
      {g.kind==='linear'&&<Field label="渐变角度" prefix="角度" value={g.angle+'deg'} unit="deg" required change={v=>write({...g,angle:parseFloat(v)})}/>}
      <Icon title="反转渐变" run={()=>write({...g,stops:stops.map(s=>({...s,at:100-s.at}))})}><RotateCcw/></Icon>
      <Icon title="添加色标" run={()=>write({...g,stops:[...stops,{color:'#ffffff',at:50}]})}><Plus/></Icon>
    </div>
    <div className="de-ramp" style={{backgroundImage:gradientCSS({kind:'linear',angle:90,stops:safe})}}>
      {safe.map((s,i)=><button key={i} aria-label={`拖动色标 ${i+1}`} title={`位置 ${s.at}%`} style={{left:s.at+'%',backgroundColor:s.color}}
        onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move({i,at:s.at})}}
        onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){const r=e.currentTarget.parentElement!.getBoundingClientRect();move({i,at:clamp(Math.round(100*(e.clientX-r.left)/r.width),0,100)})}}}
        onPointerCancel={()=>move(undefined)} onPointerUp={()=>{if(moving) change(i,{at:moving.at});move(undefined)}}/>) }
    </div>
    {stops.map((s,i)=><div key={i} className="de-line de-stop">
      <Color alpha={false} tokens={tokens} label={`色标 ${i+1}`} value={s.color} change={color=>change(i,{color})}/>
      <Field label={`色标位置 ${i+1}`} value={s.at+'%'} unit="%" min={0} max={100} required change={v=>change(i,{at:parseFloat(v)})}/>
      <Icon title="删除色标" disabled={stops.length<3} run={()=>write({...g,stops:stops.filter((_,j)=>i!==j)})}><Minus/></Icon>
    </div>)}
  </>
}
export function Appearance({get,patch,tokens}:StyleEditor) {
  const [corners,split]=useState(false)
  const bg=get('background-image')||get('background'),g=gradient(bg),solid=get('background-color')||(!g&&CSS.supports('color',bg)?bg:'')
  const write=(value:Gradient)=>patch({'background-image':gradientCSS(value)})
  const shadows=get('box-shadow'),layers=['','none','混合'].includes(shadows)?[]:splitCSS(shadows)
  const setLayers=(s:string[])=>patch({'box-shadow':s.join(', ')||null})
  const field=(prop:string,label:string,unit='px',min=0,max?:number,step=1)=><Field key={prop} label={label} prefix={label} css={prop} value={get(prop)} unit={unit} min={min} max={max} step={step} placeholder="—" change={v=>patch({[prop]:v||null})}/>
  const radii=['top-left','top-right','bottom-left','bottom-right'].map(s=>'border-'+s+'-radius')
  return <>
    <Section title="外观">
      <div className="de-line">{field('opacity','不透明度','',0,1,.01)}<Pick label="混合模式" value={get('mix-blend-mode')||'normal'} options={{normal:'正常',multiply:'正片叠底',screen:'滤色',overlay:'叠加',darken:'变暗',lighten:'变亮',difference:'差值'}} change={v=>patch({'mix-blend-mode':v})}/></div>
      <div className="de-line"><Field label="圆角" prefix="圆角" placeholder="0" unit="px" min={0} css="border-radius" value={get('border-radius')} change={v=>patch({...Object.fromEntries(radii.map(k=>[k,null])),'border-radius':v||null})}/><Icon title="独立圆角" active={corners} run={()=>split(!corners)}><CornersIcon/></Icon></div>
      {corners&&<div className="de-grid">{radii.map((k,i)=>field(k,['左上','右上','左下','右下'][i]))}</div>}
    </Section>
    <Section title="填充" extra={<Icon title="移除填充" run={()=>patch({background:null,'background-image':null,'background-color':null})}><Minus/></Icon>}>
      <Segments label="填充类型" value={g?.kind||'solid'} options={{solid:'纯色',linear:'线性渐变',radial:'径向渐变'}} change={kind=>kind==='solid'?patch({'background-image':'none','background-color':solid||g?.stops[0].color||'#ffffff'}):write({...g||defaultGradient(),kind:kind as Gradient['kind']})}/>
      {g?<Ramp g={g} write={write} tokens={tokens}/>:<Color label="填充颜色" tokens={tokens} value={solid} change={v=>patch({'background-color':v||null})}/>}
      <Pick label="材质" value="" options={{'':'材质预设',glass:'磨砂玻璃',paper:'纸张',clear:'移除材质'}} change={v=>patch(v==='glass'?{'backdrop-filter':'blur(18px)','background-color':'#ffffff66','background-image':'none'}:v==='paper'?{'backdrop-filter':null,'background-color':'#faf8f4','background-image':'radial-gradient(circle, #00000009 1px, transparent 1px)','background-size':'4px 4px'}:{'backdrop-filter':null,'background-image':null,'background-size':null,'background-color':null})}/>
    </Section>
    <Section title="描边" extra={<Icon title="添加描边" run={()=>patch({'border-style':'solid','border-width':'1px','border-color':'#9ca3af'})}><Plus/></Icon>}>
      <div className="de-line">{field('border-width','粗细')}<Pick label="描边样式" value={get('border-style')} options={{'':'默认',none:'无',solid:'实线',dashed:'虚线',dotted:'点线',double:'双线'}} change={v=>patch({'border-style':v||null})}/></div>
      <Color label="描边颜色" value={get('border-color')} tokens={tokens} change={v=>patch({'border-color':v||null})}/>
    </Section>
    <Section title="效果" extra={<Icon title="添加阴影" run={()=>setLayers([...layers,'0px 4px 12px 0px #00000026'])}><Plus/></Icon>}>
      {layers.map((raw,i)=>{
        const s=shadowParts(raw),set=(v:Partial<typeof s>)=>setLayers(layers.map((x,j)=>i===j?shadowCSS({...s,...v}):x))
        return <div className="de-shadow" key={i}>
          <div className="de-line"><Pick label={`阴影类型 ${i+1}`} value={s.inset?'in':'out'} options={{out:'外阴影',in:'内阴影'}} change={v=>set({inset:v==='in'})}/>
          <Icon title="复制阴影" run={()=>setLayers([...layers,raw])}><Copy/></Icon><Icon title="移除阴影" run={()=>setLayers(layers.filter((_,j)=>i!==j))}><Minus/></Icon></div>
          <div className="de-grid">{(['x','y','blur','spread'] as const).map((k,j)=><Field key={k} label={`阴影${['水平','垂直','模糊','扩展'][j]} ${i+1}`} prefix={['X','Y','模糊','扩展'][j]} value={s[k]} unit="px" min={k==='blur'?0:undefined} required change={v=>set({[k]:v})}/>)}</div>
          <Color label={`阴影颜色 ${i+1}`} tokens={tokens} value={s.color} change={color=>set({color})}/>
        </div>
      })}
      <Field label="滤镜" value={get('filter')} css="filter" prefix="滤镜" placeholder="blur(4px)" change={v=>patch({filter:v||null})}/>
      <Field label="背景滤镜" value={get('backdrop-filter')} css="backdrop-filter" prefix="背景" placeholder="blur(12px)" change={v=>patch({'backdrop-filter':v||null})}/>
    </Section>
  </>
}
