import { useMemo, useRef, useState, useLayoutEffect } from 'react';
import { Bookmark, History, Flag, X, Undo2 } from 'lucide-react';
import { diffProjects } from '../../core';
import { undoEntry, type HistoryEntry } from '../../core/history';
import { framesOf, getFrame, type Frame, type Project, type StudioProps } from '../../model';
import { safeDocument } from '../../runtime/html';
import { planRestore, storageReport, type Scope } from './restore';
import type { StudioController } from '../controller';
import { Recovery } from './recovery';
import './history.css';

type Props = StudioProps & {
  controller: StudioController;
  entries: (HistoryEntry & { snapshotId?: string })[]; snapshot: (name: string, delivery: boolean) => void;
  baseline?: Project; setBaseline: (project: Project) => void; onClose: () => void;
  undoSpecific: (entry: HistoryEntry) => void;
};
const scopes = { frame: '单画布', copy: '恢复为独立方案', board: '画板', component: '组件', token: '变量', project: '全工程' };
const tabs = ['并排', '叠加', '结构差异', '源码对照', '存储分析'];
const stamp = (p: Project) => `R${p.revision} · ${new Date(p.updatedAt).toLocaleString('zh-CN')}`;
const size = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;

function Storage({ project, entries, baseline }: Props) {
  const report = useMemo(() => storageReport(project, entries, baseline), [project, entries, baseline]);
  const total = report.project + report.history + report.baseline;
  return <div className="hv-scroll"><h3>版本数据估算 · {size(total)}</h3>
    {([['当前工程', report.project], ['操作与快照', report.history], ['交付基准', report.baseline]] as const).map(([name, n]) =>
      <p key={name}>{name}　{size(n)}<progress value={n} max={total}/></p>)}
    <p>去重素材 {report.assets.length} 个 · {size(report.assets.reduce((s,a) => s + a.bytes, 0))} · 共 {report.assets.reduce((s,a) => s + a.count, 0)} 次版本引用</p>
    <p>命名或交付保护 {report.protectedCount} 条 · 满 30 天的非保护记录 {report.expired} 条</p>
    <small>按 UTF-8 JSON 估算，素材已包含在版本中。仅分析，不清理文件或缓存。</small></div>;
}

function Preview({ a, b, id, overlay }: { a: Project; b: Project; id: string; overlay: boolean }) {
  const [split, setSplit] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState([0, 0]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => setArea([e.contentRect.width, e.contentRect.height]));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const left = getFrame(a,id), right = getFrame(b,id);
  const width = Math.max(left?.width ?? 1, right?.width ?? 1);
  const height = Math.max(left?.height ?? 1, right?.height ?? 1);
  const scale = Math.max(0, Math.min((area[0] - 24) / (overlay ? 1 : 2) / width, (area[1] - 16) / height, 1));
  function view(f: Frame | undefined, p: Project, title: string) {
    return <div className="hv-paper" style={{ width: width * scale, height: height * scale }}>
      {f ? <iframe title={title} sandbox="allow-scripts" tabIndex={-1} srcDoc={safeDocument(f.html, p.tokens, false)}
        style={{ width:f.width, height:f.height, transform:`scale(${scale})` }}/> : '无此画布'}</div>;
  }
  return <div className="hv-preview"><div ref={box} className="hv-stage">
    <div style={{ position:'relative' }}>{view(left,a,'A 历史画布')}
      {overlay && <><div style={{ position:'absolute', inset:0, clipPath:`inset(0 0 0 ${split}%)` }}>{view(right,b,'B 对照画布')}</div>
        <i style={{ left:`${split}%` }}/></>}</div>
    {!overlay && view(right,b,'B 对照画布')}
  </div>{overlay && <label className="row">A<input aria-label="叠加分界" type="range" value={split} onChange={e=>setSplit(+e.target.value)}/>B</label>}</div>;
}

function Source({ left, right }: { left?: string; right?: string }) {
  const a = left ?? '无此画布', b = right ?? '无此画布';
  let start = 0, end = 0;
  const min = Math.min(a.length, b.length);
  while (start < min && a[start] === b[start]) start++;
  while (end < min - start && a.at(-end-1) === b.at(-end-1)) end++;
  return <div className="hv-code">{[a,b].map((text,i) => <pre key={i}>{text.slice(0,start)}<mark>{text.slice(start,text.length-end)}</mark>{text.slice(text.length-end)}</pre>)}</div>;
}

function Restore({ props, source, frameId }: { props: Props; source: Project; frameId: string }) {
  const [scope, setScope] = useState<Scope>('frame');
  const [pick, setPick] = useState('');
  const [review, setReview] = useState<ReturnType<typeof planRestore>>();
  const [error, setError] = useState('');
  const options = scope === 'board' ? source.boards : scope === 'component' ? source.components :
    scope === 'token' ? Object.entries(source.tokens).map(([id,value])=>({id,name:`${id} · ${value}`})) : null;
  const id = options ? options.find(o=>o.id===pick)?.id ?? options[0]?.id ?? '' : frameId;
  const reset = () => { setReview(undefined); setError(''); };
  function run() {
    try {
      if (review) {
        props.commit(`恢复${scopes[scope]} · R${source.revision}`, review.apply);
        reset();
      } else setReview(planRestore(props.project, source, { scope, id, boardId: props.board.id }));
    } catch (e) { setError(String(e)); setReview(undefined); }
  }
  return <footer><div className="row"><strong>从 A 恢复到当前</strong>
    <select className="field" aria-label="恢复范围" value={scope} onChange={e=>{reset(); setPick(''); setScope(e.target.value as Scope);}}>
      {Object.entries(scopes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    {options && <select className="field" aria-label="恢复对象" value={id} onChange={e=>{reset(); setPick(e.target.value);}}>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>}
    <span style={{flex:1}}/>{review && <button className="btn" onClick={reset}>取消</button>}
    <button className="btn primary" disabled={!!review && !review.changes.length} onClick={run}>{review ? '确认恢复' : '检查影响'}</button></div>
    {error && <p role="alert">恢复冲突 · {error}</p>}
    {review && <div className="hv-review">{review.changes.length ? <><b>将写入 {review.changes.length} 项变更，可撤销。{scope !== 'copy' && '范围内现有内容将被替换。'}</b>
      <div>{review.notes.join(' · ')}</div>{review.changes.map(c=><code key={c}>{c}</code>)}</> : '与当前版本一致，无需恢复'}</div>}
  </footer>;
}

export function HistoryPanel(props: Props) {
  const { project, entries, baseline } = props;
  const [name,setName] = useState(''), [delivery,setDelivery] = useState(false);
  const [idx,setIdx] = useState<number>(), [before,setBefore] = useState(false);
  const [compare,setCompare] = useState('current'), [tab,setTab] = useState('并排');
  const [chosen,setChosen] = useState(props.frame?.id), [warning,setWarning] = useState('');
  const index = idx ?? entries.length - 1;
  const entry = entries[index];
  const a = (before ? entry?.before : entry?.after) ?? baseline ?? project;
  const controller = props.controller, doc = controller.current;
  const recovery = doc?.detached || doc?.damage || (doc?.failed && doc.pending);
  const b = compare === 'base' ? baseline ?? project : entries[Number(compare)]?.after ?? project;
  const frames = [...new Map([...framesOf(b), ...framesOf(a)].map(f=>[f.id,f])).values()];
  const id = frames.find(f=>f.id===chosen)?.id ?? frames[0]?.id ?? '';
  const diff = useMemo(()=>diffProjects(a,b),[a,b]);
  function undo() {
    try { undoEntry(project,entry); props.undoSpecific(entry); setWarning(''); }
    catch (e) { setWarning(String(e)); }
  }
  return <div className="hv-root">
    <header className="row"><History size={17}/><strong>版本历史</strong><span className="muted">{entries.length} 条记录</span>
      <form className="row" onSubmit={e=>{e.preventDefault(); if (!name.trim()) return; props.snapshot(name.trim(),delivery); setName(''); setDelivery(false); setIdx(undefined); setBefore(false); setCompare('current');}}>
        <input data-testid="version-name" className="field" placeholder="为当前版本命名" aria-label="版本名称" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
        <label className="row"><input type="checkbox" checked={delivery} onChange={e=>setDelivery(e.target.checked)}/>设为交付基准</label>
        <button data-testid="save-version" className="btn primary" disabled={!!recovery || !name.trim()}>保存版本</button></form>
      <button data-testid="history-close" className="icon" aria-label="关闭历史" onClick={props.onClose}><X size={16}/></button></header>
    <div className="hv-body"><aside>{!entries.length && <p>暂无历史，请先保存版本。</p>}
      {entries.map((e,i)=><button key={i} aria-pressed={i===index} onClick={()=>{setIdx(i);setBefore(!e.named);setCompare(e.named?'current':String(i));setWarning('');}}>
        {e.named ? <Bookmark size={15}/> : <History size={15}/>}<span>{e.label}<small>R{e.after.revision} · {e.actor ?? (e.named?'命名版本':'操作')}<br/>{new Date(e.at).toLocaleString('zh-CN')}</small></span>
        {baseline && e.after.revision===baseline.revision && e.after.updatedAt===baseline.updatedAt && <Flag size={14}/>}</button>).reverse()}
    </aside><section className="hv-main">
      <div className="hv-controls"><div className="row"><b>A</b>{entry && !entry.named && <select className="field" aria-label="历史时点" value={before?'before':'after'} onChange={e=>setBefore(e.target.value==='before')}><option value="before">操作前</option><option value="after">操作后</option></select>}
        <small>{stamp(a)}</small><span style={{flex:1}}/>
        {!recovery && entry && !entry.named && <button className="btn row" onClick={undo}><Undo2 size={14}/>仅撤销此操作</button>}
        <button className="btn row" disabled={!!recovery} onClick={()=>props.setBaseline(structuredClone(a))}><Flag size={14}/>将 A 设为交付基准</button></div>
        {warning && <p role="alert">{warning}</p>}
        <div className="row"><b>B</b><select className="field" aria-label="对照版本" value={compare} onChange={e=>setCompare(e.target.value)}>
          <option value="current">当前版本 · R{project.revision}</option>{baseline && <option value="base">交付基准 · R{baseline.revision}</option>}
          {entries.map((e,i)=><option key={i} value={i}>{e.label} · R{e.after.revision}</option>).reverse()}</select>
          <select aria-label="对比画布" className="field" value={id} onChange={e=>setChosen(e.target.value)}>{frames.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <small>{diff.length} 项差异</small></div>
        <nav className="row">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav></div>
      {tab==='存储分析' ? <Storage {...props}/> : tab==='结构差异' ? <div className="hv-scroll">{diff.length ? diff.map(path=><code key={path}>{path}</code>) : '两个版本结构一致'}</div> :
        tab==='源码对照' ? <Source left={getFrame(a,id)?.html} right={getFrame(b,id)?.html}/> : <Preview a={a} b={b} id={id} overlay={tab==='叠加'}/>}
      {recovery ? <Recovery key={`${project.id}:${project.revision}:${doc?.damage?.baseline}:${entry?.snapshotId}:${id}:${doc?.detached}`}
        controller={controller} project={project} frameId={id} entry={entry}/> :
        <Restore key={`${index}:${before}:${id}:${project.revision}:${a.updatedAt}:${props.board.id}`} props={props} source={a} frameId={id}/>}
    </section></div></div>;
}
