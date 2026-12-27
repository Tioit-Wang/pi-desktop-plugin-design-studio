import {useState} from 'react'
import {AlignCenter,AlignJustify,AlignLeft,AlignRight,Italic,Link2,Link2Off,Strikethrough,Underline} from 'lucide-react'
import type {StyleEditor} from './Appearance'
import {Field,Icon,Color,Pick,Section,Segments} from './controls'
import {layout,round} from './logic'

const align={'flex-start':'起点',center:'居中','flex-end':'终点',stretch:'拉伸',baseline:'基线'}
export function Layout({get,patch,parent,canContain}:StyleEditor & {parent?:string;canContain:boolean}) {
  const [ratio,lock]=useState(false),[edges,expand]=useState(false)
  const mode=get('display').replace('inline-',''),auto=mode==='flex'||mode==='grid'
  const change=(k:string,v:string)=>{
    const updates:Record<string,string|null>={[k]:v||null}
    if(['left','top','right','bottom'].includes(k)&&v&&(!get('position')||get('position')==='static')) updates.position='relative'
    if(ratio&&['width','height'].includes(k)&&v){
      const other=k==='width'?'height':'width'
      if([get(k),get(other),v].every(x=>/^\d+(?:\.\d+)?px$/.test(x))&&parseFloat(get(k))) updates[other]=`${round(parseFloat(get(other))*parseFloat(v)/parseFloat(get(k)))}px`
    }
    patch(updates)
  }
  const num=(prop:string,label:string,prefix=label,min?:number,unit='px')=><Field key={prop} label={label} value={get(prop)} prefix={prefix} unit={unit} min={min} css={prop} placeholder="—" change={v=>change(prop,v)}/>
  const pick=(prop:string,label:string,options:Record<string,string>)=><Pick label={label} value={get(prop)} options={{'':label,...options}} change={v=>change(prop,v)}/>
  const span=(k:string,label:string)=><Field label={label} prefix={label} value={get(k).replace(/^span /,'')} unit="" min={1} placeholder="1" change={v=>change(k,v?'span '+Math.floor(+v):'')}/>
  return <>
    <Section title="位置与尺寸" extra={<Icon title="锁定宽高比例" active={ratio} run={()=>lock(!ratio)}>{ratio?<Link2/>:<Link2Off/>}</Icon>}>
      <div className="de-grid">
        {num('left','水平位置','X')}{num('top','垂直位置','Y')}
        {num('width','元素宽度','W',0)}{num('height','元素高度','H',0)}
        {num('rotate','旋转','旋转',undefined,'deg')}{num('z-index','层级','层级',undefined,'')}
        {pick('position','定位方式',{static:'常规',relative:'相对定位',absolute:'绝对定位',fixed:'固定定位',sticky:'吸附定位'})}
        {pick('overflow','溢出',{visible:'显示溢出',hidden:'裁剪内容',auto:'自动滚动',scroll:'始终滚动'})}
      </div>
      {['absolute','fixed','sticky'].includes(get('position'))&&<div className="de-grid">{num('right','右侧约束','右')}{num('bottom','底部约束','下')}</div>}
      <details className="de-details"><summary>尺寸约束</summary><div className="de-grid">{num('min-width','最小宽','最小宽',0)}{num('max-width','最大宽','最大宽',0)}{num('min-height','最小高','最小高',0)}{num('max-height','最大高','最大高',0)}</div></details>
      {parent?.includes('flex')&&<><div className="de-grid">{num('flex-grow','增长','增长',0,'')}{num('flex-shrink','收缩','收缩',0,'')}{num('flex-basis','基准','基准',0)}{num('order','排序','排序',undefined,'')}</div>
        <button className="de-action" onClick={()=>patch({flex:'1 1 0%', 'min-width':'0'})}>等比分配剩余空间</button></>}
      {parent?.includes('grid')&&<div className="de-grid">{span('grid-column','跨列')}{span('grid-row','跨行')}</div>}
      {parent&&/flex|grid/.test(parent)&&pick('align-self','自身对齐',{auto:'自动',...align})}
    </Section>
    <Section title="布局与间距">
      {canContain&&<Segments label="布局模式" value={auto?mode:'free'} options={{free:'自由',flex:'Flex',grid:'Grid'}} change={v=>patch(layout(v))}/>}
      {mode==='flex'&&<div className="de-grid">{pick('flex-direction','方向',{row:'横向',column:'纵向','row-reverse':'横向反转','column-reverse':'纵向反转'})}{pick('flex-wrap','换行',{nowrap:'不换行',wrap:'自动换行','wrap-reverse':'反向换行'})}</div>}
      {mode==='grid'&&<>{(['columns','rows'] as const).map((k,i)=>{const prop='grid-template-'+k;return <Field key={k} label={i?'网格行':'网格列'} value={get(prop)} prefix={i?'行':'列'} placeholder="1fr 1fr" css={prop} change={v=>change(prop,v)}/>})}</>}
      {auto&&<div className="de-grid">
        {pick('justify-content','主轴',{...align,'space-between':'两端对齐','space-around':'环绕分布','space-evenly':'平均分布'})}{pick('align-items','交叉轴',align)}
        {num('column-gap','列间距','列距',0)}{num('row-gap','行间距','行距',0)}
      </div>}
      <div className="de-grid">{num('padding','内边距','内边距',0)}{num('margin','外边距')}</div>
      <button className="de-caption" aria-expanded={edges} onClick={()=>expand(!edges)}>{edges?'收起':'分别设置'}四边间距</button>
      {edges&&['padding','margin'].map(k=><div className="de-grid" key={k}>{['top','right','bottom','left'].map((d,i)=>num(`${k}-${d}`,(k==='padding'?'内':'外')+['上','右','下','左'][i],undefined,k==='padding'?0:undefined))}</div>)}
    </Section>
  </>
}
export function Typography({get,patch,tokens,text,write,fonts}:StyleEditor & {text?:string;write:(v:string)=>void;fonts:string[]}) {
  const field=(prop:string,label:string,min?:number)=><Field label={label} prefix={label} value={get(prop)} css={prop} unit="px" placeholder="—" min={min} change={v=>patch({[prop]:v||null})}/>
  return <Section title="文本" closed={text===undefined}>
    {text!==undefined&&<Field label="文本内容" value={text} multiline change={write}/>}
    <Field label="字体" prefix="字体" placeholder="继承" value={get('font-family')} css="font-family" choices={[...fonts,'Inter','Arial','Microsoft YaHei','PingFang SC','Noto Sans SC','serif','monospace','system-ui']} change={v=>patch({'font-family':v||null})}/>
    <div className="de-grid">{field('font-size','字号',0)}
      <Pick label="字重" value={get('font-weight')} options={{'':'字重',100:'极细 100',200:'纤细 200',300:'细体 300',400:'常规 400',500:'中等 500',600:'半粗 600',700:'粗体 700',800:'特粗 800',900:'黑体 900'}} change={v=>patch({'font-weight':v||null})}/>
      {field('line-height','行高',0)}{field('letter-spacing','字距')}
    </div>
    <div className="de-line">
      <Segments label="文本对齐" value={get('text-align')} options={{left:<AlignLeft/>,center:<AlignCenter/>,right:<AlignRight/>,justify:<AlignJustify/>}} change={v=>patch({'text-align':v})}/>
      <Icon title="斜体" active={get('font-style')==='italic'} run={()=>patch({'font-style':get('font-style')==='italic'?'normal':'italic'})}><Italic/></Icon>
      {['underline','line-through'].map((v,i)=><Icon key={v} title={i?'删除线':'下划线'} active={get('text-decoration')===v} run={()=>patch({'text-decoration':get('text-decoration')===v?'none':v})}>{i?<Strikethrough/>:<Underline/>}</Icon>)}
    </div>
    <Color label="文字颜色" tokens={tokens} value={get('color')} change={v=>patch({color:v||null})}/>
    <div className="de-grid"><Pick label="文本换行" value={get('white-space')} options={{'':'换行方式',normal:'自然换行',nowrap:'单行','pre-wrap':'保留换行',pre:'保留空白'}} change={v=>patch({'white-space':v||null})}/>
      <Pick label="文本溢出" value={get('text-overflow')} options={{'':'文本溢出',clip:'裁剪',ellipsis:'省略号'}} change={v=>patch({'text-overflow':v||null,...(v==='ellipsis'?{overflow:'hidden','white-space':'nowrap'}:{})})}/></div>
  </Section>
}
