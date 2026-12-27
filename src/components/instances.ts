import { parseFragment, serializeOuter, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import { insertHtml, inspectStyles, listElements, patchElement, type ElementInfo } from '../document';
import { framesOf, getFrame, uid, type ComponentDef, type Frame, type Project } from '../model';

type Element = Tree.Element;
export type Params = Record<string, string>;
export type Instance = { values: Params; variant: string; state: '默认' | '禁用' | '选中' };
export const defaults = (): Instance => ({ values: {}, variant: '', state: '默认' });
const marker = 'data-ds-component';
const config = 'data-ds-overrides';
const key = 'data-ds-id';
const propKey = /^[a-zA-Z_][\w-]*$/;
const placeholder = /{{\s*([a-zA-Z_][\w-]*)\s*}}/g;
const controls = ['button','input','textarea','select','fieldset','option'];
const runtime = ['data-ds-bind','data-ds-if','data-ds-name'];
const attr = (el: Element, name: string) => el.attrs.find(a => a.name === name)?.value;
function setAttr(el: Element, name: string, value: string) {
  const found = el.attrs.find(a => a.name === name);
  if (found) found.value = value;
  else el.attrs.push({ name, value });
}
function root(html: string): Element {
  const nodes = parseFragment(html).childNodes.filter(n => !('value' in n && !n.value.trim()));
  const el = nodes[0];
  if (nodes.length !== 1 || !('tagName' in el) || ['style','script','template','iframe','link','meta','ds-use'].includes(el.tagName)) throw Error('组件应只有一个可见根元素');
  return el;
}
function walk(el: Element, fn: (e: Element) => void) {
  fn(el);
  for (const node of el.childNodes) if ('tagName' in node) walk(node, fn);
}
export function parameters(def: ComponentDef): Params {
  const keys = new Set([def.html, ...Object.values(def.variants ?? {})].flatMap(source => Array.from(source.matchAll(placeholder), m => m[1])));
  return Object.fromEntries([...keys].map(k => [k, def.props && Object.hasOwn(def.props,k) ? def.props[k] : '']));
}
export function decodeInstance(value?: string): Instance {
  try {
    const data = JSON.parse(value || '{}');
    if (!data.values || typeof data.values !== 'object' || Array.isArray(data.values)) return defaults();
    const values = Object.fromEntries(Object.entries(data.values).filter(([k,v]) => propKey.test(k) && typeof v === 'string')) as Params;
    return { values, variant: typeof data.variant === 'string' ? data.variant : '', state: data.state === '禁用' || data.state === '选中' ? data.state : '默认' };
  } catch { return defaults(); }
}
export function dependencies(def: ComponentDef): string[] {
  const ids = new Set<string>();
  for (const code of [def.html, ...Object.values(def.variants ?? {})]) walk(root(code), el => {
    const ref = attr(el, marker) ?? (el.tagName === 'ds-use' ? attr(el,'component') : undefined);
    if (ref) ids.add(ref);
  });
  return [...ids];
}
export function closure(components: ComponentDef[], id: string): ComponentDef[] {
  const index = new Map(components.map(c => [c.id, c]));
  const open = new Set<string>(), result = new Map<string, ComponentDef>();
  function visit(ref: string) {
    if (open.has(ref)) throw Error(`组件循环引用：${ref}`);
    if (result.has(ref)) return;
    const item = index.get(ref);
    if (!item) throw Error(`缺少主组件：${ref}`);
    open.add(ref);
    for (const child of dependencies(item)) visit(child);
    open.delete(ref);
    result.set(ref, item);
  }
  visit(id);
  return [...result.values()];
}

/** Interpolate text and attribute values, never HTML/tag names. The serialized root is the
 * editable control itself (not a shadow DOM or a reference rendered only at preview time). */
export function renderInstance(def: ComponentDef, instance: Instance = defaults(), components: ComponentDef[] = [], id = uid('instance'), previous?: string): string {
  const index = new Map(components.map(c => [c.id, c]));
  const path = new Set<string>();
  let count = 0;
  function build(item: ComponentDef, options: Instance, old?: Element): Element {
    if (path.has(item.id)) throw Error(`组件循环引用：${item.id}`);
    if (++count > 1000) throw Error('嵌套组件数量超限');
    path.add(item.id);
    const params = { ...parameters(item), ...options.values };
    if (params.number !== undefined && (!params.number.trim() || !Number.isFinite(Number(params.number)))) throw Error('number 必须是有效数字');
    const replace = (s: string) => s.replace(placeholder, (_, name) => Object.hasOwn(params, name) ? params[name] : '');
    const variant = options.variant && item.variants && Object.hasOwn(item.variants, options.variant) ? item.variants[options.variant] : item.html;
    const el = root(variant);
    function fill(node: Element, prior?: Element) {
      const ref = attr(node,marker) ?? (node.tagName === 'ds-use' ? attr(node,'component') : undefined);
      if (ref) {
        const dep = index.get(ref);
        if (!dep) throw Error(`缺少主组件：${ref}`);
        const source = prior && attr(prior,marker) === ref ? prior : node;
        return build(dep, decodeInstance(attr(source,config)), prior);
      }
      for (const a of node.attrs) {
        if (a.value.match(placeholder) && (/^on|^(?:src|srcdoc|href|action|formaction|style)$/i.test(a.name))) throw Error(`不支持动态属性：${a.name}`);
        a.value = replace(a.value);
      }
      setAttr(node, key, prior && prior.tagName === node.tagName && attr(prior,key) || uid('el'));
      // Keep editor-only runtime semantics attached to the same source slot while a
      // main component or override re-renders it; a semantic declared by the main
      // component wins. Never carry arbitrary attributes, events or inline styles.
      if (prior?.tagName === node.tagName) for (const name of runtime) {
        const value = attr(prior, name);
        if (attr(node, name) === undefined && value !== undefined) setAttr(node, name, value);
      }
      const children = prior?.childNodes.filter(n => 'tagName' in n) as Element[] | undefined;
      let i = 0;
      node.childNodes = node.childNodes.map(child => {
        if ('tagName' in child) return fill(child, children?.[i++]);
        if ('value' in child && !['script','style'].includes(node.tagName)) child.value = replace(child.value);
        return child;
      });
      return node;
    }
    if (attr(el, marker)) throw Error('请先解除根实例关联，或在外层添加容器');
    fill(el,old);
    setAttr(el,marker,item.id);
    setAttr(el,config,JSON.stringify(options).replaceAll('<','\\u003c').replaceAll('>','\\u003e'));
    if (options.state === '禁用') {
      setAttr(el, 'aria-disabled','true');
      setAttr(el, 'inert','');
      setAttr(el, 'style', `${attr(el,'style') ?? ''};opacity:.55`);
      walk(el,n => { if (controls.includes(n.tagName)) setAttr(n,'disabled',''); });
    } else if (options.state === '选中') {
      setAttr(el,'aria-pressed','true');
      setAttr(el,'style',`${attr(el,'style') ?? ''};outline:2px solid var(--primary,#4f46e5);outline-offset:2px`);
      walk(el,n => { if (['checkbox','radio'].includes(attr(n,'type') ?? '')) setAttr(n,'checked',''); });
    }
    path.delete(item.id);
    return el;
  }
  const result = build(def, instance, previous ? root(previous) : undefined);
  setAttr(result,key,id);
  return serializeOuter(result);
}

export function instanceAt(html: string, elementId?: string) {
  if (!elementId) return;
  const list = listElements(html);
  let node = list.find(el => el.id === elementId);
  while (node) {
    if (node.attrs[marker]) return { element: node, componentId: node.attrs[marker], options: decodeInstance(node.attrs[config]) };
    const parent = node.parentId;
    node = parent ? list.find(el => el.id === parent) : undefined;
  }
}
export function extractComponent(frame: Frame, elementId: string, name: string, library: string): ComponentDef {
  const selected = listElements(frame.html).find(el => el.id === elementId);
  if (!selected || selected.readOnlyReason) throw Error('请选择可编辑的页面元素');
  const el = root(frame.html.slice(selected.start,selected.end));
  el.attrs = el.attrs.filter(a => ![marker,config].includes(a.name));
  const props: Params = {};
  // Carry matching static page rules with a reusable fragment. Do not copy a whole
  // page stylesheet (or its unrelated assets) into another project.
  const styled = /<style\b/i.test(frame.html);
  walk(el, node => {
    const id = attr(node,key);
    if (id && styled && !attr(node,marker)) {
      const rules = Object.entries(inspectStyles(frame.html,id).properties)
        .filter(([name,rule]) => rule.selector !== 'inline' && !rule.inherited && !name.startsWith('--'))
        .map(([name,rule]) => `${name}:${rule.value}${rule.important ? ' !important' : ''}`);
      if (rules.length) setAttr(node,'style',`${rules.join(';')};${attr(node,'style') ?? ''}`);
    }
    node.attrs = node.attrs.filter(a => a.name !== key);
    if (Object.hasOwn(props,'text') || ['script','style'].includes(node.tagName)) return;
    const literal = node.childNodes.find(n => 'value' in n && n.value.trim());
    if (literal && 'value' in literal) {
      props.text = literal.value;
      literal.value = '{{text}}';
    }
  });
  return { id: uid('component'), library, name, html: serializeOuter(el), version: 1, props };
}
function ensureStyle(html: string, rendered: string, sheet: string) {
  if (!rendered.includes('data-ds-bs=') || /<style\b[^>]*\bdata-ds-bootstrap=/i.test(html)) return '';
  if (!sheet) throw Error('本地 Bootstrap 资源不可用');
  return sheet;
}
export function insertInstance(p: Project, frameId: string, def: ComponentDef, options: Instance, sheet: string, id = uid('instance'), replaceId?: string) {
  const frame = getFrame(p,frameId);
  if (!frame || frame.locked) throw Error('请先选择可编辑的画布');
  const stored = p.components.find(c => c.id === def.id);
  const original = replaceId && listElements(frame.html).find(e => e.id === replaceId);
  const rendered = renderInstance(stored ?? def,options,p.components,replaceId ?? id,original ? frame.html.slice(original.start,original.end) : undefined);
  const style = ensureStyle(frame.html,rendered,sheet);
  frame.html = replaceId ? patchElement(frame.html,replaceId,{ outerHTML: style + rendered }) : insertHtml(frame.html,style + rendered);
  if (!stored) p.components.push(structuredClone(def));
}
export function editInstance(p: Project, frameId: string, target: string, options: Instance | null, sheet: string) {
  const frame = getFrame(p,frameId);
  if (!frame || frame.locked) throw Error('请先选择可编辑的画布');
  const current = instanceAt(frame.html, target);
  if (!current) throw Error('找不到组件实例');
  const { element, componentId } = current;
  if (options === null) {
    frame.html = patchElement(frame.html,element.id,{ attrs: { [marker]: null, [config]: null } });
    return;
  }
  const def = p.components.find(c => c.id === componentId);
  if (!def) throw Error('主组件已丢失，可解除关联后继续编辑');
  frame.html = replaceInstance(frame.html,element,def,options,p.components,sheet);
}
function replaceInstance(html: string, el: ElementInfo, def: ComponentDef, opts: Instance, components: ComponentDef[], sheet: string) {
  const rendered = renderInstance(def,opts,components,el.id,html.slice(el.start,el.end));
  return patchElement(html,el.id,{ outerHTML: ensureStyle(html,rendered,sheet) + rendered });
}
export function saveMain(p: Project, next: ComponentDef, sheet = '') {
  const name = next.name.trim();
  if (!name) throw Error('请输入组件名');
  if (p.components.some(c => c.id !== next.id && c.library === next.library && c.name === name)) throw Error('此库已有同名组件');
  const prior = p.components.find(c => c.id === next.id);
  if (prior && prior.version !== next.version) throw Error('主组件已更新，请重新打开编辑');
  const def = structuredClone({ ...next, name, version: (prior?.version ?? 0) + 1 });
  const components = [...p.components.filter(c => c.id !== def.id),def];
  closure(components,def.id);
  for (const variant of ['', ...Object.keys(def.variants ?? {})]) renderInstance(def,{ ...defaults(), variant },components);
  const edits = new Map<Frame,string>();
  // Linked viewports share their root's HTML via the controller, including newly assigned IDs.
  for (const frame of framesOf(p)) {
    if (frame.linkedTo || !frame.html.includes(def.id)) continue;
    let html = frame.html;
    const targets = listElements(html).filter(el => el.attrs[marker] === def.id);
    for (const el of targets.reverse()) html = replaceInstance(html,el,def,decodeInstance(el.attrs[config]),components,sheet);
    if (html !== frame.html) edits.set(frame,html);
  }
  for (const [frame,html] of edits) frame.html = html;
  if (prior) Object.assign(prior,def);
  else p.components.push(def);
}
