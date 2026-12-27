import { makeBoard, makeFrame, type Board, type ComponentDef, type Frame, type Project } from '../model';
import { closure, defaults, insertInstance } from './instances';

export const local = '项目组件';
export const globalLibrary = '全局组件';
export const enabled = (project: Project, board: Board, frame?: Frame) => frame?.libraries ?? board.libraries ?? project.libraries;
export function changeLibraries(project: Project, boardId: string, frameId: string | undefined, scope: string, names?: string[]) {
  const board = project.boards.find(b => b.id === boardId);
  const target = scope === '项目' ? project : scope === '画板' ? board : board?.frames.find(f => f.id === frameId);
  if (!target) throw Error('未找到目标');
  if (names) target.libraries = [...new Set(names)];
  else if (target !== project) delete target.libraries;
}
export function componentBoard(p: Project, ids: string[], sheet: string) {
  const board = makeBoard('组件画板');
  p.boards.push(board);
  for (const [index,id] of ids.entries()) {
    const def = p.components.find(c => c.id === id)!;
    const frame = makeFrame(`${def.library} · ${def.name}`, '<style>body{margin:24px;font:16px system-ui}</style>',320,200,(index%3)*360,Math.floor(index/3)*256);
    board.frames.push(frame);
    insertInstance(p,frame.id,def,defaults(),sheet);
  }
  return board;
}

export type Bundle = { root: string; components: ComponentDef[]; tokens: Project['tokens']; assets: Project['assets'] };
export function pack(project: Project, id: string): Bundle {
  const components = closure(project.components,id);
  const code = components.map(c => [c.html,...Object.values(c.variants ?? {}),...Object.values(c.props ?? {})].join('\n')).join('\n');
  const tokens = Object.fromEntries(Object.entries(project.tokens).filter(([name]) => code.includes(`--${name}`)));
  const assets = project.assets.filter(a => code.includes(a.data) || code.includes(`asset:${a.id}`) || code.includes(`data-ds-asset="${a.id}"`));
  return structuredClone({ root: id, components, assets, tokens });
}
export function unpack(p: Project, bundle: Bundle) {
  const defs = closure(bundle.components,bundle.root);
  for (const c of defs) {
    const old = p.components.find(r => r.id === c.id);
    if (old) {
      if (old.html !== c.html || JSON.stringify(old.variants) !== JSON.stringify(c.variants) || JSON.stringify(old.props) !== JSON.stringify(c.props)) throw Error(`本项目已有不同版本：${c.name}`);
      continue;
    }
    let name = c.name;
    let i = 1;
    while (p.components.some(r => r.library === globalLibrary && r.name === name)) name = `${c.name} ${++i}`;
    p.components.push(structuredClone({ ...c, name, library: globalLibrary }));
  }
  for (const asset of bundle.assets) {
    const prior = p.assets.find(a => a.id === asset.id);
    if (prior && prior.data !== asset.data) throw Error(`素材冲突：${asset.name}`);
    if (!prior) p.assets.push(structuredClone(asset));
  }
  p.tokens = { ...bundle.tokens, ...p.tokens };
}

// The controller persists these snapshots with their source project. The open-session
// index contains only explicitly published snapshots, never arbitrary project content.
const session = new Map<string,Bundle[]>();
export function publish(p: Project, id: string) {
  const bundle = pack(p,id);
  p.data.dsPublished = [...published(p).filter(b => b.root !== id), bundle];
}
function published(p: Project) {
  const data = p.data.dsPublished;
  return Array.isArray(data) ? data.filter((b): b is Bundle => b && Array.isArray(b.components) && b.components.some((c: ComponentDef) => c?.id === b.root && typeof c.name === 'string' && typeof c.html === 'string') && Array.isArray(b.assets) && b.tokens && typeof b.tokens === 'object') : [];
}
export function globalBundles(project: Project) {
  const entries = published(project);
  return [...Array.from(session.entries()).filter(([id]) => id !== project.id).flatMap(([,bundles]) => bundles),...entries];
}
export function indexPublished(project: Project) {
  session.set(project.id,published(project));
}
