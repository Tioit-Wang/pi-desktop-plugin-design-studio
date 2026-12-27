import type { Asset, Board, ComponentDef, Frame, Project } from '../../src/model'
import { validateProject } from '../../src/core/validate'
import { hash, id, json, Root, text } from './files'

const format = 'design-studio/1'
const extensions: Record<string, string> = {
  'image/png': 'png', 'image/jpg': 'jpg', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
  'image/avif': 'avif', 'image/svg+xml': 'svg', 'image/bmp': 'bmp', 'image/x-icon': 'ico',
  'font/woff': 'woff', 'font/woff2': 'woff2', 'font/ttf': 'ttf', 'font/otf': 'otf',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/ogg': 'ogv',
}
function assetPath(key: string, header: string) {
  const match = /^data:([a-z\d+.-]+\/[a-z\d+.-]+)(?:;[\w+=.:-]+)*,$/i.exec(header)
  if (!match) throw new Error('素材必须为 data URL')
  return `assets/${id(key)}.${extensions[match[1].toLowerCase()] ?? 'bin'}`
}

function decode(data: string) {
  const header = data.slice(0, data.indexOf(',') + 1)
  const payload = data.slice(header.length)
  if (/;base64,$/i.test(header)) {
    const bytes = Buffer.from(payload, 'base64')
    if (bytes.toString('base64').replace(/=+$/, '') !== payload.replace(/={1,2}$/, '')) throw new Error('损坏的 base64 素材')
    return { header, bytes, encoding: payload.endsWith('=') ? 'base64' : 'unpadded' }
  }
  return { header, bytes: Buffer.from(decodeURIComponent(payload)), encoding: payload.includes('%') ? 'uri' : 'raw' }
}
function encode(header: string, encoding: string, bytes: Buffer) {
  if (encoding === 'base64') return header + bytes.toString('base64')
  if (encoding === 'unpadded') return header + bytes.toString('base64').replace(/=+$/, '')
  if (encoding === 'uri') return header + encodeURIComponent(text(bytes))
  if (encoding === 'raw') return header + text(bytes)
  throw new Error('未知素材编码')
}

const parts = {
  tokens: 'design-system/tokens.json', libraries: 'libraries/index.json', data: 'mock-data/data.json',
  links: 'prototypes/links.json', flows: 'prototypes/flows.json', components: 'components/index.json', design: 'DESIGN.md',
}
const boardFile = (key: string) => `boards/${id(key)}/board.json`
const frameFile = (key: string) => `frames/${id(key)}/index.html`
const componentFile = (key: string) => `components/${id(key)}/index.html`
const itemFile = (key: string) => `annotations/${id(key)}.json`

// Resolve only references to declared local assets, not URLs found by traversing
// the file system. Retain HTML formatting, inline styles and source positions.
function replace(source: string, refs: Map<string, string>) {
  for (const [from, to] of [...refs].sort(([a], [b]) => b.length - a.length)) {
    source = source.replaceAll(from, (match, offset: number) => {
      const end = offset + match.length
      return end === source.length || /[\s'"`)>,;]/.test(source[end]) ? to : match
    })
  }
  return source
}
function sources(frames: Pick<Frame, 'id' | 'linkedTo'>[]) {
  const byId = new Map(frames.map(frame => [frame.id, frame]))
  return (frame: Pick<Frame, 'id' | 'linkedTo'>) => {
    const visited = new Set<string>()
    while (frame.linkedTo) {
      if (visited.has(frame.id) || !byId.has(frame.linkedTo)) throw new Error('关联画布无效')
      visited.add(frame.id)
      frame = byId.get(frame.linkedTo)!
    }
    return frameFile(frame.id)
  }
}
export function pack(project: Project) {
  if (project.version !== 1) throw new Error('不支持的工程版本 / version')
  const { boards, assets, components, design, tokens, data, links, flows, libraries, ...meta } = validateProject(project)
  id(meta.id)
  const files = new Map<string, Buffer>()
  const used = new Set<string>()
  function put(file: string, value: Buffer) {
    if (used.has(file.toLowerCase())) throw new Error(`重复路径: ${file}`)
    used.add(file.toLowerCase())
    files.set(file, value)
    return file
  }
  const refs = new Map<string, string>()
  const assetIndex = assets.map(({ data, ...asset }) => {
    const { bytes, header, encoding } = decode(data)
    const path = put(assetPath(asset.id, header), bytes)
    if (!refs.has(data)) refs.set(data, `../../${path}`)
    return { ...asset, path, mediaType: header.slice(5, -1), encoding }
  })
  const html = (source: string) => Buffer.from(replace(source, refs))
  const frameSource = sources(boards.flatMap(b => b.frames))
  const boardIndex = boards.map(({ frames, items, ...board }) => {
    const entries = frames.map(({ html: source, ...frame }) => {
      const path = frameSource(frame)
      if (!frame.linkedTo) put(path, html(source))
      return { ...frame, source: path }
    })
    const annotations = put(itemFile(board.id), json(items))
    return { id: board.id, path: put(boardFile(board.id), json({ ...board, frames: entries, annotations })) }
  })
  const componentIndex = components.map(({ html: source, ...component }) => ({
    ...component, source: put(componentFile(component.id), html(source)),
  }))
  put(parts.components, json(componentIndex))
  put(parts.design, Buffer.from(design))
  for (const [key, value] of Object.entries({ tokens, data, links, flows, libraries })) put(parts[key as keyof typeof parts], json(value))
  const checksums = Object.fromEntries([...files].map(([key, value]) => [key, hash(value)]))
  put('project.json', json({ ...meta, format, boards: boardIndex, assets: assetIndex, ...parts, checksums }))
  return files
}

export type ProjectIssue = { path: string; reason: 'missing' | 'invalid' }
export type Disk = { project: Project; files: Map<string, string | null>; issues: ProjectIssue[]; external: boolean }
export function unpack(root: Pick<Root, 'read'>): Disk {
  const files = new Map<string, string | null>()
  const issues: ProjectIssue[] = []
  const loaded = new Map<string, string>()
  function read(file: string) {
    const data = root.read(file)
    files.set(file, data ? hash(data) : null)
    return data
  }
  function required(file: string) {
    const data = read(file)
    if (!data) throw new Error(`缺少工程文件: ${file}`)
    return data
  }
  function checked(path: unknown, expected: string) {
    if (path !== expected) throw new Error(`非法工程路径 / unsafe path: ${expected}`)
    return expected
  }
  function parse(file: string) { return JSON.parse(text(required(file)).replace(/^\uFEFF/, '')) }
  const index = parse('project.json')
  if (index.format === undefined) {
    const project = validateProject(index)
    return { project, files, issues, external: false }
  }
  if (index.format !== format || index.version !== 1) throw new Error('不支持的工程版本 / version')
  const { format: _, checksums, boards, assets, design, tokens, data, links, flows, libraries, components, ...meta } = index
  for (const [key, path] of Object.entries(parts)) checked(index[key], path)
  const refs = new Map<string, string>()
  const assetRows = assets.map(({ path, mediaType, encoding, ...asset }: Omit<Asset, 'data'> & {path: string; mediaType: string; encoding: string}) => {
    const header = `data:${mediaType},`
    const bytes = read(checked(path, assetPath(asset.id, header)))
    let data = ''
    if (!bytes) issues.push({ path, reason: 'missing' })
    else {
      try {
        data = encode(header, encoding, bytes)
        refs.set(`../../${path}`, data)
      } catch { issues.push({ path, reason: 'invalid' }) }
    }
    return { ...asset, data }
  })
  function source(path: string) {
    if (loaded.has(path)) return loaded.get(path)!
    const bytes = read(path)
    let result: string
    try {
      if (!bytes) throw new Error('missing')
      result = replace(text(bytes), refs)
    } catch {
      issues.push({ path, reason: bytes ? 'invalid' : 'missing' })
      result = `<main data-ds-id="missing-source">源文件缺失或损坏：${path}</main>`
    }
    loaded.set(path, result)
    return result
  }
  type Layout = Omit<Board, 'items' | 'frames'> & {annotations: string; frames: (Omit<Frame, 'html'> & {source: string})[]}
  const layouts: Layout[] = boards.map((row: {id: string; path: string}) => {
    const layout = parse(checked(row.path, boardFile(row.id)))
    if (layout.id !== row.id) throw new Error('画板标识不一致')
    return layout
  })
  const frameSource = sources(layouts.flatMap(b => b.frames))
  const project = validateProject({
    ...meta, assets: assetRows, design: text(required(design)), libraries: parse(libraries),
    tokens: parse(tokens), data: parse(data), flows: parse(flows), links: parse(links),
    components: parse(components).map(({ source: path, ...component }: Omit<ComponentDef, 'html'> & {source: string}) =>
      ({ ...component, html: source(checked(path, componentFile(component.id))) })),
    boards: layouts.map(({ annotations, frames, ...board }) => ({
      ...board, items: parse(checked(annotations, itemFile(board.id))),
      frames: frames.map(({ source: path, ...frame }) => ({ ...frame, html: source(checked(path, frameSource(frame))) })),
    })),
  })
  const external = [...files].some(([path, digest]) => path !== 'project.json' && digest !== checksums?.[path])
  return { project, files, issues, external }
}
