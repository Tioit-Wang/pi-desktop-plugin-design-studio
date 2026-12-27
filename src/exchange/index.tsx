import { useMemo, useState, type ChangeEvent } from 'react'
import { ArrowRight, Code2, Download, FileUp, FolderOpen, LockKeyhole, Pin, ScanLine } from 'lucide-react'
import { framesOf, uid, type Project, type StudioProps } from '../model'
import { listElements } from '../document'
import { standalonePrototype } from '../prototype/export'
import { bytes, uniqueName, zip } from './archive'
import { captureSource, inspect, renderImages, type ImageFormat } from './capture'
import { developmentRef, getBaseline, handoff, pinBaseline } from './handoff'
import { importSelection, snippet, type ImportResult } from './import'
import { distributable, projectFiles } from './project'
import { singleHtml, site, viewer } from './web'
import './panel.css'

const message=(e:unknown)=>e instanceof Error?e.message:String(e)
type ImportProps={onOpen:(project:Project)=>void;onClose:()=>void;notify:(text:string)=>void}
export function ImportPanel({onOpen,onClose,notify}:ImportProps) {
  const [paste,setPaste]=useState(false),[html,setHtml]=useState(''),[css,setCss]=useState('')
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<ImportResult>()
  async function load(input:Promise<ImportResult>) {
    setBusy(true);setError('');setResult(undefined)
    try { setResult(await input) } catch(e) { setError(message(e)) } finally { setBusy(false) }
  }
  function select(e:ChangeEvent<HTMLInputElement>) {
    const files=Array.from(e.currentTarget.files??[]);e.currentTarget.value=''
    if(files.length) void load(importSelection(files))
  }
  function open() {
    if(!result) return
    try {
      const p={...result.project,id:uid('project'),updatedAt:Date.now(),revision:0,archived:false}
      onOpen(p);onClose();notify(`已导入「${p.name}」`)
    } catch(e) {setError(message(e))}
  }
  return <section className="ds-ex stack" data-testid="exchange-import">
    <div className="ds-ex-tabs">{['本地文件','粘贴片段'].map((s,i)=><button key={s} disabled={busy} aria-pressed={paste===!!i} onClick={()=>{setPaste(!!i);setResult(undefined);setError('')}}>{i?<Code2 size={16}/>:<FileUp size={16}/>}{s}</button>)}</div>
    {paste?<>
      <textarea className="field" aria-label="HTML 片段" rows={5} placeholder="HTML 片段" value={html} onChange={e=>{setHtml(e.target.value);setResult(undefined)}} disabled={busy}/>
      <textarea className="field" aria-label="CSS 样式" rows={3} placeholder="CSS 样式（可选）" value={css} onChange={e=>{setCss(e.target.value);setResult(undefined)}} disabled={busy}/>
      <button className="btn" disabled={busy||!(html.trim()||css.trim())} onClick={()=>load(snippet(html,css))}>解析片段</button>
    </>:<>
      <div className="ds-ex-pickers">
        <label><FileUp size={20}/>选择文件<input data-testid="exchange-files" type="file" multiple disabled={busy} onChange={select} accept=".html,.htm,.css,.svg,.png,.jpg,.jpeg,.webp,.gif,.json,.zip,.sketch,.fig,.penpot"/></label>
        <label><FolderOpen size={20}/>选择静态目录<input data-testid="exchange-folder" type="file" multiple {...{webkitdirectory:''}} disabled={busy} onChange={select}/></label>
      </div>
      <small>HTML / CSS、图片与被动 SVG、工程或静态 ZIP。支持 Sketch、Figma REST JSON、Penpot 页面 JSON 的有损转换，不支持私有二进制。最多 1,024 个文件、64 MiB。</small>
    </>}
    {busy&&<div role="status">正在解析…</div>}
    {result&&<div className="ds-ex-card stack" data-testid="exchange-summary">
      <b>{result.project.name}</b><span>{result.project.boards.length} 个画板 · {framesOf(result.project).length} 张画布 · {result.project.assets.length} 个素材 · {result.project.links.length} 条交互</span>
      {result.warnings.map(w=><small key={w}>{w}</small>)}
    </div>}
    <small className="row"><LockKeyhole size={15}/>仅在本地读取副本。设计时禁用页面脚本，不修改源目录。</small>
    {error&&<div role="alert">{error}</div>}
    <footer><button className="btn" onClick={onClose}>取消</button><button className="btn primary" data-testid="exchange-open" disabled={!result||busy} onClick={open}>导入为新工程<ArrowRight size={16}/></button></footer>
  </section>
}

const formats={png:'PNG',jpeg:'JPEG',webp:'WebP',svg:'SVG',pdf:'PDF',html:'独立 HTML',site:'静态目录 ZIP',prototype:'交互原型 HTML',viewer:'离线只读查看器',project:'工程 ZIP',handoff:'开发规范包',diff:'增量差异包'}
type Format=keyof typeof formats
const hints={html:'仅当前画布，样式与素材内嵌。静态页面不运行脚本。',site:'所有可见画布，保留页面间的锚点导航；解压后打开 index.html。',prototype:'导出原型播放器、流程与模拟数据。导入脚本默认关闭。',viewer:'离线查看画板、缩放与原型演示。包含原型数据，不含编辑器。',project:'可重新导入的工程源文件，包含原始脚本和模拟数据。请勿直接运行不可信源码。',handoff:'交付 HTML、设计规范、令牌、组件与元素清单；不写入应用仓库。',diff:'仅交付修改及受关联影响的文件，删除项记录在 handoff.json。'}
function download(name:string,data:Uint8Array) {
  const mime:Record<string,string>={zip:'application/zip',html:'text/html;charset=utf-8',png:'image/png',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',pdf:'application/pdf'}
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data.slice()],{type:mime[name.split('.').pop()!]||'application/octet-stream'}))
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
export function ExportPanel(props:StudioProps & {onClose:()=>void;baseline?:Project}) {
  const {project,frame,board,selection,onClose,notify}=props
  const [format,setFormat]=useState<Format>('png'), [scale,setScale]=useState(1),[quality,setQuality]=useState(92)
  const [scope,setScope]=useState(frame?'frame':'board'),[transparent,setTransparent]=useState(true),[measure,setMeasure]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[flow,setFlow]=useState(''),[info,setInfo]=useState('')
  const [base,setBase]=useState(()=>getBaseline(project.id)??props.baseline)
  const visual=!(format in hints),delivery=format==='handoff'||format==='diff'
  const elementId=selection.elementId
  const targets=scope==='board'?board.frames.filter(f=>!f.hidden):scope==='all'?framesOf(project).filter(f=>!f.hidden):scope==='selection'?board.frames.filter(f=>selection.frameIds?.includes(f.id)):frame?[frame]:[]
  const summary=useMemo(()=>{
    if(!delivery || !base) return
    try {return handoff(project,base).report} catch {return undefined}
  },[project,base,delivery])
  async function measureSelection() {
    if(!frame || !elementId) return
    setError('');setBusy(true)
    try {
      const rect=await inspect(frame,project.tokens,elementId),el=listElements(frame.html).find(e=>e.id===elementId)
      setInfo(`${el?.name??elementId} · ${Math.round(rect.width)} × ${Math.round(rect.height)} px · x ${Math.round(rect.x)} y ${Math.round(rect.y)}\n${Object.entries(el?.style??{}).map(([k,v])=>`${k}: ${v}`).join('; ').slice(0,400)}`)
    } catch(e) {setError(message(e))} finally {setBusy(false)}
  }
  async function run() {
    setBusy(true);setError('')
    try {
      const p=visual?project:distributable(project)
      const save=(data:Uint8Array,ext='zip',name=p.name+'-'+formats[format])=>download(uniqueName(name,ext,new Set()),data)
      switch(format) {
        case 'html': if(!frame) throw Error('请先选中画布');save(bytes(singleHtml(p,frame)),'html',frame.name);break
        case 'site': save(zip(site(p)));break
        case 'prototype': save(bytes(standalonePrototype(p,flow||undefined)),'html');break
        case 'viewer': save(bytes(viewer(p)),'html');break
        case 'project': save(zip(await projectFiles(p)));break
        case 'handoff': case 'diff': {
          if(format==='diff' && !base) throw Error('请先固定交付基准')
          const {files}=handoff(p,format==='diff'?base:undefined)
          save(zip(files),'zip',`${p.name}-${formats[format]}-v${p.revision}`);break
        }
        default: {
          const files=await renderImages(p,targets,{format:format as ImageFormat,scale,transparent,measure,quality:quality/100,elementId:scope==='element'?elementId:undefined})
          if(files.size===1) {const [name,data]=[...files][0];download(name,data)} else save(zip(files))
        }
      }
      notify(`已生成${formats[format]}，请查看下载`)
    } catch(e) {setError(message(e))} finally {setBusy(false)}
  }
  return <section className="ds-ex stack" data-testid="exchange-export">
    <label className="ds-ex-field">导出格式<select className="field" data-testid="exchange-format" value={format} onChange={e=>{setFormat(e.target.value as Format);setError('')}}>
      {Object.entries(formats).map(([key,label])=><option value={key} key={key}>{label}</option>)}
    </select></label>
    {visual?<>
      <label className="ds-ex-field">导出范围<select className="field" data-testid="exchange-scope" value={scope} onChange={e=>setScope(e.target.value)}>
        <option disabled={!elementId||!frame} value="element">选中元素</option><option disabled={!frame} value="frame">当前画布 · {frame?.name}</option><option disabled={!selection.frameIds?.length} value="selection">选中画布</option><option value="board">当前画板 · {board.name}</option><option value="all">全部可见画布</option>
      </select></label>
      <div className="ds-ex-field">倍率<div className="ds-ex-tabs">{[1,2,3,4].map(n=><button key={n} aria-pressed={scale===n} onClick={()=>setScale(n)}>{n}×</button>)}</div></div>
      {(format==='jpeg'||format==='webp')&&<label className="ds-ex-field">质量 {quality}%<input type="range" min="20" max="100" value={quality} onChange={e=>setQuality(Number(e.target.value))}/></label>}
      <div className="row">{format!=='jpeg'&&format!=='pdf'&&<label className="row"><input type="checkbox" checked={transparent} onChange={e=>setTransparent(e.target.checked)}/>保留透明背景</label>}<label className="row"><input type="checkbox" checked={measure} onChange={e=>setMeasure(e.target.checked)}/>附尺寸标注</label></div>
      <div className="ds-ex-card stack"><b>{scope==='element'?`元素 · ${elementId}`:targets.length===1?`${Math.ceil(targets[0].width*scale)} × ${Math.ceil(targets[0].height*scale)} px`:`${targets.length} 张画布`}</b><small>{captureSource(format,transparent)} · 按画布分别导出，长页由浏览器自动切片。{format==='pdf'?'每张或每片一页，白底位图。':'多个文件合并为 ZIP。'}</small>
        {format==='svg'&&<small>仅透明、无标注的独立基础 SVG 元素保留矢量，其他内容在 SVG 内嵌 PNG。</small>}</div>
    </>:<small className="ds-ex-card">{hints[format as keyof typeof hints]}</small>}
    {format==='prototype'&&<label className="ds-ex-field">起始流程<select className="field" value={flow} onChange={e=>setFlow(e.target.value)}><option value="">默认流程</option>{project.flows.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
    {delivery&&<>
      <div className="row"><b data-testid="exchange-base">{base?`基准 v${base.revision}`:'未固定基准'} → v{project.revision}</b><button className="btn" data-testid="exchange-pin" onClick={()=>{pinBaseline(project);setBase(getBaseline(project.id));setError('')}}><Pin size={15}/>固定当前版本</button></div>
      <small>手动固定仅在本次工作台会话有效。先前版本的持久化由工程历史管理。</small>
      {summary&&<details><summary>修改 {summary.changed.length} · 关联 {summary.affected.length} · 删除 {summary.removed.length}</summary><pre>{[...summary.changed,...summary.affected,...summary.removed].join('\n')}</pre></details>}
      <label>当前只读开发引用<textarea readOnly rows={3} className="field" value={developmentRef(project,selection)} onFocus={e=>e.currentTarget.select()}/></label>
      <div className="row"><button className="btn" onClick={()=>props.reference('reference')}>引用到开发会话</button>{elementId&&<button className="btn" disabled={busy} onClick={measureSelection}><ScanLine size={16}/>检查选中元素</button>}</div>
      {info&&<pre>{info}</pre>}
    </>}
    {!visual&&project.assets.some(a=>a.kind==='font')&&<small>未确认分发许可的字体不打包，有内嵌字体时导出将被阻止。</small>}
    {error&&<div role="alert">{error}</div>}
    <footer><button className="btn" data-testid="exchange-close" onClick={onClose}>关闭</button><button className="btn primary" data-testid="exchange-download" disabled={busy||(visual&&!targets.length)||(format==='diff'&&!base)} onClick={run}><Download size={16}/>{busy?'处理中…':'下载文件'}</button></footer>
  </section>
}
