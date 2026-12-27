import { applyChange, diffProjects } from '../../core';
import type { HistoryEntry } from '../../core/history';
import { saveMain } from '../../components/instances';
import { cloneHtml, listElements } from '../../document';
import { framesOf, getFrame, uid, type Project } from '../../model';

export type Scope = 'project' | 'board' | 'frame' | 'copy' | 'component' | 'token';
export type Target = { scope: Scope; id: string; boardId: string };

function replace(draft: Project, source: Project) {
  const { id, revision, updatedAt } = draft;
  for (const key of Object.keys(draft)) Reflect.deleteProperty(draft, key);
  Object.assign(draft, structuredClone(source), { id, revision, updatedAt });
}

function mutate(p: Project, source: Project, { scope, id, boardId }: Target) {
  if (scope === 'project') return replace(p, source);
  if (scope === 'token') {
    if (!Object.hasOwn(source.tokens, id)) throw Error('变量不存在');
    p.tokens = { ...p.tokens, [id]: source.tokens[id] };
    return;
  }
  if (scope === 'component') {
    const def = source.components.find(c => c.id === id);
    if (!def) throw Error('组件不存在');
    const i = p.components.findIndex(c => c.id === id);
    saveMain(p, { ...def, version: p.components[i]?.version });
    // Restore removed optional fields too; keep the new edit version.
    if (i >= 0) p.components[i] = structuredClone({ ...def, version: p.components[i].version });
    return;
  }
  if (scope === 'board') {
    const board = source.boards.find(b => b.id === id);
    if (!board) throw Error('画板不存在');
    const i = p.boards.findIndex(b => b.id === id);
    p.boards[i < 0 ? p.boards.length : i] = structuredClone(board);
    return;
  }
  const origin = source.boards.find(b => b.frames.some(f => f.id === id));
  const frame = getFrame(source, id);
  if (!frame || !origin) throw Error('请选择历史画布');
  const board = scope === 'copy' ? p.boards.find(b => b.id === boardId) :
    p.boards.find(b => b.frames.some(f => f.id === id)) ?? p.boards.find(b => b.id === origin.id);
  if (!board) throw Error('原画板已删除，请先恢复画板或创建独立方案');
  const restored = structuredClone(frame);
  if (scope === 'copy') {
    restored.id = uid('frame');
    restored.name += ' · 历史方案';
    restored.x = board.frames.reduce((x, f) => Math.max(x, f.x + f.width + 64), 0);
    restored.html = cloneHtml(frame.html);
    delete restored.linkedTo;
    delete restored.sectionId;
    delete restored.variantGroup;
    delete restored.adopted;
    delete restored.hidden;
    delete restored.locked;
  }
  const i = board.frames.findIndex(f => f.id === restored.id);
  board.frames[i < 0 ? board.frames.length : i] = restored;
}

export function planRestore(current: Project, source: Project, target: Target) {
  if (current.id !== source.id) throw Error('不能跨项目恢复');
  const next = applyChange(current, draft => mutate(draft, source, target));
  const { scope, id } = target;
  const affected = new Set<string>();
  const notes = new Set<string>();
  const old = new Map(framesOf(current).map(f => [f.id, f]));
  const now = new Map(framesOf(next).map(f => [f.id, f]));
  const allowed = new Set(scope === 'board' ? source.boards.find(b => b.id === id)?.frames.map(f => f.id) : [id]);
  for (const [key, f] of now) {
    const prev = old.get(key);
    if (scope === 'token' && f.html.includes(`--${id}`)) affected.add(key);
    if (JSON.stringify(prev) === JSON.stringify(f)) continue;
    affected.add(key);
    if (scope === 'frame' || scope === 'board') {
      if (!allowed.has(key) || getFrame(source, key)?.html !== f.html && f.linkedTo) {
        throw Error(`关联画布「${f.name}」会同步改写，请恢复为独立方案`);
      }
    }
    if (f.sectionId && !next.boards.some(b => b.frames.includes(f) && b.items.some(i => i.id === f.sectionId))) throw Error(`分区缺失：${f.sectionId}`);
    for (const el of listElements(f.html)) {
      const component = el.attrs['data-ds-component'];
      if (component && !next.components.some(c => c.id === component)) throw Error(`缺少组件：${component}`);
      if (component) notes.add(`组件 ${component}`);
    }
    for (const [name, value] of Object.entries(source.tokens)) {
      if (f.html.includes(`--${name}`) && next.tokens[name] !== value) notes.add(`变量 ${name} 使用当前值 ${next.tokens[name] ?? '（未定义）'}`);
    }
  }
  for (const key of old.keys()) if (!now.has(key)) affected.add(key);
  for (const key of affected) notes.add(`画布 ${now.get(key)?.name ?? `${old.get(key)?.name}（移除）`}`);
  for (const l of next.links) {
    if (!affected.has(l.from) && !affected.has(l.to)) continue;
    notes.add(`连线 ${l.from} → ${l.to}`);
    for (const [key, el] of [[l.from, l.elementId], [l.to, l.targetElement]] as const) {
      const frame = now.get(key);
      if (!frame && old.has(key) || frame && el && !listElements(frame.html).some(e => e.id === el)) throw Error(`连线 ${l.id} 将失去目标 ${el ?? key}`);
    }
  }
  for (const flow of next.flows) if (affected.has(flow.start)) {
    if (!now.has(flow.start)) throw Error(`流程「${flow.name}」将失去起点`);
    notes.add(`流程 ${flow.name}`);
  }
  for (const b of next.boards) for (const item of b.items) if (item.targetId && affected.has(item.targetId)) {
    if (!now.has(item.targetId)) throw Error(`标注 ${item.id} 将失去目标`);
    notes.add(`标注 ${item.id}`);
  }
  const changes = diffProjects(current, next);
  return { changes, notes: [...notes], apply(draft: Project) {
    if (draft.id !== current.id || draft.revision !== current.revision || draft.updatedAt !== current.updatedAt || diffProjects(current, draft).length) {
      throw Error('当前版本已变化，请重新检查恢复范围');
    }
    replace(draft, next);
  } };
}

export function storageReport(project: Project, entries: HistoryEntry[], baseline?: Project, now = Date.now()) {
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
  const refs = new Map<string, number>();
  const referenced = (p: Project) => {
    for (const asset of p.assets) refs.set(asset.data, (refs.get(asset.data) ?? 0) + 1);
  };
  referenced(project);
  if (baseline) referenced(baseline);
  let protectedCount = 0, expired = 0;
  for (const e of entries) {
    referenced(e.after);
    if (!e.named) referenced(e.before);
    if (e.named || [e.before, e.after].some(p => p.revision === baseline?.revision && p.updatedAt === baseline.updatedAt)) protectedCount++;
    else if (now - e.at >= 30 * 86400000) expired++;
  }
  return { project: bytes(project), history: bytes(entries), baseline: baseline ? bytes(baseline) : 0,
    protectedCount, expired, assets: [...refs].map(([data, count]) => ({ bytes: bytes(data) - 2, count })) };
}
