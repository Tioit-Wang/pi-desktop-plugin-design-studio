import {useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode} from 'react'
import {Archive, ArrowRight, Clock3, Copy, FilePlus2, Folder, FolderOpen, Heart, LayoutGrid, List, MoreHorizontal, PanelsTopLeft, Pencil, Plus, RotateCcw, Search, Shapes, SunMoon, Trash2, Upload, X} from 'lucide-react'
import {framesOf, type Frame, type Project} from '../../model'
import {templates} from '../../resources/templates'
import {safeDocument} from '../../runtime/html'
import {starterInfo} from '../../demos/catalog'
import {blankProject, copyProject, nameError, preferences, selectProjects, type Destination, type Page, type Preferences, type Sort} from './projects'
import './home.css'

type Props = {
  projects:Project[]; open:(id:string)=>void; create:(project:Project,destination?:Destination)=>void
  pick:()=>void; importFile:()=>void; rename:(id:string,name:string)=>void
  archive:(id:string,archived:boolean)=>void; forget:(id:string)=>void
  notify:(text:string)=>void; theme:()=>void
}
type Template = typeof templates[number]
type Modal = {kind:'create', template?:Template} | {kind:'rename',project:Project} | {kind:'actions'|'forget'|'trash',project:Project}
const navigation = [
  ['recent','最近项目',Clock3], ['projects','我的项目',Folder], ['favorites','收藏',Heart],
  ['archive','回收站',Trash2], ['templates','模板中心',PanelsTopLeft]
] as const
const key = 'ds.home.v1'
const categories = Array.from(new Set(templates.map(t=>t.category)))
const date = new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})

type Starter = NonNullable<ReturnType<typeof starterInfo>>

function Screen({frame,tokens,style}:{frame:Frame;tokens:Record<string,string>;style:CSSProperties}) {
  const html = useMemo(()=>safeDocument(frame.html,tokens,false),[frame.html,tokens])
  return <iframe loading="lazy" sandbox="" tabIndex={-1} title="封面" srcDoc={html} style={style}/>
}

function Cover({project,starter}:{project:Project;starter?:Starter}) {
  const frames = framesOf(project).filter(f=>!f.hidden)
  const first = frames[0]
  const phone = !!first && first.width < first.height
  const screens = starter && phone ? frames.filter(f=>f.width < f.height).slice(0,3) : []
  const multi = screens.length > 1
  const ref = useRef<HTMLSpanElement>(null)
  const [box,setBox] = useState({width:0,height:0})
  useEffect(()=>{
    const observer = new ResizeObserver(([entry])=>{
      const {width,height} = entry.contentRect
      setBox(prev => Math.abs(prev.width-width)<.5 && Math.abs(prev.height-height)<.5 ? prev : {width,height})
    })
    observer.observe(ref.current!)
    return ()=>observer.disconnect()
  },[])
  let content: ReactNode = <Shapes size={28}/>
  let gap: number | undefined
  if (first && box.width > 0 && box.height > 0) {
    if (multi) {
      gap = Math.max(4, box.width*.032)
      const total = screens.reduce((sum,f)=>sum+f.width,0)
      const scale = Math.min((box.width*.88-gap*(screens.length-1))/total, box.height*.84/Math.max(...screens.map(f=>f.height)))
      content = screens.map(f=>{const width = f.width*scale;return <span className="dsh-shot" key={f.id} style={{width,height:f.height*scale,borderRadius:Math.min(10,Math.max(4,width*.1))}}>
        <Screen frame={f} tokens={project.tokens} style={{width:f.width,height:f.height,transform:`scale(${scale})`}}/>
      </span>})
    } else if (starter && phone) {
      const scale = Math.min(box.width*.56/first.width, box.height*.84/first.height)
      content = <Screen frame={first} tokens={project.tokens} style={{width:first.width,height:first.height,top:(box.height-first.height*scale)/2,transform:`translateX(-50%) scale(${scale})`}}/>
    } else if (starter) {
      const scale = Math.min(box.width*.94/first.width, box.height*.88/first.height)
      content = <Screen frame={first} tokens={project.tokens} style={{width:first.width,height:first.height,top:(box.height-first.height*scale)/2,transform:`translateX(-50%) scale(${scale})`}}/>
    } else {
      const scale = box.width*(phone ? .54 : .9)/first.width
      content = <Screen frame={first} tokens={project.tokens} style={{width:first.width,height:first.height,transform:`translateX(-50%) scale(${scale})`}}/>
    }
  }
  return <span className={`dsh-cover${starter ? ' dsh-framed' : ''}${multi ? ' dsh-phones' : ''}`} ref={ref} aria-hidden="true" style={gap ? {gap:`${gap}px`} : undefined}>
    {content}
  </span>
}
function TemplateCard({template,start}:{template:Template;start:()=>void}) {
  const [project] = useState(()=>template.create())
  return <button className="dsh-card dsh-template" onClick={start}>
    <Cover project={project}/><span className="dsh-meta"><strong>{template.name}</strong><small>{template.category}</small></span><Plus/>
  </button>
}

function Dialog({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector('input')?.select()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className="dsh-dialog" aria-label={title} onCancel={close}>
    <div className="dsh-line"><h2>{title}</h2><button className="icon" aria-label="关闭" onClick={close}><X/></button></div>
    {children}
  </dialog>
}

function ProjectForm({initial,close,submit}:{initial:Extract<Modal,{kind:'create'}>|{kind:'rename';project:Project};close:()=>void;submit:(project:Project,destination:Destination)=>void}) {
  const rename = initial.kind==='rename'
  const [name,setName] = useState(rename ? initial.project.name : initial.template?.name ?? '')
  const [destination,setDestination] = useState<Destination>('local')
  const [template,setTemplate] = useState(rename ? undefined : initial.template)
  const [size,setSize] = useState('390×844')
  const [touched,setTouched] = useState(false)
  const error = nameError(name)
  const [palette,setPalette] = useState('')
  const tokens = useMemo(()=>templates.find(t=>t.id===palette)?.create().tokens,[palette])
  const preview = useMemo(()=>{
    const p = template?.create()
    return p && tokens ? {...p,tokens:{...p.tokens,...tokens}} : p
  },[template,tokens])
  return <Dialog title={rename?'重命名项目':'新建项目'} close={close}>
    <form onSubmit={e=>{
      e.preventDefault()
      if (error) return
      const [width,height] = size.split('×').map(Number)
      const source = rename ? initial.project : template?.create() ?? blankProject(name,width,height)
      submit({...source,name:name.trim(),tokens:{...source.tokens,...tokens}},destination)
    }}>
      <label>项目名称<input className="field" data-testid="project-name" placeholder="输入项目名称" value={name} onBlur={()=>setTouched(true)} onChange={e=>setName(e.target.value)} required/></label>
      {error && (touched || name) && <small role="alert">{error}</small>}
      {!rename && <>
        <label>保存位置<select className="field" value={destination} onChange={e=>setDestination(e.target.value as Destination)}>
          <option value="local">本地项目（默认）</option><option value="folder">选择文件夹…</option><option value="workspace">当前工作区专属目录</option>
        </select></label>
        {destination==='folder' && <small>点击创建后，在系统窗口选择并授权项目目录。</small>}
        <details open={!!initial.template}>
          <summary>高级设置 · {template?.name ?? '空白画布'}</summary>
          <label>起始模板<select className="field" value={template?.id ?? ''} onChange={e=>{
            const next = templates.find(t=>t.id===e.target.value)
            if (!name || name===template?.name) setName(next?.name ?? '')
            setTemplate(next)
          }}><option value="">空白项目</option>{categories.map(c=><optgroup key={c} label={c}>{templates.filter(t=>t.category===c).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}</select></label>
          <label>设计令牌<select className="field" value={palette} onChange={e=>setPalette(e.target.value)}>
            <option value="">保留项目默认令牌</option>{templates.map(t=><option key={t.id} value={t.id}>采用「{t.name}」的令牌</option>)}
          </select></label>
          {preview ? <><Cover project={preview}/><small>包含 {preview.boards.length} 个画板、{framesOf(preview).length} 张画布和 {preview.assets.length} 个素材</small></> :
            <label>首张画布<select className="field" value={size} onChange={e=>setSize(e.target.value)}>{['390×844','768×1024','1440×900','1920×1080'].map(s=><option key={s}>{s}</option>)}</select></label>}
        </details>
      </>}
      <footer><button type="button" className="btn" onClick={close}>取消</button><button type="submit" className="btn primary" disabled={!!error} data-testid={rename?'save-name':'create-project'}>{rename?'保存':'创建项目'}</button></footer>
    </form>
  </Dialog>
}

export function Home(props:Props) {
  const [page,setPage] = useState<Page>('recent')
  const [query,setQuery] = useState('')
  const [sort,setSort] = useState<Sort>('recent')
  const [category,setCategory] = useState('')
  const [modal,setModal] = useState<Modal>()
  const [prefs,setPrefs] = useState(()=>{
    try {return preferences(localStorage.getItem(key))} catch {return preferences(null)}
  })
  function update(next:Partial<Preferences>) {
    const value = {...prefs,...next}
    setPrefs(value)
    try {localStorage.setItem(key,JSON.stringify(value))} catch {props.notify('无法保存首页偏好，仅本次有效')}
  }
  function visit(id:string) {update({recent:[id,...prefs.recent.filter(v=>v!==id)].slice(0,100)})}
  function navigate(next:Page) {
    setPage(next); setQuery(''); setCategory(''); setSort(next==='recent'?'recent':'updated')
  }
  function start(template?:Template) {setModal({kind:'create',template})}
  function close() {setModal(undefined)}
  const gallery = page==='templates'
  const projects = selectProjects(props.projects,page,query,sort,prefs)
  const filtered = templates.filter(t=>(!category || t.category===category) && `${t.name} ${t.category}`.toLowerCase().includes(query.trim().toLowerCase()))
  const project = modal && 'project' in modal ? modal.project : undefined
  const empty = gallery ? !filtered.length : !projects.length
  const showTemplates = page==='recent' && !query.trim()
  return <div className="dsh-home">
    <aside>
      <div className="dsh-brand"><span><Shapes size={21}/></span>设计工坊</div>
      <nav aria-label="工作台导航">{navigation.map(([id,label,Icon])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>navigate(id)}><Icon/>{label}</button>)}</nav>
      <button className="dsh-theme" aria-label="切换主题" onClick={props.theme}><SunMoon/><span>切换主题</span></button>
    </aside>
    <main key={page}><div className="dsh-content">
      <header><h1>{navigation.find(([id])=>id===page)?.[1]}</h1>
        <label className="dsh-search"><Search/><input type="search" aria-label={gallery?'搜索模板':'搜索项目'} placeholder={gallery?'搜索模板或分类':'搜索项目'} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      </header>
      {!gallery && <div className="dsh-quick">
        <button data-testid="new-project" onClick={()=>start()}><FilePlus2/>新建项目<Plus/></button>
        <button data-testid="open-directory" onClick={props.pick}><FolderOpen/>打开目录<ArrowRight/></button>
        <button data-testid="import" onClick={props.importFile}><Upload/>导入项目<ArrowRight/></button>
      </div>}
      {gallery ? <div className="dsh-tabs">{['',...categories].map(c=><button key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c || '全部'}</button>)}</div> :
        <div className="dsh-line dsh-toolbar"><h2>{page==='archive'?'已归档':'项目'} <small>{projects.length}</small></h2>
          <select aria-label="项目排序" value={sort} onChange={e=>setSort(e.target.value as Sort)}><option value="recent">最近打开</option><option value="updated">最近修改</option><option value="name">名称顺序</option></select>
          <button className="icon" aria-pressed={!prefs.list} aria-label="网格视图" onClick={()=>update({list:false})}><LayoutGrid/></button>
          <button className="icon" aria-pressed={prefs.list} aria-label="列表视图" onClick={()=>update({list:true})}><List/></button>
        </div>}
      {empty && <div className="dsh-empty">{query.trim()?<><Search/>没有匹配的结果<button onClick={()=>setQuery('')}>清除搜索</button></>:page==='favorites'?<><Heart/>点击项目上的爱心即可收藏</>:page==='archive'?<><Archive/>还没有归档项目</>:<><FolderOpen/>还没有项目，创建空白项目或从模板开始</>}</div>}
      {!gallery && <div className={`dsh-grid${prefs.list?' dsh-list':''}${projects.length===3?' dsh-trio':''}`}>{projects.map(p=>{
        const favorite = prefs.favorites.includes(p.id)
        const starter = starterInfo(p.id)
        const frames = framesOf(p)
        const first = frames.find(f=>!f.hidden)
        const phone = !!starter && !!first && first.width < first.height
        const open = ()=>{if (p.archived) props.archive(p.id,false); else {visit(p.id);props.open(p.id)}}
        return <article className={`dsh-card${starter ? ` dsh-starter${phone ? ' dsh-starter-phone' : ''}` : ''}`} key={p.id} data-testid="project-card" data-project-id={p.id} data-demo={starter ? 'true' : undefined}>
          <Cover project={p} starter={starter}/>
          {starter && <div className="dsh-demo-brief">
            <span className="dsh-demo-tag">示例</span>
            {starter.description && <p>{starter.description}</p>}
            <small className="dsh-demo-specs">{p.boards.length} 个画板 · {frames.length} 张画布 · {p.flows.length} 条流程</small>
          </div>}
          <button className="dsh-meta" onClick={open} aria-label={`${p.archived?'恢复':'打开'} ${p.name}`}><strong>{p.name}</strong><small>{starter ? `更新于 ${date.format(p.updatedAt)}` : `${frames.length} 张画布 · ${date.format(p.updatedAt)}`}</small></button>
          {p.archived ? <button className="icon" aria-label="恢复项目" onClick={open}><RotateCcw/></button> :
            <button className="icon" aria-label={favorite?'取消收藏':'收藏项目'} aria-pressed={favorite} onClick={()=>update({favorites:favorite?prefs.favorites.filter(id=>id!==p.id):[...prefs.favorites,p.id]})}><Heart fill={favorite?'currentColor':'none'}/></button>}
          <button className="icon" aria-label="项目操作" onClick={()=>setModal({kind:'actions',project:p})}><MoreHorizontal/></button>
        </article>
      })}</div>}
      {showTemplates && <div className="dsh-line dsh-feature"><h2>从模板开始</h2><button onClick={()=>navigate('templates')}>全部模板 <ArrowRight/></button></div>}
      {(gallery || showTemplates) && <div className="dsh-grid">{(gallery?filtered:templates.slice(0,4)).map(t=><TemplateCard key={t.id} template={t} start={()=>start(t)}/>)}</div>}
    </div></main>
    {(modal?.kind==='create' || modal?.kind==='rename') && <ProjectForm initial={modal} close={close} submit={(p,destination)=>{
      close()
      if (modal.kind==='rename') props.rename(p.id,p.name)
      else {if(destination==='local') visit(p.id);props.create(p,destination)}
    }}/>}
    {modal?.kind==='actions' && project && <Dialog title={project.name} close={close}>
      <div className="dsh-actions">
        {!project.archived && <>
          <button onClick={()=>setModal({kind:'rename',project})}><Pencil/>重命名</button>
          <button onClick={()=>{const copy=copyProject(project,props.projects);close();visit(copy.id);props.create(copy)}}><Copy/>复制项目</button>
        </>}
        {project.archived ? <button onClick={()=>{close();props.archive(project.id,false)}}><RotateCcw/>恢复项目</button> :
          <button onClick={()=>setModal({kind:'trash',project})}><Trash2/>删除项目</button>}
        <button onClick={()=>setModal({kind:'forget',project})}><X/>从列表移除</button>
      </div>
    </Dialog>}
    {modal?.kind==='trash' && project && <Dialog title="删除项目？" close={close}>
      <p>「{project.name}」将移入回收站，可随时恢复。不会删除源文件、素材或历史版本。</p>
      <footer><button className="btn" onClick={close}>取消</button><button className="btn" onClick={()=>{
        close();props.archive(project.id,true)
      }}>移入回收站</button></footer>
    </Dialog>}
    {modal?.kind==='forget' && project && <Dialog title="从列表移除？" close={close}>
      <p>「{project.name}」将不再显示于首页，不会删除目录中的源文件。仅保存在本地的项目请先导出备份。若要稍后恢复，请改用「删除项目」移入回收站。</p>
      <footer><button className="btn" onClick={close}>取消</button><button className="btn" onClick={()=>{
        close(); props.forget(project.id);update({favorites:prefs.favorites.filter(id=>id!==project.id),recent:prefs.recent.filter(id=>id!==project.id)})
      }}>确认移除</button></footer>
    </Dialog>}
  </div>
}
