import { useEffect, useMemo, useState } from 'react';
import { ArrowUp, Blocks, Component, GripVertical, Plus, Unlink, X } from 'lucide-react';
import bootstrapSource from 'bootstrap/dist/css/bootstrap.css?raw';
import license from 'bootstrap/LICENSE?raw';
import { version } from 'bootstrap/package.json';
import { uid, type ComponentDef, type Project, type StudioProps } from '../model';
import { authorData, setAuthorData } from '../prototype/data';
import { listElements } from '../document';
import { safeDocument } from '../runtime/html';
import { bootstrapSheet, catalog, kits } from './catalog';
import { defaults, editInstance, extractComponent, insertInstance, instanceAt, parameters, renderInstance, saveMain, type Instance } from './instances';
import { changeLibraries, componentBoard, enabled, globalBundles, globalLibrary, indexPublished, local, publish, unpack } from './libraries';
import './panel.css';
export { SystemPanel } from '../design-system';

const sheet = (() => { try { return bootstrapSheet(bootstrapSource,license,version); } catch { return ''; } })();
const builtins = kits.flatMap(catalog);
const labels: Record<string,string> = { text:'文字', slot:'内容插槽', number:'数值' };
const message = (e: unknown) => e instanceof Error ? e.message : String(e);
const preview = (code: string, tokens: Project['tokens']) => safeDocument(`<style>body{margin:0;padding:16px;display:grid;min-height:100vh;box-sizing:border-box;align-items:center;font:14px system-ui;color:#202125}body>*{justify-self:center;max-width:100%}</style>${code.includes('data-ds-bs=') ? sheet : ''}${code}`, tokens);

export function ComponentsPanel(props: StudioProps) {
  return <Panel key={props.project.id} {...props}/>;
}
function Panel(props: StudioProps) {
  const { project, board, frame, commit, select, selection, notify } = props;
  useEffect(() => indexPublished(project), [project]);
  const current = useMemo(() => frame && instanceAt(frame.html,selection.elementId), [frame?.html,selection.elementId]);
  const selectedDef = project.components.find(d => d.id === current?.componentId);
  const active = enabled(project,board,frame);
  const [library,setLibrary] = useState(selectedDef?.library || active[0] || (project.components.length ? project.components[0].library : 'Native'));
  const [scope,setScope] = useState(frame?.libraries ? '画布' : board.libraries ? '画板' : '项目');
  const [custom,setCustom] = useState('');
  const [query,setQuery] = useState('');
  const [choice,setChoice] = useState(selectedDef?.id);
  const [editor,setEditor] = useState<{def: ComponentDef; extractId?:string; frameId?:string}>();
  const customLibraries = (authorData(project,'dsLibraries') as string[] | undefined) ?? [];
  const names = [...new Set([local,globalLibrary,...customLibraries,...project.components.map(c => c.library),...project.libraries,...active,...kits.map(k => k.name),library])];
  const scopeNames = scope === '画布' ? active : scope === '画板' ? board.libraries ?? project.libraries : project.libraries;
  const kit = kits.find(k => k.name === library);
  const bundles = globalBundles(project);
  const available = new Map(builtins.filter(c => c.library === library).map(c => [c.id,c]));
  if (library === globalLibrary) for (const entry of bundles) available.set(entry.root,entry.components.find(c => c.id === entry.root)!);
  for (const c of project.components) if (c.library === library || available.has(c.id)) available.set(c.id,c);
  const list = [...available.values()].filter(c => c.name.toLowerCase().includes(query.trim().toLowerCase()));
  const def = list.find(c => c.id === choice) ?? list[0];
  const bundle = library === globalLibrary ? bundles.find(b => b.root === def?.id) : undefined;
  const linked = current?.componentId === def?.id ? current : undefined;
  const saved = project.components.find(c => c.id === def?.id);
  const open = (name: string, id?:string) => { setLibrary(name); setChoice(id); setQuery(''); setEditor(undefined); };
  const update = (names?:string[]) => commit('设置组件库 · ' + scope, p => changeLibraries(p,board.id,frame?.id,scope,names));
  const addLibrary = () => {
    const name = custom.trim();
    if (!name || names.includes(name)) return notify('请输入未使用的库名');
    commit('创建组件库 · ' + name,p => {
      setAuthorData(p,'dsLibraries',[...customLibraries,name]);
      changeLibraries(p,board.id,frame?.id,scope,[name,...scopeNames]);
    });
    open(name); setCustom('');
  };
  function create(extract: boolean) {
    const target = kit || library === globalLibrary ? local : library;
    try {
      if (extract && frame && selection.elementId) setEditor({ def:extractComponent(frame,selection.elementId,'提取组件',target), extractId:selection.elementId, frameId:frame.id });
      else setEditor({ def:{ ...builtins.find(d => d.id === 'kit-shadcn-button')!, id:uid('component'), name:'新组件', library:target, description:'' } });
    } catch (e) { notify(message(e)); }
  }
  function save(next: ComponentDef) {
    try {
      commit('保存主组件 · ' + next.name, p => {
        saveMain(p,next,sheet);
        if (editor?.extractId && editor.frameId) insertInstance(p,editor.frameId,next,defaults(),sheet,editor.extractId,editor.extractId);
      });
      open(next.library,next.id);
    } catch (e) { notify(message(e)); }
  }
  function insert(options: Instance, frameId = frame?.id) {
    if (!frameId || !def) return notify('请先选择画布');
    const id = uid('instance');
    try {
      commit('插入实例 · ' + def.name,p => {
        if (bundle && !saved) unpack(p,bundle);
        insertInstance(p,frameId,def,options,sheet,id);
      });
      select({boardId:board.id,frameId,elementId:id});
    } catch (e) { notify(message(e)); }
  }
  function apply(options: Instance | null) {
    if (!frame || !current) return;
    try { commit(options ? '修改实例覆盖' : '解除组件关联',p => editInstance(p,frame.id,current.element.id,options,sheet)); }
    catch (e) { notify(message(e)); }
  }
  function generateBoard() {
    try {
      let boardId = '';
      commit('生成组件画板', p => { boardId = componentBoard(p,p.components.map(c => c.id),sheet).id; });
      if (boardId) select({ boardId });
    } catch (e) { notify(message(e)); }
  }
  if (editor) return <div className="ds-kit" data-testid="components-panel"><MainEditor project={project} initial={editor.def} save={save} cancel={() => setEditor(undefined)}/></div>;
  return <div className="ds-kit" data-testid="components-panel">
    <section>
      <div className="ds-kit-line"><Blocks size={16}/><select className="field" aria-label="浏览组件库" value={library} onChange={e => open(e.target.value)}>
        {names.map(name => <option key={name} value={name}>{name}{kits.some(k => k.name === name) ? ' · '+kits.find(k => k.name === name)!.platform : ''}</option>)}
      </select><button className="btn" onClick={() => create(false)}><Plus size={14}/>新建组件</button></div>
      <details><summary>管理库 · {active.length ? active.join(' / ') : '未启用，仍可按需插入'}</summary>
        <div className="ds-kit-group"><div className="ds-kit-line"><select aria-label="组件库作用范围" className="field" value={scope} onChange={e => setScope(e.target.value)}><option>项目</option><option>画板</option><option disabled={!frame}>画布</option></select>
          <button className="btn" onClick={() => update(scopeNames.includes(library) ? scopeNames.filter(n => n !== library) : [library,...scopeNames])}>{scopeNames.includes(library) ? '停用此库' : '启用此库'}</button>
          {scope !== '项目' && <button className="btn" onClick={() => update()}>恢复继承</button>}
        </div>
        {scopeNames.map((name,index) => <div className="ds-kit-line" key={name}><button className="ds-kit-link" onClick={() => open(name)}>{index+1} · {name}</button><button className="icon" aria-label={`优先使用 ${name}`} onClick={() => update([name,...scopeNames])}><ArrowUp size={14}/></button></div>)}
        <div className="ds-kit-line"><input className="field" aria-label="自定义库名" value={custom} onChange={e => setCustom(e.target.value)} placeholder="自定义库名"/><button className="btn" onClick={addLibrary}>创建库</button></div>
        <small>首个启用库优先展示。画布继承画板，画板继承项目；停用不移除实例。</small></div>
      </details>
      <div className="ds-kit-line"><button className="btn" disabled={!selection.elementId || !frame || frame.locked} onClick={() => create(true)}>提取所选元素</button><button className="btn" disabled={!project.components.length} onClick={generateBoard}>生成组件画板</button></div>
      {current && !linked && <div className="ds-kit-line">{selectedDef ? <button className="ds-kit-link" onClick={() => open(selectedDef.library,selectedDef.id)}>编辑选中实例 · {selectedDef.name}</button> : <small>主组件缺失</small>}<button className="btn" onClick={() => apply(null)}>解除关联</button></div>}
      {library === globalLibrary && <small>当前会话已打开组件面板的项目共享发布快照。插入时复制依赖；同名变量沿用当前项目。</small>}
      {available.size > 5 && <input className="field" aria-label="搜索组件" placeholder="搜索当前库" value={query} onChange={e => setQuery(e.target.value)} />}
      <div className="ds-kit-list">{list.map(item => <button key={item.id} aria-pressed={item.id === def.id} onClick={() => setChoice(item.id)}><Component size={14}/>{item.name}</button>)}</div>
      {!def && <small>{query ? '没有匹配的组件' : '此库还没有组件，可新建或从页面提取。'}</small>}
    </section>
    {def && <Playground key={[def.id,linked?.element.id,linked?.element.attrs['data-ds-overrides']].join(':')} def={def} options={linked?.options} props={props} deps={saved ? project.components : bundle?.components ?? project.components} insert={insert} apply={apply}/>}
    {def && <section><div className="ds-kit-line"><strong>{def.name} · v{def.version ?? 1}</strong>
      {(!bundle || saved) && <button className="btn" onClick={() => setEditor({def})}>编辑主组件</button>}
      {saved && <button className="btn" onClick={() => { commit('发布到全局库', p => publish(p,def.id)); open(globalLibrary,def.id); }}>发布到全局库</button>}
    </div>
    <small>{def.description} {def.id.startsWith('kit-bootstrap-') ? `官方运行 · Bootstrap ${version} / MIT。按钮、表单用官方离线 CSS，交互为原生 HTML。可编辑参数与结构，框架样式只读；导出保留内联样式，需要支持 CSS @scope 的浏览器。` : kit ? '设计适配 · 可编辑 HTML、参数和样式，离线导出无需依赖；不含官方框架运行时。' : '项目 HTML · 以主组件和显式参数覆盖为准，独立修改源码前请解除关联。'}</small>
    {saved && <small>引用 ID · {saved.id}</small>}</section>}
  </div>;
}

type PlaygroundProps = { props: StudioProps; def: ComponentDef; deps: ComponentDef[]; options?: Instance; insert:(o: Instance,id?:string)=>void; apply:(o: Instance|null)=>void };
function Playground({ props,def,deps,options,insert,apply }: PlaygroundProps) {
  const [draft,set] = useState(options ?? defaults());
  const { project,board,frame,selection,select } = props;
  const instances = useMemo(() => frame ? listElements(frame.html).filter(el => el.attrs['data-ds-component'] === def.id) : [], [frame?.html,def.id]);
  const result = useMemo(() => {
    try {
      const html = renderInstance(def,draft,deps);
      if (html.includes('data-ds-bs=') && !sheet) throw Error('缺少 Bootstrap 样式或版本不匹配');
      return { source: preview(html,project.tokens) };
    } catch (e) { return { error: message(e) }; }
  },[draft,def,deps,project.tokens]);
  function dropped(x: number,y: number) {
    const id = document.elementFromPoint(x,y)?.closest('[data-frame-id]')?.getAttribute('data-frame-id');
    if (id && board.frames.some(f => f.id === id && !f.locked)) insert(draft,id);
  }
  function download() {
    if (!result.source) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([result.source],{ type:'text/html;charset=utf-8' }));
    link.href = url;
    link.download = `${def.id}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  return <section>
    <div className="ds-kit-line"><strong>Playground</strong><small>{options ? '编辑选中实例' : '交互预览'}</small><button className="ds-kit-link" onClick={() => set(defaults())}>恢复默认</button><button className="ds-kit-link" disabled={!result.source} onClick={download}>下载控件 HTML</button></div>
    {result.error ? <small role="alert">{result.error}</small> : <iframe title="组件交互预览" sandbox="allow-scripts" srcDoc={result.source}/>}
    {Object.entries(parameters(def)).map(([name,value]) => <label className="ds-kit-line" key={name}>{labels[name] ?? name}<input aria-label={`参数 ${name}`} type={name === 'number' ? 'number' : 'text'} className="field" value={draft.values[name] ?? value} onChange={e => set({ ...draft, values:{ ...draft.values,[name]:e.target.value } })}/></label>)}
    <div className="ds-kit-line">变体<select className="field" aria-label="变体" value={draft.variant} onChange={e => set({ ...draft, variant:e.target.value })}><option value="">默认</option>{Object.keys(def.variants ?? {}).map(v => <option key={v}>{v}</option>)}</select>
    状态<select className="field" aria-label="实例状态" value={draft.state} onChange={e => set({ ...draft, state:e.target.value as Instance['state'] })}><option>默认</option><option>禁用</option><option>选中</option></select></div>
    <div className="ds-kit-line"><button draggable={!result.error} className="btn primary" title="点击插入，或拖到画布末尾" disabled={!frame || frame.locked || !!result.error} onClick={() => insert(draft)} onDragStart={e => { e.dataTransfer.setData('application/x-ds-kit',def.id); e.dataTransfer.effectAllowed = 'copy'; }} onDragEnd={e => dropped(e.clientX,e.clientY)}><GripVertical size={14}/>插入实例</button>
      {options && <><button className="btn" disabled={!!result.error} onClick={() => apply(draft)}>应用覆盖</button><button className="btn" onClick={() => apply(null)}><Unlink size={14}/>解除关联</button></>}
    </div>
    {!!instances.length && <div className="ds-kit-list">{instances.map((el,i) => <button key={el.id} aria-pressed={selection.elementId === el.id} onClick={() => select({ boardId:board.id, frameId:frame!.id, elementId:el.id })}>实例 {i+1}</button>)}</div>}
  </section>;
}

function MainEditor({ project, initial, save, cancel }: { project:Project; initial:ComponentDef; save:(def: ComponentDef)=>void; cancel:()=>void }) {
  const [draft,set] = useState(initial);
  const [variant,setVariant] = useState('');
  const [name,setName] = useState('');
  const params = parameters(draft);
  let source = '', error = '';
  try { source = preview(renderInstance(draft,{ ...defaults(),variant },project.components),project.tokens); }
  catch (e) { error = message(e); }
  function add() {
    if (!name.trim() || Object.hasOwn(draft.variants ?? {},name.trim())) return;
    set({ ...draft,variants:{ ...draft.variants,[name.trim()]:draft.html } }); setVariant(name.trim()); setName('');
  }
  return <section>
    <div className="ds-kit-line"><strong>主组件 · {draft.library}</strong><button className="icon" aria-label="取消编辑" onClick={cancel}><X size={16}/></button></div>
    <input className="field" aria-label="组件名" value={draft.name} onChange={e => set({ ...draft,name:e.target.value })}/>
    <div className="ds-kit-line"><select aria-label="编辑变体" className="field" value={variant} onChange={e => setVariant(e.target.value)}><option value="">默认</option>{Object.keys(draft.variants ?? {}).map(v => <option key={v}>{v}</option>)}</select>
      <input className="field" aria-label="变体名" placeholder="新变体名" value={name} onChange={e => setName(e.target.value)}/><button className="btn" onClick={add}>添加变体</button></div>
    <textarea rows={7} spellCheck={false} aria-label="主组件 HTML" className="field ds-kit-code" value={variant ? draft.variants![variant] : draft.html} onChange={e => set(variant ? { ...draft,variants:{ ...draft.variants,[variant]:e.target.value } } : { ...draft,html:e.target.value })}/>
    <small>单个根元素。{'{{text}}'} 文字、{'{{number}}'} 数值、{'{{slot}}'} 纯文本插槽，支持自定义参数。嵌套用 {'<ds-use component="引用 ID"></ds-use>'}。</small>
    {Object.entries(params).map(([k,v]) => <label className="ds-kit-line" key={k}>默认 {labels[k] ?? k}<input className="field" aria-label={`默认 ${k}`} value={v} onChange={e => set({ ...draft,props:{...params,[k]:e.target.value} })}/></label>)}
    {error ? <small role="alert">{error}</small> : <iframe sandbox="allow-scripts" title="主组件预览" srcDoc={source}/>}
    <button className="btn primary" disabled={!!error} onClick={() => save({...draft,props:params})}>保存主组件</button>
    <small>更新所有关联实例并保留参数覆盖。实例内直接改写的源码可能被替换。</small>
  </section>;
}
