import { useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import type { StudioProps } from '../model';
import { applyTheme, brandVariables, layers, readSystem, resolveVariables, type Theme, type Variable } from './tokens';
import '../components/panel.css';

export function SystemPanel(props: StudioProps) {
  const system = readSystem(props.project);
  return <div className="ds-kit" data-testid="system-panel">
    <Variables key={JSON.stringify(system)} {...props} />
    <Specification key={props.project.design} {...props} />
  </div>;
}
function Variables({ project, commit, notify }: StudioProps) {
  const { active, themes } = readSystem(project);
  const [draft, setDraft] = useState(themes[0]);
  const { variables } = draft;
  let resolved: Record<string,string> = {}, error = '';
  try { resolved = resolveVariables(variables); } catch (e) { error = (e as Error).message; }
  function apply(theme: Theme) {
    try {
      resolveVariables(theme.variables);
      if (!theme.name.trim()) throw Error('请输入主题名');
      commit('应用主题 · ' + theme.name, p => applyTheme(p,theme));
    } catch (e) { notify((e as Error).message); }
  }
  const update = (list: Variable[]) => setDraft({ ...draft, variables: list });
  const patch = (v: Variable, change: Partial<Variable>) => update(variables.map(row => row === v ? { ...v, ...change } : row));
  return <section>
    <div className="ds-kit-line"><strong>项目主题</strong><select className="field" aria-label="切换主题" value={active} onChange={e => apply(themes.find(t => t.name === e.target.value)!)}>
      {themes.map(t => <option key={t.name}>{t.name}</option>)}
    </select></div>
    <div className="ds-kit-line"><input className="field" aria-label="主题名" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
      <button className="btn primary" disabled={!!error} onClick={() => apply(draft)}>{draft.name.trim() === active ? '保存变量' : '另存并应用'}</button></div>
    <div className="ds-kit-line"><small>品牌预设</small>{[['鸢尾','#594ad7'],['松绿','#08775d'],['朱红','#c63e2a']].map(([name,color]) => <button key={name} className="btn" onClick={() => apply({ name, variables: brandVariables(variables,color) })}><i style={{background:color}} />{name}</button>)}</div>
    <small>作用于整个项目，预设替换品牌链。引用用 {'{primary}'}；页面使用 var(--primary)。修改主题名可另存。</small>
    {layers.map(layer => <div key={layer} className="ds-kit-group">
      <div className="ds-kit-line"><b>{layer}变量</b><button className="icon" aria-label={`新增${layer}变量`} onClick={() => update([...variables,{ key: `token-${variables.length+1}`, layer, value: layer === '基础' ? '#52525b' : 'var(--primary, #52525b)' }])}><Plus size={16}/></button></div>
      {variables.map((v,i) => v.layer !== layer ? null : <div className="ds-kit-line" key={i}>
        <input className="field" aria-label={`${layer}变量名 ${i+1}`} value={v.key} onChange={e => patch(v,{ key:e.target.value })}/>
        <input className="field" aria-label={`变量值 ${v.key}`} value={v.value} onChange={e => patch(v,{ value:e.target.value })}/>
        <i title={resolved[v.key]} style={{ backgroundColor:resolved[v.key] }}/>
        <button className="icon" aria-label={`删除 ${v.key}`} onClick={() => update(variables.filter(x => x !== v))}><Trash2 size={14}/></button>
      </div>)}
    </div>)}
    {error && <small role="alert">{error}</small>}
  </section>;
}
function Specification({ project, commit, reference }: StudioProps) {
  const [text,setText] = useState(project.design);
  return <section><div className="ds-kit-line"><BookOpen size={16}/><strong>规范 · DESIGN.md</strong><button className="btn" onClick={() => reference('设计系统')}>引用规范</button></div>
    <textarea className="field ds-kit-code" rows={9} aria-label="DESIGN.md" placeholder={'# 设计原则\n\n## 色彩与排版\n\n## 组件使用规范'} value={text} onChange={e => setText(e.target.value)} />
    <button className="btn primary" disabled={text === project.design} onClick={() => commit('更新 DESIGN.md',p => { p.design = text; })}>保存规范</button>
  </section>;
}
