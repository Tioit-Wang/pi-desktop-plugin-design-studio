import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { tsImport } from 'tsx/esm/api'
import ts from 'typescript'

const root = join(import.meta.dirname, '..')
const read = path => readFileSync(join(root, path), 'utf8')
const json = path => JSON.parse(read(path))
const check = (ok, reason) => { if (!ok) throw Error(`Design Studio NOTICE: ${reason}`) }
const original = '随插件使用，可编辑及导出设计'
const selections = new Map([
  ['lucide-react:ISC', 'ISC AND MIT'],
])

export function selectLicense(name, license) {
  check(name !== 'jspdf', 'jsPDF embedded code requires a new redistribution review')
  const choice = selections.get(`${name}:${license}`)
  if (choice) return choice
  check(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause'].includes(license), `${name}: unreviewed license ${license}`)
  return license
}

function dependencyNotices(pkg) {
  const { packages } = json('package-lock.json')
  const dependencies = [], sections = [], blockers = []
  check(isDeepStrictEqual(pkg.dependencies, packages[''].dependencies), 'stale lockfile')
  // npm's production graph includes installed optional/peer packages, types and nested copies.
  const paths = Object.keys(packages).filter(k => k && !packages[k].dev).sort()
  for (const path of paths) {
    const lock = packages[path]
    check(/^(?:node_modules\/(?:@[\w.-]+\/)?[\w-][\w.-]*\/?)+$/.test(path) && !lock.link, `invalid package path ${path}`)
    const meta = json(`${path}/package.json`)
    const { name, version, license } = meta
    check(name === path.split('node_modules/').at(-1) && version && version === lock.version && license === lock.license && lock.integrity && lock.resolved?.startsWith('https://registry.npmjs.org/'), `lock mismatch ${path}`)
    for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      check(isDeepStrictEqual(meta[key] ?? {}, lock[key] ?? {}), `dependency mismatch ${path}:${key}`)
      for (const name of Object.keys(meta[key] ?? {})) {
        let parent = path, resolved
        while (true) {
          const candidate = `${parent ? parent + '/' : ''}node_modules/${name}`
          if (Object.hasOwn(packages, candidate)) { resolved = candidate; break }
          if (!parent) break
          parent = parent.split('node_modules/').slice(0, -1).join('node_modules/').replace(/\/$/, '')
        }
        const optional = key === 'peerDependencies' && meta.peerDependenciesMeta?.[name]?.optional
        check(resolved ? paths.includes(resolved) : optional, `unaccounted dependency ${path}: ${name}`)
      }
    }
    const selected = selectLicense(name, license)
    const files = readdirSync(join(root, path)).filter(f => /^(?:licen[cs]e|copying|notice|copyright)(?:[.-].*)?$/i.test(f)).sort()
    const texts = files.map(f => {
      const text = read(`${path}/${f}`)
      check(text.trim() && !/\b[AL]?GPL\b|GNU (?:Affero |Lesser )?General Public License/i.test(text), `unreviewed ${path}/${f}`)
      return `${f}\n${text}`
    })
    const terms = texts.join('\n')
    check(/copyright/i.test(terms) && /warrant|liab/i.test(terms) && terms.length > 700, `missing license text ${path}`)
    if (selected.includes('MIT')) check(/permission is hereby granted/i.test(terms), `missing MIT ${name}`)
    const changes = name === 'bootstrap' ? 'Scoped CSS subset; :root adapted to :scope. No Bootstrap JS.'
      : name === 'lucide-react' ? 'Selected SVGs; accessibility labels adjusted on insertion.' : 'No upstream source edits declared; bundling/minification may apply.'
    const id = `${name}@${version}`
    dependencies.push({ id, name, version, path, source: lock.resolved, integrity: lock.integrity, license, selected, files, changes })
    sections.push(`${id} (${path})\n${lock.resolved}\nDeclared: ${license}; selected: ${selected}\n${changes}\n\n${texts.join('\n\n')}`)
  }
  for (const name of Object.keys(pkg.dependencies)) check(paths.includes(`node_modules/${name}`), `missing ${name}`)
  return { dependencies, sections, blockers }
}

// The picker is a TSX module with Vite-only ?raw imports. Read literal tuples, never run its UI.
function picker() {
  const file = 'src/resources/assets/catalog.tsx'
  const ast = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const entries = ast.statements.filter(ts.isVariableStatement).flatMap(s => [...s.declarationList.declarations])
  function array(name) {
    const node = entries.find(n => n.name.getText() === name)?.initializer
    check(node && ts.isArrayLiteralExpression(node) && node.elements.length, `review ${file}:${name}`)
    return node.elements
  }
  const icons = array('icons').map(row => {
    const [symbol, zh, en] = row.elements
    check(ts.isIdentifier(symbol) && ts.isStringLiteral(zh) && ts.isStringLiteral(en), 'invalid icon')
    return { id: symbol.text, zh: zh.text, en: en.text }
  })
  const fonts = array('fonts').map(f => { check(ts.isStringLiteral(f), 'invalid font reference'); return f.text })
  return { file, icons, fonts }
}

function expertResources() {
  const manifest = json('expert/manifest.json'), version = manifest.latest
  const { promptFile, skills, roles, subagents } = manifest.versions[version]
  check(promptFile === 'expert/prompt.md' && read(promptFile).trim(), 'missing expert prompt')
  const shared = { version, source: 'Design Studio 原创', license: '随插件供宿主加载；未另授独立再发行许可', offline: true,
    editing: '内置文本只读；调用模型由宿主提供，不保证离线推理', mode: 'host-text' }
  const resources = [{ ...shared, id: manifest.id, name: manifest.label, kind: 'expert', file: promptFile, roles: subagents.local.map(r => r.name) }]
  const files = readdirSync(join(root, 'expert/skills')).map(f => `expert/skills/${f}`)
  check(isDeepStrictEqual(files.sort(), [...skills].sort()), 'expert skill list mismatch')
  for (const [role, spec] of Object.entries(roles)) {
    check((role === 'main' || resources[0].roles.includes(role)) && spec.skills.every(s => skills.includes(s)), `invalid role ${role}`)
  }
  for (const file of skills) {
    const text = read(file), name = /^name:\s*(ds-[\w-]+)\s*$/m.exec(text)?.[1]
    const description = /^description:\s*(.+)$/m.exec(text)?.[1]
    const assigned = Object.keys(roles).filter(r => roles[r].skills.includes(file))
    check(name && description && assigned.length, `invalid skill ${file}`)
    resources.push({ ...shared, id: name, name, kind: 'skill', file, roles: assigned, coverage: description.trim() })
  }
  return resources
}

async function builtins(dependencies) {
  const load = file => tsImport(`../${file}`, import.meta.url)
  const { inventory } = await load('src/resources/templates/packages.ts')
  const { kits, catalog, bootstrapSheet } = await load('src/components/catalog.ts')
  const { templates, guides } = await load('src/resources/templates.ts')
  const { platforms, styles, specimen } = await load('src/resources/styles/catalog.ts')
  const { file, icons, fonts } = picker()
  const resources = [], seen = new Set()
  function add(id, kind, file, editing, details = {}) {
    const row = inventory.find(r => r.id === id)
    check(row?.name && row.version && row.coverage && row.offline === true, `missing resource ${id}`)
    const external = id === 'kit-bootstrap' ? 'bootstrap' : id === 'lucide' ? 'lucide-react' : null
    if (external) {
      const dep = dependencies.find(d => d.path === `node_modules/${external}`)
      check(dep && row.source === external && row.version === dep.version && row.license === (external === 'bootstrap' ? 'MIT' : 'ISC / MIT'), `license/version mismatch ${id}`)
      details.dependency = dep.id
    } else check(row.source === 'Design Studio 原创' && row.license === original, `unreviewed resource ${id}`)
    resources.push({ ...row, kind, file, editing, ...details })
  }
  for (const kit of kits) {
    const bs = kit.id === 'bootstrap'
    const mode = bs ? 'official-css-subset' : kit.id === 'native' ? 'browser-html' : 'html-adaptation'
    const components = catalog(kit).map(c => {
      check(c.html && c.library === kit.name && c.id.startsWith(`kit-${kit.id}-`), `invalid component ${c.id}`)
      return { id: c.id, name: c.name, mode, version: c.version, properties: Object.keys(c.props), variants: Object.keys(c.variants) }
    })
    check(components.length && new Set(components.map(c => c.id)).size === components.length, `invalid kit ${kit.id}`)
    if (bs) {
      const dir = 'node_modules/bootstrap'
      const sheet = bootstrapSheet(read(`${dir}/dist/css/bootstrap.css`), read(`${dir}/LICENSE`), json(`${dir}/package.json`).version)
      const selectors = catalog(kit).flatMap(c => [c.html, ...Object.values(c.variants)])
        .flatMap(html => [...html.matchAll(/class="([^"]+)"/g)].flatMap(match => match[1].split(/\s+/)))
      check(selectors.length && selectors.every(name => sheet.includes(`.${name}`)), 'missing Bootstrap style')
    }
    add(`kit-${kit.id}`, 'kit', 'src/components/catalog.ts', 'HTML/CSS、实例参数和可用变体', { mode, components, platform: kit.platform,
      export: bs ? '保留内联 @scope 样式及 MIT 声明，需浏览器支持 @scope；无 JS 插件' : 'HTML/CSS；无第三方组件运行时' })
  }
  for (const t of templates) {
    const p = t.create(), frames = p.boards.flatMap(b => b.frames)
    check(frames.length && frames.every(f => f.html && !/(?:src|href)\s*=\s*['"](?:https?:)?\/\/|@import\b|url\(\s*['"]?(?:https?:)?\/\//i.test(f.html)), `external or empty template ${t.id}`)
    check(platforms.some(s => s.id === p.platform) && styles.some(s => s.id === p.style), `invalid template references ${t.id}`)
    add(t.id, 'template', 'src/resources/templates.ts', '副本中的 HTML/CSS、画布和交互', { platform: p.platform, style: p.style, frames: frames.map(f => f.name), links: p.links.length })
  }
  for (const g of guides) {
    check(g.text.trim(), `empty guide ${g.id}`)
    add(g.id, 'guide', 'src/resources/templates.ts', '可复制编辑提示词，不含模型')
  }
  for (const p of platforms) add(p.id, 'platform', 'resources/platforms.json', '画布尺寸、安全区和间距变量', { metrics: p })
  for (const s of styles) {
    check(specimen(platforms[0], s).trim(), `empty style ${s.id}`)
    add(s.id, 'style', 'src/resources/styles/catalog.ts', 'HTML/CSS 样板及项目变量', { tokens: s.tokens })
  }
  add('lucide', 'icons', file, '内联 SVG，保留 ISC 与 Feather MIT 许可', { icons })
  check(resources.length === inventory.length, 'inventory coverage mismatch')
  resources.push(...expertResources())
  for (const r of resources) {
    check(r.id && !seen.has(r.id) && r.source && r.version && r.license && r.editing && r.offline, `duplicate or incomplete ${r.id}`)
    seen.add(r.id)
    r.origin = 'builtin'
  }
  return { resources, fontReferences: { file, fonts, bundled: false, editing: '仅 CSS 字体族引用；需本机安装或回退，未授予字体打包权' } }
}

export async function writeLicenses(runtimeDir) {
  const pkg = json('package.json')
  const { dependencies, sections, blockers } = dependencyNotices(pkg)
  const matrix = { schemaVersion: 1, plugin: pkg.name, version: pkg.version, releaseBlockers: blockers,
    ...await builtins(dependencies), extensions: [], dependencies }
  const notice = [`${pkg.name} ${pkg.version} — Third-party notices`, ...blockers.map(b => `RELEASE BLOCKER: ${b}`),
    'Production dependency closure (including optional/peer and type packages). Inclusion does not imply every module is bundled.',
    'Built-in resource permissions and coverage: resources.json. No system font files or user extensions included.', ...sections].join('\n\n===========================================================================\n\n')
  mkdirSync(runtimeDir, { recursive: true })
  writeFileSync(join(runtimeDir, 'NOTICE.txt'), notice + '\n')
  writeFileSync(join(runtimeDir, 'resources.json'), JSON.stringify(matrix, null, 2) + '\n')
  for (const blocker of blockers) console.warn(`Design Studio RELEASE BLOCKER: ${blocker}`)
  return matrix
}
