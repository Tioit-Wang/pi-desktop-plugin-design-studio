import type { Project } from '../model';

export type Dict = Record<string, unknown>;
export function record(x: unknown): x is Dict {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}
function check(ok: unknown, path: string): asserts ok {
  if (!ok) throw new Error(`无效工程字段: ${path}`);
}

// Reject non-JSON data rather than silently truncating a snapshot on persistence.
function copy(x: unknown, path: string, seen = new Set<object>()): unknown {
  if (x === null || typeof x === 'string' || typeof x === 'boolean' || Number.isFinite(x)) return x;
  check(typeof x === 'object' && !seen.has(x), path);
  seen.add(x);
  let result: unknown;
  if (Array.isArray(x)) {
    result = Array.from(x, (v, i) => copy(v, `${path}[${i}]`, seen));
  } else {
    check(Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null, path);
    result = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, copy(v, `${path}.${k}`, seen)]));
  }
  seen.delete(x);
  return result;
}

const string = (v: unknown) => typeof v === 'string';
const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]+$/.test(v);
const strings = (v: unknown) => Array.isArray(v) && v.every(string);
const map = (v: unknown) => record(v) && Object.values(v).every(string);
const integer = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const kinds = { string, id, strings, map, integer, object: record, number: Number.isFinite,
  bool: (v: unknown) => typeof v === 'boolean', positive: (v: unknown) => Number.isFinite(v) && Number(v) > 0 };
function fields(obj: Dict, path: string, schema: Partial<Record<keyof typeof kinds, string>>) {
  for (const type of Object.keys(schema) as (keyof typeof kinds)[]) {
    for (const field of schema[type]!.split(' ')) {
      const key = field.replace(/\?$/, '');
      if (field !== key && obj[key] === undefined) continue;
      check(kinds[type](obj[key]), `${path}.${key}`);
    }
  }
}
function rows(value: unknown, path: string, visit: (obj: Dict, path: string) => void, ids = new Set<string>()) {
  check(Array.isArray(value), path);
  value.forEach((row, index) => {
    check(record(row) && id(row.id) && !ids.has(row.id as string), `${path}[${index}].id`);
    ids.add(row.id as string);
    visit(row, `${path}[${row.id}]`);
  });
}

// Legacy exports used a flat frames list or omitted the newer collections.
function migrate(p: Dict) {
  if (p.version === 1) return;
  check(p.version === undefined || p.version === 0, 'version');
  if (p.boards === undefined && Array.isArray(p.frames)) {
    p.boards = [{ id: 'board-1', name: '画板 1', frames: p.frames, items: [] }];
    delete p.frames;
  }
  if (Array.isArray(p.boards)) for (const board of p.boards) {
    if (record(board) && board.items === undefined) board.items = [];
  }
  for (const [k, v] of Object.entries({ revision: 0, updatedAt: 0, links: [], flows: [], tokens: {},
    components: [], assets: [], libraries: [], design: '', data: {} })) if (p[k] === undefined) p[k] = v;
  p.version = 1;
}

export function validateProject(input: unknown): Project {
  const p = copy(input, 'project');
  check(record(p), 'project');
  migrate(p);
  fields(p, 'project', { id: 'id', string: 'name design platform? style?', integer: 'revision updatedAt',
    strings: 'libraries', map: 'tokens', object: 'data', bool: 'archived?' });
  check(Array.isArray(p.boards) && p.boards.length, 'boards');
  const objects = new Set<string>();
  const parents = new Map<string, string | undefined>();
  rows(p.boards, 'boards', (b, path) => {
    fields(b, path, { string: 'name background?', strings: 'libraries?' });
    rows(b.frames, `${path}.frames`, (f, fp) => {
      fields(f, fp, { string: 'name html state?', number: 'x y', positive: 'width height',
        id: 'sectionId? variantGroup? linkedTo?', map: 'states?', strings: 'libraries?', bool: 'locked? hidden? adopted? autoHeight?' });
      parents.set(f.id as string, f.linkedTo as string | undefined);
    }, objects);
    rows(b.items, `${path}.items`, (item, ip) => {
      fields(item, ip, { string: 'text color?', number: 'x y width height', bool: 'locked? collapsed?', id: 'targetId?' });
      check(['section','note','text','image','arrow','comment','palette'].includes(String(item.kind)) && string(item.kind), `${ip}.kind`);
    }, objects);
  });
  const done = new Set<string>();
  for (const key of parents.keys()) {
    const chain = new Set<string>();
    for (let k: string | undefined = key; k && !done.has(k); k = parents.get(k)) {
      check(parents.has(k) && !chain.has(k), `frames[${key}].linkedTo`);
      chain.add(k);
    }
    for (const k of chain) done.add(k);
  }
  rows(p.links, 'links', (l, path) => fields(l, path, { id: 'from elementId? targetElement?',
    string: 'to trigger action transition value?', number: 'duration delay?' }));
  rows(p.flows, 'flows', (f, path) => fields(f, path, { id: 'start', string: 'name device? description?', object: 'data?' }));
  rows(p.assets, 'assets', (a, path) => {
    fields(a, path, { string: 'name data kind', strings: 'tags?', bool: 'favorite?' });
    check(['image','font','video','svg'].includes(a.kind as string), `${path}.kind`);
  });
  rows(p.components, 'components', (c, path) => fields(c, path, { string: 'name html library description?',
    map: 'props? variants?', integer: 'version?' }));
  return p as unknown as Project;
}
