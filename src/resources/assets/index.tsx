import {useEffect,useMemo,useRef,useState} from 'react'
import {Upload,Trash2} from 'lucide-react'
import {getFrame,uid,type Asset,type StudioProps} from '../../model'
import {listElements,patchElement} from '../../document'
import {globalImages,imageHTML,matches,mergeImages,readImage,referenced,removeImage,validImage} from './library'
import {Fonts,Icons} from './catalog'
import {Editor} from './editor'
import './panel.css'

export function AssetsPanel(props:StudioProps) {
  return <Library key={props.project.id} {...props}/>
}
function Library(s:StudioProps) {
  const [tab,switchTab]=useState('项目'),[query,search]=useState(''),[id,choose]=useState('')
  const [globals,refresh]=useState<Asset[]>([]),[busy,loading]=useState(false),[message,report]=useState('')
  const input=useRef<HTMLInputElement>(null), current=useRef<StudioProps|null>(s)
  useEffect(()=>{current.current=s;return ()=>{current.current=null}},[s])
  const global=tab==='全局', pictures=global || tab==='项目'
  useEffect(()=>{
    if (!global) return
    let cancelled=false
    void globalImages().then(list=>{if (!cancelled) refresh(list)}).catch(()=>report('无法读取全局库'))
    return ()=>{cancelled=true}
  },[global])
  const source=global?globals:s.project.assets
  const images=useMemo(()=>source.filter(a=>['svg','image'].includes(a.kind) && validImage(a.data)),[source])
  const results=images.filter(a=>matches(query,a.name,a.kind,a.kind==='svg'?'图片 矢量 image':'图片 位图',...(a.tags||[])))
  const selected=results.find(a=>a.id===id)
  async function save(batch:Asset[],shared=global) {
    const latest=current.current
    if (!latest || !batch.length) return
    let added:Asset[]=[]
    const update=(list:Asset[])=>{added=mergeImages(list,batch)}
    if (shared) refresh(await globalImages(update))
    else latest.commit('添加项目素材',p=>{if (p.id!==latest.project.id) throw Error('项目已切换'); update(p.assets)})
    report(`新增 ${added.length} · 重复 ${batch.length-added.length}`)
  }
  async function run(work:()=>Promise<void>) {
    loading(true); report('')
    try {await work()} catch (e) {report(e instanceof Error?e.message:'操作失败，请检查存储空间')}
    finally {loading(false)}
  }
  function upload(files:File[]) {
    if (!pictures || busy || !files.length) return
    void run(async()=>{
      if (files.length>40 || files.reduce((n,f)=>n+f.size,0)>32*1024*1024) throw Error('每批最多 40 个文件、32 MB')
      const batch:Asset[]=[]
      for (const file of files) {
        try {batch.push(await readImage(file))} catch {throw Error(`${file.name} 不受支持，本批未导入`)}
      }
      await save(batch)
    })
  }
  function remove(a:Asset) {
    if (!confirm(`从${tab}库移除「${a.name}」？${global?'不可撤销，已嵌入的图片不受影响。':''}`)) return
    void run(async()=>{
      if (global) refresh(await globalImages(list=>{
        const index=list.findIndex(b=>b.id===a.id && b.data===a.data)
        if (index<0 || list.some(b=>b.tags?.includes(a.id))) throw Error('素材已变化或仍被引用')
        list.splice(index,1)
      }))
      else s.commit('移除项目素材',p=>removeImage(p,a))
      choose('')
    })
  }
  return <div className="as-panel" data-testid="asset-library" tabIndex={0} onPaste={e=>{
    if (pictures && e.clipboardData.files.length) {e.preventDefault();e.stopPropagation();upload([...e.clipboardData.files])}
  }} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();e.stopPropagation();upload([...e.dataTransfer.files])}}>
    <nav>{['项目','全局','图标','字体'].map(t=><button key={t} disabled={busy} aria-pressed={tab===t} onClick={()=>{choose('');switchTab(t);search('');report('')}}>{t}</button>)}</nav>
    <input className="field" type="search" placeholder="搜索名称、标签或中英文关键词" aria-label="搜索素材" value={query} onChange={e=>search(e.target.value)}/>
    {pictures && <><input hidden ref={input} aria-label="批量导入素材" type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" onChange={e=>{upload([...e.target.files!]);e.target.value=''}}/>
      <button className="btn" disabled={busy} onClick={()=>input.current?.click()}><Upload size={16}/> 导入到{tab}库</button>
      <div className="muted">{global?'本机跨项目共享，使用时嵌入副本。':'仅当前项目。'}可拖入或粘贴图片 · 单张 ≤ 8 MB · PNG / JPEG / WebP / GIF / 静态 SVG</div>
      <div role="status">{busy?'处理中…':message || `${results.length} 项`}</div>
      <div className="as-grid">{results.map(a=><button key={a.id} aria-label={a.name} title={a.name} aria-pressed={a.id===id} onClick={()=>choose(a.id===id?'':a.id)}><img alt="" src={a.data}/><span>{a.name}</span></button>)}</div>
      {selected && <Detail key={selected.id} a={selected} s={s} shared={global} busy={busy} remove={()=>remove(selected)} save={(a,shared)=>void run(()=>save([a],shared))}/>}
    </>}
    {tab==='图标' && <Icons query={query} insert={s.insert}/>}
    {tab==='字体' && <Fonts query={query} studio={s}/>}
  </div>
}

function Detail({a,s,shared,busy,remove,save}:{a:Asset,s:StudioProps,shared:boolean,busy:boolean,remove:()=>void,save:(a:Asset,shared?:boolean)=>void}) {
  const [note,write]=useState('')
  const targets=useMemo(()=>s.frame?listElements(s.frame.html).filter(e=>e.tag==='img'):[],[s.frame?.html])
  const [target,pick]=useState('')
  const image=targets.find(t=>t.id===target) || targets.find(t=>t.id===s.selection.elementId) || targets[0]
  const used=referenced(s.project,a)
  const items=s.board.items.filter(i=>i.kind==='image' && i.text===a.data)
  function locate(itemId:string) {
    s.select({boardId:s.board.id,itemId})
    requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent('ds:board',{detail:'locate'})))
  }
  function reference() {
    const id=uid('image')
    s.commit('添加参考图与用途',p=>{
      const board=p.boards.find(b=>b.id===s.board.id)!
      const x=Math.max(0,...board.frames.map(f=>f.x+f.width),...board.items.map(i=>i.x+i.width))+40
      board.items.push({kind:'image',id,x,y:0,width:280,height:210,text:a.data},
        {kind:'note',id:uid('note'),x,y:220,width:280,height:104,text:note.trim(),targetId:id,color:'#FFEDAC'})
    })
    locate(id); write('')
  }
  return <section className="stack as-detail">
    <b>{a.name}</b>
    <div className="row"><button className="btn primary" disabled={!s.frame || s.frame.locked} onClick={()=>s.insert(imageHTML(a))}>插入画布</button>
      <button className="btn" disabled={busy} onClick={()=>save({name:a.name,id:uid('asset'),kind:a.kind,data:a.data},!shared)}>复制到{shared?'项目':'全局'}</button>
      <button className="btn" disabled={used || busy} onClick={remove}><Trash2 size={14}/>{used?'引用中':'移除'}</button></div>
    {image && <div className="row"><select style={{minWidth:0,flex:1}} className="field" aria-label="待替换图片" value={image.id} onChange={e=>pick(e.target.value)}>{targets.map(t=><option key={t.id} value={t.id}>{t.attrs.alt||t.id}</option>)}</select>
      <button className="btn" disabled={s.frame?.locked} onClick={()=>s.commit('替换画布图片',p=>{
        const f=getFrame(p,s.frame?.id)
        if (f && !f.locked) f.html=patchElement(f.html,image.id,{attrs:{src:a.data,srcset:null,alt:a.name}})
      })}>替换图片</button></div>}
    <textarea className="field" aria-label="参考图说明" placeholder="参考用途，例如：仅参考构图与光线" value={note} maxLength={500} onChange={e=>write(e.target.value)}/>
    <button className="btn" disabled={!note.trim()} onClick={reference}>贴到画板并附说明</button>
    {items.map(item=><button key={item.id} className="btn" onClick={()=>locate(item.id)}>定位参考图 · {s.board.items.find(i=>i.targetId===item.id)?.text.slice(0,18)}</button>)}
    <Editor studio={s} asset={a} save={save}/>
  </section>
}
