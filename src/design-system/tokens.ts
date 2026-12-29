import type { Project } from '../model';
import { authorData, setAuthorData } from '../prototype/data';

export const layers = ['基础', '语义', '组件'] as const;
export type Layer = typeof layers[number];
export type Variable = { key: string; layer: Layer; value: string };
export type Theme = { name: string; variables: Variable[] };
type System = { active: string; themes: Theme[] };
const validKey = /^[A-Za-z_][\w-]*$/;
const alias = /\{([\w-]+)\}|var\(\s*--([\w-]+)\s*(?:,\s*([^()]+))?\)/g;

/** Keep the editable graph separate from the flat values consumed by the renderer. */
export function resolveVariables(variables: Variable[]): Record<string, string> {
  const index = new Map<string, Variable>();
  for (const variable of variables) {
    const { key, layer, value } = variable;
    if (!validKey.test(key) || Object.hasOwn(Object.prototype, key) || !layers.includes(layer)) throw Error(`无效变量名或层级：${key}`);
    if (index.has(key)) throw Error(`重复变量：${key}`);
    if (!value.trim() || /[;<>\\]|\/\*|url\s*\(/i.test(value)) throw Error(`无效变量值：${key}`);
    index.set(key, variable);
  }
  const result: Record<string, string> = {};
  const open = new Set<string>();
  function resolve(key: string): string {
    if (Object.hasOwn(result, key)) return result[key];
    if (open.has(key)) throw Error(`循环引用：${key}`);
    const item = index.get(key)!;
    open.add(key);
    const value = item.value.trim().replace(alias, (_, a: string, b: string, fallback?: string) => {
      const name = a || b;
      const target = index.get(name);
      if (!target && fallback?.trim()) return fallback.trim();
      if (!target) throw Error(`变量 ${key} 缺少引用：${name}`);
      if (layers.indexOf(target.layer) > layers.indexOf(item.layer)) throw Error(`${key} 不能反向引用 ${target.layer} 层`);
      return resolve(name);
    });
    if (/[{}]|var\s*\(/i.test(value)) throw Error(`引用格式错误：${key}`);
    open.delete(key);
    return result[key] = value;
  }
  for (const key of index.keys()) resolve(key);
  return result;
}

export function readSystem(project: Project): System {
  const stored = authorData(project,'dsVariables') as System | undefined;
  const themes = Array.isArray(stored?.themes) ? stored.themes.filter(t => t && typeof t.name === 'string' && Array.isArray(t.variables) && t.variables.every(v => v && typeof v.key === 'string' && typeof v.value === 'string' && layers.includes(v.layer))) : [];
  const current = themes.find(t => t.name === stored?.active) ?? { name: '默认', variables: [] };
  let previous: Record<string, string> = {};
  try { previous = resolveVariables(current.variables); } catch { /* Rebuild an invalid imported graph from the flat tokens. */ }
  // Respect independent changes made by the inspector, an agent or a style pack.
  const existing = new Map(current.variables.map(v => [v.key, v]));
  const variables = Object.entries(project.tokens).map(([key, value]) => {
    const prior = existing.get(key);
    return prior && previous[key] === value ? prior : { key, value, layer: prior?.layer ?? layers[0] };
  });
  const other = themes.filter(t => t.name !== current.name);
  return { active: current.name, themes: [{ name: current.name, variables }, ...other] };
}

export function applyTheme(project: Project, theme: Theme) {
  const name = theme.name.trim();
  if (!name) throw Error('请输入主题名');
  const tokens = resolveVariables(theme.variables);
  const { themes } = readSystem(project);
  setAuthorData(project,'dsVariables',{ active: name, themes: [{ name, variables: structuredClone(theme.variables) }, ...themes.filter(t => t.name !== name)] });
  project.tokens = tokens;
}

export function brandVariables(source: Variable[], color: string): Variable[] {
  const brand: Variable[] = [
    { key: 'brand-500', layer: '基础', value: color },
    { key: 'primary', layer: '语义', value: '{brand-500}' },
    { key: 'button-bg', layer: '组件', value: '{primary}' },
  ];
  return [...source.filter(v => !brand.some(b => b.key === v.key)), ...brand];
}
