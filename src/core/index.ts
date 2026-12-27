import { normalizeHtml } from '../document';
import { framesOf, type Frame, type Project } from '../model';
import { mergeHtml } from './html';
import { record, validateProject, type Dict } from './validate';
export { validateProject } from './validate';

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
  return record(a) && record(b) && Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}

function synchronize(before: Project, draft: Project) {
  const old = new Map(framesOf(before).map(f => [f.id, f]));
  const frames = new Map(framesOf(draft).map(f => [f.id, f]));
  const groups = new Map<Frame, Frame[]>();
  for (const f of frames.values()) {
    let root = f;
    while (root.linkedTo) root = frames.get(root.linkedTo)!; // validated acyclic
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(f);
  }
  for (const [root, members] of groups) {
    const edits = new Set(members.filter(f => old.has(f.id) && old.get(f.id)!.html !== f.html).map(f => f.html));
    if (edits.size > 1) throw Error(`关联画布冲突: ${root.id}`);
    const html = edits.size || !old.has(root.id) ? normalizeHtml([...edits][0] ?? root.html) : root.html;
    for (const f of members) f.html = html;
  }
  for (const board of before.boards) {
    const next = draft.boards.find(b => b.id === board.id);
    for (const kind of ['frames', 'items'] as const) for (const obj of board[kind]) {
      if (!obj.locked) continue;
      const current = next?.[kind].find(f => f.id === obj.id);
      if (!current || !equal({ ...obj, locked: false }, { ...current, locked: false })) throw Error(`对象已锁定: ${obj.id}`);
    }
  }
}

export function applyChange(project: Project, change: (draft: Project) => void): Project {
  const draft = validateProject(project);
  const result: unknown = change(draft);
  if (record(result) && typeof result.then === 'function') throw Error('事务必须同步');
  if (draft.id !== project.id || draft.version !== 1) throw Error('不能更改工程身份或格式');
  draft.revision = project.revision + 1;
  draft.updatedAt = Math.max(Date.now(), project.updatedAt + 1);
  const next = validateProject(draft);
  synchronize(project, next);
  return next;
}

const collections = /^(?:boards|links|flows|assets|components|boards\[[\w-]+\]\.(?:frames|items))$/;
const htmlField = /^(?:boards\[[\w-]+\]\.frames|components)\[[\w-]+\]\.html$/;
type Row = { id: string };
function reconcile(base: Project, local: Project, remote: Project, conflicts: string[], changes?: Set<string>) {
  function merge(b: unknown, l: unknown, r: unknown, path: string): unknown {
    if (equal(l, r) || equal(b, r)) return l;
    if (!changes && equal(b, l)) return r;
    if (record(b) && record(l) && record(r)) {
      const keys = new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)]);
      const own = (obj: Dict, k: string) => Object.hasOwn(obj, k) ? obj[k] : undefined;
      const entries: [string, unknown][] = [];
      for (const k of keys) {
        if (!path && (k === 'updatedAt' || k === 'revision')) continue;
        const value = merge(own(b, k), own(l, k), own(r, k), path ? `${path}.${k}` : k);
        if (value !== undefined) entries.push([k, value]);
      }
      return Object.fromEntries(entries);
    }
    if (collections.test(path) && Array.isArray(b) && Array.isArray(l) && Array.isArray(r)) {
      return rows(b, l, r, path);
    }
    if (htmlField.test(path) && typeof b === 'string' && typeof l === 'string' && typeof r === 'string') {
      return mergeHtml(b, l, r, path, merge, conflicts, changes);
    }
    if (changes) changes.add(`${l === undefined ? '+ ' : r === undefined ? '- ' : ''}${path}`);
    else conflicts.push(path);
    return l;
  }
  function rows(b: Row[], l: Row[], r: Row[], path: string) {
    const [bm, lm, rm] = [b, l, r].map(arr => new Map(arr.map(row => [row.id, row])));
    const result = new Map<string, unknown>();
    for (const k of new Set([...bm.keys(), ...lm.keys(), ...rm.keys()])) {
      const value = merge(bm.get(k), lm.get(k), rm.get(k), `${path}[${k}]`);
      if (value !== undefined) result.set(k, value);
    }
    const common = (a: Row[]) => a.map(x => x.id).filter(k => bm.has(k) && lm.has(k) && rm.has(k));
    const bo = common(b), lo = common(l), ro = common(r);
    if (!equal(lo, ro)) {
      if (changes) changes.add(`${path}.order`);
      else if (!equal(bo, lo) && !equal(bo, ro)) conflicts.push(`${path}.order`);
    }
    // Use the side that reordered existing rows, weaving additions near their next surviving sibling.
    const [primary, secondary] = equal(bo, lo) && !equal(bo, ro) ? [r, l] : [l, r];
    const order = primary.map(x => x.id).filter(k => result.has(k));
    let at = order.length;
    for (const { id } of [...secondary].reverse()) {
      if (!result.has(id)) continue;
      const index = order.indexOf(id);
      if (index < 0) order.splice(at, 0, id);
      else at = index;
    }
    return order.map(k => result.get(k));
  }
  return merge(base, local, remote, '') as Project;
}

export function diffProjects(a: Project, b: Project): string[] {
  const changes = new Set<string>();
  reconcile(a, a, b, [], changes);
  return [...changes].sort();
}

export function mergeProjects(base: Project, local: Project, remote: Project): { project: Project; conflicts: string[] } {
  if (base.id !== local.id || base.id !== remote.id) throw Error('不能跨工程合并');
  const conflicts: string[] = [];
  const merged = reconcile(validateProject(base), validateProject(local), validateProject(remote), conflicts);
  try {
    merged.revision = Math.max(local.revision, remote.revision) + 1;
    merged.updatedAt = Math.max(Date.now(), local.updatedAt + 1, remote.updatedAt + 1);
    const project = validateProject(merged);
    synchronize(local, project);
    return { project, conflicts: [...new Set(conflicts)].sort() };
  } catch (error) {
    conflicts.push(String(error));
    return { project: validateProject(local), conflicts };
  }
}
