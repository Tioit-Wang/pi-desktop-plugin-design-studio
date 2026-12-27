import { listElements, patchElement } from '../document';

type Info = ReturnType<typeof listElements>[number];
type Part = string | { id: string };
type Node = { open: string; info?: Info; content: Part[] };
type Merge = (base: unknown, local: unknown, remote: unknown, path: string) => unknown;

// Keep unindexed source (head, scripts, comments, whitespace, closing tags) verbatim.
// Each child appears once as a reference, not as part of every ancestor's text.
function split(source: string) {
  const root: Node = { open: '', content: [] };
  const nodes = new Map<string, Node>([['', root]]);
  const stack = [{ node: root, offset: 0, end: source.length }];
  function finish() {
    const { node, offset, end } = stack.pop()!;
    node.content.push(source.slice(offset, end));
  }
  for (const info of listElements(source).sort((a, b) => a.start - b.start)) {
    while (stack.length > 1 && stack.at(-1)!.end <= info.start) finish();
    const parent = stack.at(-1)!;
    if (nodes.has(info.id) || info.start < parent.offset || info.end > parent.end) throw Error('元素区间冲突');
    const open = /^<(?:[^"'>]|"[^"]*"|'[^']*')*>/.exec(source.slice(info.start, info.end))?.[0];
    if (!open) throw Error('元素源码无法定位');
    const node = { open, info, content: [] };
    nodes.set(info.id, node);
    parent.node.content.push(source.slice(parent.offset, info.start), { id: info.id });
    parent.offset = info.end;
    stack.push({ node, offset: info.start + open.length, end: info.end });
  }
  while (stack.length) finish();
  return nodes;
}

function attrs(info: Info) {
  const { style, ...rest } = info.attrs;
  return rest;
}
function delta(prev: Record<string, string>, next: Record<string, string>) {
  return Object.fromEntries([...new Set([...Object.keys(prev), ...Object.keys(next)])]
    .filter(k => prev[k] !== next[k]).map(k => [k, Object.hasOwn(next, k) ? next[k] : null]));
}

// A sibling added after an insertion is independent of that insertion. Only weave
// when the surrounding raw source is identical; mixed text edits remain atomic.
function siblings(base: Part[], local: Part[], remote: Part[]): Part[] | undefined {
  const [b, l, r] = [base, local, remote].map(parts => parts.filter((v): v is { id: string } => typeof v !== 'string').map(v => v.id));
  if (![base, local, remote].every(parts => parts.slice(0, -1).every(v => typeof v !== 'string' || v === '') && parts.at(-1) === base.at(-1))) return;
  const ordered = (ids: string[]) => ids.filter(id => b.includes(id)).join('/') === b.filter(id => ids.includes(id)).join('/');
  if (!ordered(l) || !ordered(r) || l.some(id => !b.includes(id) && r.includes(id))) return;
  const ids = l.filter(id => !b.includes(id) || r.includes(id));
  let at = ids.length;
  for (const id of [...r].reverse()) {
    if (!b.includes(id)) ids.splice(at, 0, id);
    else if (ids.includes(id)) at = ids.indexOf(id);
  }
  return [...ids.flatMap(id => ['', { id }]), base.at(-1)!];
}

export function mergeHtml(base: string, local: string, remote: string, path: string,
  merge: Merge, conflicts: string[], changes?: Set<string>) {
  try {
    const [b, l, r] = [base, local, remote].map(split);
    const result = new Map<string, Node>();
    for (const id of new Set([...b.keys(), ...l.keys(), ...r.keys()])) {
      const p = id ? `${path}[${id}]` : path;
      const a = b.get(id), x = l.get(id), y = r.get(id);
      // Compare source fragments only: offsets, descendant text and depth are derived.
      const raw = (n?: Node) => n && { open: n.open, content: n.content };
      if (!a || !x || !y) {
        const chosen = merge(raw(a), raw(x), raw(y), p) as Node | undefined;
        if (chosen) result.set(id, chosen);
        continue;
      }
      const content = (!changes && siblings(a.content, x.content, y.content)) ||
        merge(a.content, x.content, y.content, `${p}.content`) as Part[];
      let open = x.open;
      if (a.info && x.info && y.info && (changes || (a.open !== x.open && a.open !== y.open && x.open !== y.open))) {
        const ai = a.info, xi = x.info, yi = y.info;
        const count = changes?.size;
        const attributes = merge(attrs(ai), attrs(xi), attrs(yi), `${p}.attrs`) as Record<string, string>;
        const style = merge(ai.style, xi.style, yi.style, `${p}.style`) as Record<string, string>;
        if (changes) {
          if (x.open !== y.open && changes.size === count) changes.add(`${p}.source`);
        } else {
          // A tag replacement or unmodelled source-only edit must not disappear.
          if (ai.tag !== xi.tag || ai.tag !== yi.tag ||
            [xi, yi].some(i => !Object.keys(delta(ai.attrs, i.attrs)).length ||
              (ai.attrs.style !== i.attrs.style && !Object.keys(delta(ai.style, i.style)).length))) throw Error(p);
          const attrPatch = delta(attrs(xi), attributes), stylePatch = delta(xi.style, style);
          if (Object.keys(attrPatch).length || Object.keys(stylePatch).length) {
            const patched = patchElement(local, id, {
              ...(Object.keys(attrPatch).length && { attrs: attrPatch }),
              ...(Object.keys(stylePatch).length && { style: stylePatch })
            });
            const updated = split(patched).get(id);
            if (!updated?.info || Object.keys(delta(attributes, attrs(updated.info))).length ||
              Object.keys(delta(style, updated.info.style)).length) throw Error(p);
            open = updated.open;
          }
        }
      } else open = merge(a.open, x.open, y.open, `${p}.source`) as string;
      result.set(id, { open, content });
    }
    if (changes) return local;
    const render = (id: string): string => {
      const node = result.get(id);
      if (!node) throw Error('元素缺失或重复');
      result.delete(id);
      return node.open + node.content.map(part => typeof part === 'string' ? part : render(part.id)).join('');
    };
    const html = render('');
    if (result.size) throw Error('元素丢失');
    return html;
  } catch {
    if (changes) changes.add(`${path}.source`);
    else conflicts.push(`${path}.source`);
    return local;
  }
}
