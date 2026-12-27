import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ChevronDown, ChevronRight, Diamond} from 'lucide-react'
import {clamp,hexColor,quantity,round} from './logic'

export function Icon({title,children,run,disabled,active}:{title:string;children:ReactNode;run:()=>void;disabled?:boolean;active?:boolean}) {
  return <button type="button" className="de-icon" title={title} aria-label={title} aria-pressed={active} disabled={disabled} onClick={run}>{children}</button>
}
export function Section({title,children,extra,closed=false}:{title:string;children:ReactNode;extra?:ReactNode;closed?:boolean}) {
  const [open,toggle]=useState(!closed)
  return <section className="de-section"><header><button className="de-title" aria-expanded={open} onClick={()=>toggle(!open)}>{open?<ChevronDown/>:<ChevronRight/>}{title}</button>{extra}</header>{open && <div className="de-body">{children}</div>}</section>
}
export function Pick({label,value,options,change}:{label:string;value:string;options:Record<string,string>;change:(v:string)=>void}) {
  return <select aria-label={label} title={label} className="de-pick" value={value} onChange={e=>change(e.target.value)}>
    {!Object.hasOwn(options,value)&&<option value={value} disabled>{value||label}</option>}
    {Object.entries(options).map(([k,name])=><option key={k} value={k}>{name}</option>)}
  </select>
}
export function Segments({label,value,options,change}:{label:string;value:string;options:Record<string,ReactNode>;change:(v:string)=>void}) {
  return <div className="de-segments" role="group" aria-label={label}>{Object.entries(options).map(([v,text])=><button key={v} type="button" title={typeof text==='string'?text:v} aria-pressed={value===v} onClick={()=>change(v)}>{text}</button>)}</div>
}
type FieldProps={label:string;prefix?:ReactNode;value?:string|number;placeholder?:string;change:(v:string)=>void;multiline?:boolean;unit?:string;min?:number;max?:number;step?:number;css?:string;choices?:string[];required?:boolean}
export function Field({label,prefix,value='',placeholder,change,multiline,unit,min,max,step=1,css,choices,required}:FieldProps) {
  const dragging=useRef<{x:number;start:number;last:string}|undefined>(undefined),skip=useRef(false)
  const [draft,set]=useState(String(value)),[error,warn]=useState('')
  useEffect(()=>{set(String(value));warn('')},[value])
  const commit=(raw:string)=>{
    if(raw===String(value)) {warn('');return}
    try {
      let v=multiline?raw:raw.trim()
      if(required && !v) throw Error('内容不能为空')
      const keyword=css&&/^(auto|normal|inherit|initial|unset|none|fit-content|max-content|min-content|(?:var|calc|min|max|clamp)\(.+\))$/.test(v)
      if(v && unit!==undefined && !keyword) v=quantity(v,unit,min,max)
      if(v && css && !CSS.supports(css,v)) throw Error('无效的 CSS 值')
      change(v);set(v);warn('')
    } catch(e){warn((e as Error).message);set(String(value))}
  }
  const formatted=(base:number,amount:number)=>`${round(clamp(base+amount*step,min,max))}${String(value).match(/^-?[\d.]+([a-z]+|%)$/)?.[1]??unit??''}`
  const common={value:draft,'aria-label':label,'aria-invalid':!!error,placeholder:placeholder||label,
    onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{set(e.target.value);warn('')},
    onKeyDown:(e:React.KeyboardEvent<HTMLInputElement|HTMLTextAreaElement>)=>{
      if(e.nativeEvent.isComposing) return
      if(e.key==='Escape') {e.stopPropagation();skip.current=true;set(String(value));warn('');e.currentTarget.blur()}
      if(e.key==='Enter'&&(!multiline||e.ctrlKey||e.metaKey)) {e.preventDefault();e.currentTarget.blur()}
      if(unit!==undefined && ['ArrowUp','ArrowDown'].includes(e.key)) {e.preventDefault();set(formatted(parseFloat(draft)||0,(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:e.altKey?.1:1)))}
    },onBlur:()=>{if(!skip.current) commit(draft);skip.current=false}}
  const list=choices?`de-list-${css||label}`:undefined
  return <div className="de-field" title={error||label} data-error={error||undefined}>
    {prefix!==undefined && (unit===undefined?<span>{prefix}</span>:<span className="de-scrub" aria-label={`拖动${label}`} title={`${label} · 左右拖动，Shift ×10，Alt ×0.1`}
      onPointerDown={e=>{if(e.button!==0||e.currentTarget.closest('fieldset:disabled')) return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);dragging.current={x:e.clientX,start:parseFloat(String(value))||0,last:String(value)}}}
      onPointerMove={e=>{const d=dragging.current;if(!d) return;d.last=formatted(d.start,(e.clientX-d.x)*(e.shiftKey?10:e.altKey?.1:1));set(d.last)}}
      onPointerUp={()=>{if(dragging.current) commit(dragging.current.last);dragging.current=undefined}}
      onPointerCancel={()=>{dragging.current=undefined;set(String(value))}}>{prefix}</span>)}
    {multiline?<textarea rows={2} {...common}/>:<input type="text" autoComplete="off" list={list} {...common}/>}
    {choices && <datalist id={list}>{choices.map(c=><option value={c} key={c}/>)}</datalist>}
    {error&&<small role="alert">{error}</small>}
  </div>
}
export function Color({label,value,change,tokens={},alpha=true}:{label:string;value:string;change:(v:string)=>void;tokens?:Record<string,string>;alpha?:boolean}) {
  const key=value.match(/^var\(--([\w-]+)\)$/)?.[1],hex=hexColor(key?tokens[key]||'':value)
  const opacity=hex.length===9?Math.round(parseInt(hex.slice(7),16)/2.55):100
  return <div className="de-line de-color">
    <label className="de-swatch" title={`${label}取色`}><span style={{backgroundColor:hex||'transparent'}}/><input aria-label={`${label}取色`} type="color" value={hex.slice(0,7)||'#000000'} onChange={e=>change(e.target.value+hex.slice(7))}/></label>
    <Field label={label} css="color" value={value} change={change}/>
    {alpha&&hex&&!key&&<div className="de-alpha"><Field label={label+'透明度'} value={opacity+'%'} unit="%" min={0} max={100} required change={v=>change(hex.slice(0,7)+(parseFloat(v)===100?'':Math.round(parseFloat(v)*255/100).toString(16).padStart(2,'0')))}/></div>}
    {Object.keys(tokens).length>0&&<label title="绑定变量" className="de-token"><Diamond/><select aria-label={`${label}变量`} value={key||''} onChange={e=>change(e.target.value?`var(--${e.target.value})`:hex)}><option value="">{key?'解除绑定':'绑定变量'}</option>{Object.entries(tokens).filter(([,v])=>CSS.supports('color',v)).map(([k,v])=><option value={k} key={k}>{k} · {v}</option>)}</select></label>}
  </div>
}
