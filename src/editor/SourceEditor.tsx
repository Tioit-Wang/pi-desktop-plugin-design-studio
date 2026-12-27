import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {basicSetup,EditorView} from 'codemirror'
import {EditorState,Transaction} from '@codemirror/state'
import {keymap} from '@codemirror/view'
import {html} from '@codemirror/lang-html'
import {oneDark} from '@codemirror/theme-one-dark'
import {openSearchPanel} from '@codemirror/search'
import {CodeXml,LocateFixed,RotateCcw,Search} from 'lucide-react'
import {listElements,normalizeHtml,validateHtml} from '../document'
import {getFrame,type Frame,type StudioProps} from '../model'
import {delta,draftState,nodeAt,type SourceDraft} from './logic'
import {Icon} from './controls'

// Session only. Do not mix unvalidated source with the canonical frame, autosave or history.
const drafts=new Map<string,SourceDraft>()
function readDraft(key:string):SourceDraft|undefined {
  if(drafts.has(key)) return drafts.get(key)
  try {
    const d=JSON.parse(sessionStorage.getItem(key)||'null')
    if(typeof d?.base==='string'&&typeof d.text==='string') return d
  } catch { /* Storage may be disabled in embedded environments. */ }
}
function store(key:string,d?:SourceDraft) {
  if(d) drafts.set(key,d);else drafts.delete(key)
  try {if(d) sessionStorage.setItem(key,JSON.stringify(d));else sessionStorage.removeItem(key)} catch { /* Retained in memory. */ }
}
function CodePane({p,frame:f,cacheKey}:{p:StudioProps;frame:Frame;cacheKey:string}) {
  const [draft,setDraft]=useState(()=>readDraft(cacheKey)),[pos,position]=useState('1 : 1'),[error,failed]=useState('')
  const root=useRef<HTMLDivElement>(null),view=useRef<EditorView|null>(null),syncing=useRef(false)
  const current=useRef(draft),fromEditor=useRef<string|undefined>(undefined)
  const expected=useRef<string|undefined>(undefined)
  const saved=f.html,issues=useMemo(()=>draft?validateHtml(draft.text):[],[draft])
  const status=expected.current===saved?'clean':draftState(saved,draft,issues),nodes=useMemo(()=>listElements(saved),[saved])
  function update(d?:SourceDraft) {expected.current=undefined;current.current=d;store(cacheKey,d);setDraft(d);failed('')}
  function locate() {
    const cm=view.current,n=nodes.find(n=>n.id===p.selection.elementId)
    if(!cm||!n||current.current||n.end>cm.state.doc.length) return
    syncing.current=true
    try {cm.dispatch({selection:{anchor:n.start,head:n.end},effects:EditorView.scrollIntoView(n.start,{y:'center'})})} finally {syncing.current=false}
  }
  function selectAt(offset:number) {
    if(current.current) return
    const id=nodeAt(nodes,offset)?.id
    if(id===p.selection.elementId) return
    fromEditor.current=id
    p.select({boardId:p.board.id,frameId:f.id,elementId:id})
  }
  function apply(){
    const d=current.current
    if(!d||d.base!==saved||f.locked||view.current?.composing||validateHtml(d.text).length) return
    try {
      const next=normalizeHtml(d.text)
      expected.current=next
      p.commit('编辑 HTML 源码',project=>{
        const target=getFrame(project,f.id)
        if(!target||target.html!==d.base||target.locked) throw Error('源文件已改变，请检查冲突')
        target.html=next
      })
      // Clear only after the committed source is reflected in props. A host may reject without throwing.
      if(next===saved) update()
      else failed('源码尚未写入，已保留草稿。请检查画布状态后重试。')
      const sourceNodes=listElements(d.text),hit=nodeAt(sourceNodes,view.current?.state.selection.main.head??0)
      if(hit){
        const id=listElements(next)[sourceNodes.indexOf(hit)]?.id
        if(id&&id!==p.selection.elementId) {fromEditor.current=id;p.select({boardId:p.board.id,frameId:f.id,elementId:id})}
      }
    } catch(e){expected.current=undefined;failed(String(e))}
  }
  const api=useRef({apply,selectAt,saved})
  api.current={apply,selectAt,saved}
  useLayoutEffect(()=>{
    const cm=new EditorView({parent:root.current!,doc:current.current?.text??api.current.saved,extensions:[
      // Keep source offsets identical for CRLF and LF files.
      EditorState.lineSeparator.of('\n'),basicSetup,html(),oneDark,EditorView.lineWrapping,
      EditorState.readOnly.of(!!f.locked),EditorView.editable.of(!f.locked),
      EditorView.contentAttributes.of({'aria-label':'HTML 源码',spellcheck:'false'}),
      keymap.of([{key:'Mod-s',preventDefault:true,run:()=>{api.current.apply();return true}}]),
      EditorView.updateListener.of(u=>{
        if(!u.selectionSet&&!u.docChanged) return
        const head=u.state.selection.main.head,line=u.state.doc.lineAt(head)
        position(`${line.number} : ${head-line.from+1}`)
        if(syncing.current) return
        if(u.docChanged){
          const text=u.state.doc.toString()
          update(text===api.current.saved?undefined:{base:current.current?.base??api.current.saved,text})
        } else if(u.view.hasFocus) api.current.selectAt(head)
      })
    ]})
    view.current=cm
    return ()=>{cm.destroy();view.current=null}
  },[f.locked])
  useLayoutEffect(()=>{
    if(status!=='clean') return
    if(current.current) update()
    const cm=view.current!,before=cm.state.doc.toString()
    if(saved===before) return
    syncing.current=true
    try {cm.dispatch({changes:delta(before,saved),annotations:Transaction.addToHistory.of(false)})} finally {syncing.current=false}
  },[status,saved])
  useLayoutEffect(()=>{
    if(fromEditor.current!==p.selection.elementId) locate()
    fromEditor.current=undefined
  },[p.selection.elementId])
  useEffect(()=>{
    if(status!=='pending'||error||f.locked) return
    const flush=()=>{if(view.current?.composing) timeout=setTimeout(flush,150);else api.current.apply()}
    let timeout=setTimeout(flush,500)
    return ()=>clearTimeout(timeout)
  },[draft,status,error,f.locked])
  const reason=error||(status==='conflict'?'源文件已在其他位置更改。草稿未覆盖新版本，请复制需要的内容后还原。':issues[0])
  return <div className="de-root de-source" data-testid="source-editor" onKeyDown={e=>e.stopPropagation()}>
    <header><CodeXml/><strong>{f.name}.html</strong>
      <Icon title="在源码中查找" run={()=>openSearchPanel(view.current!) }><Search/></Icon>
      <Icon title="定位选中元素" disabled={!p.selection.elementId||!!draft} run={locate}><LocateFixed/></Icon>
      <Icon title="还原到有效版本" disabled={!draft} run={()=>update()}><RotateCcw/></Icon>
      <button className="de-apply" disabled={status!=='pending'||!!f.locked} onClick={apply}>应用</button>
    </header>
    <div ref={root} className="de-code"/>
    {reason&&<div role="alert" className="de-issue">{reason}</div>}
    <footer><span role="status">{f.locked?'只读 · 画布已锁定':reason?'已保留草稿 · 预览未更新':status==='pending'?'待同步…':'已同步'}</span><span>HTML　{pos}</span></footer>
  </div>
}
export function SourceEditor(p:StudioProps) {
  const frame=p.frame
  if(!frame) return <div className="de-empty">选择画布以编辑源文件</div>
  const key=`ds-source:${p.project.id}:${frame.id}`
  return <CodePane key={key} p={p} frame={frame} cacheKey={key}/>
}
