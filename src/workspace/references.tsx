import {useEffect,useRef,useState} from 'react'
import {AtSign, X} from 'lucide-react'
import type {StudioController} from './controller'
import {append,type Mark} from './session'
import {bridge,host} from './storage'

export function ReferenceMenu({controller:c}:{controller:StudioController}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [marks,setMarks]=useState<Record<string,Mark>>({}),[error,fail]=useState(''),[focus,setFocus]=useState('')
  const epoch=useRef(0)
  function open(role='') {
    const d=c.current;if(!d)return
    const id=++epoch.current
    setMarks({});fail('');setFocus(role==='reference'?'开发交付':role==='设计系统'?'设计规范':role)
    if(!dialog.current?.open)dialog.current?.showModal()
    if(!bridge){fail('请在 PI-Desktop 的会话工作面板中使用引用。');return}
    const {project,selection}=d
    void c.save().then(()=>host<Record<string,Mark>>('design.references',{projectId:project.id,selection,revision:project.revision,updatedAt:project.updatedAt,expected:project}))
      .then(rows=>{if(epoch.current===id)setMarks(rows)}).catch(e=>{if(epoch.current===id)fail(String(e))})
  }
  useEffect(()=>{
    const show=(e:Event)=>open((e as CustomEvent<string>).detail)
    window.addEventListener('ds:reference',show)
    return ()=>{epoch.current++;window.removeEventListener('ds:reference',show)}
  },[c])
  return <><button type="button" className="icon" title="引用到原生会话" aria-label="引用到原生会话" data-testid="reference" onClick={()=>open()}><AtSign size={16}/></button>
    <dialog ref={dialog} aria-label="引用到原生会话" style={{background:'var(--panel)',color:'var(--text)',width:'min(380px,94vw)',padding:18,border:'1px solid var(--border)',borderRadius:14,boxShadow:'var(--shadow)'}}>
      <div className="stack"><div className="row"><strong style={{flex:1}}>引用到原生会话</strong><button className="icon" title="关闭引用" onClick={()=>dialog.current?.close()}><X size={16}/></button></div>
        <small className="muted">仅追加到草稿，不会发送。修改权限仅对本次发送的对象和轮次有效。开发交付锁定当前版本，只读。</small>
        {Object.entries(marks).map(([role,mark])=><button key={role} className={role===focus?'btn primary':'btn'} style={{justifyContent:'start',overflow:'hidden',textOverflow:'ellipsis'}} data-testid={'reference-'+role} onClick={()=>{
          void append(mark).then(()=>{dialog.current?.close();c.notify('已追加到会话草稿')}).catch(error=>fail(
            String(error).includes('不支持会话引用')?'当前宿主不支持会话引用，请升级 PI-Desktop':'未确认追加，请检查会话、输入焦点及草稿后重试。'))
        }}>{mark.label}</button>)}
        {error?<div role="alert">{error}</div>:!Object.keys(marks).length&&<span>正在确认选区和会话…</span>}
      </div>
    </dialog></>
}
