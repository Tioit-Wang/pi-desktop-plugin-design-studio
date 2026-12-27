import {useRef,useState} from 'react'
import {Download,Upload,Plus} from 'lucide-react'
import {makeFrame,framesOf,type Project,type StudioProps,type Frame} from '../model'
import {templates,guides} from './templates'
import {pack,unpack,installed,instantiate,storageKey,limit,loadShelf,inventory,type Bundle} from './templates/packages'
import {metrics,platforms,styles,specimen,type Platform} from './styles/catalog'
import './styles/panel.css'
export { AssetsPanel } from './assets'

function Preview({html,device,title,size=214}:{html:string;device:Platform;title:string;size?:number}){
  const {width,height}=device
  return <div className="ds-mini" style={{height:size}}><iframe title={title} sandbox="" tabIndex={-1} srcDoc={html} style={{width,height,transform:`translate(-50%,-50%) scale(${Math.min((size-12)/height,286/width)})`}}/></div>
}
function add(props:StudioProps,frame:Frame){
  const {board,commit,select}=props
  frame.x=board.frames.reduce((x,f)=>Math.max(x,f.x+f.width+90),0)
  commit('添加 '+frame.name,p=>{p.boards.find(b=>b.id===board.id)!.frames.push(frame)})
  select({boardId:board.id,frameId:frame.id})
}
function download(b:Bundle){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(b)],{type:'application/json'}))
  a.download=b.id+'.ds-template.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function Description({bundle:b}:{bundle:Bundle}){
  const p=b.files['project.json']
  return <><b>{b.name} · v{b.release}</b><p><small>扩展 · {b.source} · {b.license}<br/>{framesOf(p).length} 张画布 · {p.links.length} 个交互 · {p.assets.length} 个素材<br/>本地副本 · 可编辑 HTML · 外部依赖未核验</small></p></>
}
export function TemplatesPanel(props:StudioProps & {onCreate:(project:Project)=>void}){
  const {project,commit,onCreate,notify}=props
  const [category,setCategory]=useState('项目'),[name,setName]=useState(project.name),[license,setLicense]=useState('仅限个人使用')
  const [pending,setPending]=useState<Bundle>(),[error,setError]=useState('')
  const [shelf,setShelf]=useState(()=>{try{return loadShelf(localStorage.getItem(storageKey))}catch{return []}})
  const picker=useRef<HTMLInputElement>(null)
  const previous=shelf.find(x=>x.id===pending?.id)
  function persist(change:(list:Bundle[])=>Bundle[]){
    try{
      const next=change(loadShelf(localStorage.getItem(storageKey)))
      localStorage.setItem(storageKey,JSON.stringify(next));setShelf(next);setPending(undefined);setError('');setCategory('我的');notify('本地模板库已更新')
    }catch(e){setError(String(e))}
  }
  async function read(file:File){
    setPending(undefined);setError('')
    try{if(file.size>limit)throw Error('模板超过 4 MB');setPending(unpack(await file.text()))}catch(e){setError(String(e))}
  }
  return <div className="ds-shelf" data-testid="templates-panel">
    <div className="ds-pinned"><select className="field" aria-label="模板分类" value={category} onChange={e=>{setCategory(e.target.value);e.currentTarget.closest('.ds-shelf')!.scrollTop=0}}>{['项目','页面','布局','AI 指引','我的','资源清单'].map(k=><option key={k}>{k}</option>)}</select></div>
    <div className="row" style={{marginBottom:12}}><button className="btn" onClick={()=>setCategory('我的')}><Plus size={16}/>保存为模板</button><button className="btn" onClick={()=>picker.current?.click()}><Upload size={16}/>导入模板</button>
    <input ref={picker} hidden type="file" aria-label="模板包" accept=".json" onChange={e=>{const file=e.target.files?.[0];if(file)void read(file);e.target.value=''}}/></div>
    {error&&<p role="alert" className="ds-error">{error}</p>}
    {pending&&<section className="ds-box"><p>{previous?`更新预览 · v${previous.release} → v${pending.release}`:'安装预览'}</p><Description bundle={pending}/><p>仅替换同编号模板，不修改已有项目。请核对来源。</p><div className="row"><button className="btn primary" onClick={()=>persist(list=>installed(list,pending))}>确认导入</button><button className="btn" onClick={()=>setPending(undefined)}>取消</button></div></section>}
    {category==='我的'&&<section className="ds-box stack"><b>保存当前项目快照</b><input className="field" value={name} aria-label="模板名称" onChange={e=>setName(e.target.value)}/><input className="field" value={license} aria-label="许可证" onChange={e=>setLicense(e.target.value)}/><small>含工程数据与素材，请确认有权保存和分享。仅存本机，每包最多 4 MB。</small><button className="btn primary" onClick={()=>persist(list=>installed(list,pack(project,name,license)))}>保存快照</button></section>}
    {(category==='我的'||category==='资源清单')&&shelf.map(b=><section key={b.id} className="ds-box"><Description bundle={b}/><div className="row"><button className="btn primary" onClick={()=>onCreate(instantiate(b))}>新建副本</button><button className="btn" onClick={()=>download(b)}><Download size={16}/>导出模板</button><button className="btn" onClick={()=>{if(confirm('移除本机模板？已有项目不受影响。'))persist(list=>list.filter(x=>x.id!==b.id))}}>移除</button></div></section>)}
    {category==='资源清单'&&inventory.map(r=><section key={r.id} className="ds-box"><b>{r.name} · {r.version}</b><p>{r.category} · 内置 · {r.offline?'离线':'需联网'}<br/>{r.coverage}</p><small>{r.source} · {r.license}</small></section>)}
    {category==='AI 指引'&&guides.map(g=><form key={g.id} className="ds-box stack" onSubmit={e=>{e.preventDefault();const text=String(new FormData(e.currentTarget).get('guide')).trim();if(text){commit('追加 AI 指引',p=>{p.design+=`\n\n## ${g.name}\n${text}`});notify('已写入设计规范，未调用模型')}}}><b>{g.name}</b><textarea name="guide" className="field" aria-label={g.name} defaultValue={g.text}/><button className="btn">追加到设计规范</button></form>)}
    {templates.filter(t=>t.category===category).map(t=><section className="ds-box" key={t.id}><Preview html={t.preview} title={t.name} device={t.platform}/><b>{t.name}</b><br/><small>{t.platform.name} · {t.platform.width} × {t.platform.height} · {t.style.name}</small><p>{t.guide}</p><div className="row"><button className="btn primary" data-testid={'create-'+t.id} onClick={()=>onCreate(t.create())}>从模板新建</button>{category!=='项目'&&<button className="btn" onClick={()=>add(props,t.create().boards[0].frames[0])}>添加到画板</button>}</div></section>)}
  </div>
}
export function StylesPanel(props:StudioProps){
  const {project,commit,notify}=props
  const [platform,setPlatform]=useState(project.platform),[style,setStyle]=useState(project.style)
  const p=platforms.find(v=>v.id===platform)??platforms[1],s=styles.find(v=>v.id===style)??styles[0]
  const html=specimen(p,s)
  return <div className="ds-shelf" data-testid="styles-panel">
    <section className="ds-box stack"><b>平台规范</b><select aria-label="平台预览" className="field" value={p.id} onChange={e=>setPlatform(e.target.value)}>{platforms.map(v=><option key={v.id} value={v.id}>{v.name} · {v.width} × {v.height}</option>)}</select>
    <small>{p.guide}<br/>建议安全区 ↑ {p.top} ↓ {p.bottom} · 操作高度 {p.touch} px<br/>Web 设计表达，不含原生系统控件。</small>
    <button className="btn" onClick={()=>{commit('应用平台规范',d=>{d.platform=p.id;Object.assign(d.tokens,metrics(p))});notify('已应用平台变量，未改动画布尺寸')}}>应用平台规范</button></section>
    <section className="ds-box stack"><b>视觉风格</b><div className="ds-choices">{styles.map(v=><button key={v.id} aria-pressed={s===v} onClick={()=>setStyle(v.id)}><i style={{background:v.tokens.primary}}/>{v.name}</button>)}</div>
    <Preview device={p} html={html} title={p.name+' · '+s.name} size={p.width>p.height?208:312}/>
    <small>预览不会修改项目。应用风格将覆盖同名变量，仅影响已绑定内容，可撤销。添加样板会沿用项目已有变量。</small>
    <details><summary>查看变量</summary>{Object.entries(s.tokens).map(([k,v])=><p key={k}>--{k}　{v}</p>)}</details>
    <div className="row"><button className="btn primary" onClick={()=>{commit('应用视觉风格',d=>{d.style=s.id;Object.assign(d.tokens,s.tokens)});notify('已应用 '+s.name)}}>应用风格</button><button className="btn" onClick={()=>add(props,makeFrame(s.name+' · '+p.name,html,p.width,p.height))}>添加样板</button><button className="btn" onClick={()=>{setPlatform(project.platform);setStyle(project.style)}}>重置预览</button></div>
    <small>当前项目：{project.platform??'默认平台'} / {project.style??'默认风格'}</small></section>
  </div>
}
