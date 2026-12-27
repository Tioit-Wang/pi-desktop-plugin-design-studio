import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { validateProject } from '../../src/core/validate'
import type { Project } from '../../src/model'
import { hash, id, json, Root, text } from './files'
import { pack, unpack } from './format'
import { atomic, exclusive } from './transaction'

export type SnapshotOptions = { name?: string; kind?: 'auto' | 'delivery' | 'trash' }
export type Snapshot = { id: string; projectId: string; revision: number; createdAt: number; name?: string; kind: 'auto' | 'delivery' | 'trash' }
type Entry = Snapshot & { files: Record<string, string> }
const catalog = 'snapshots.json'
const object = (digest: string) => {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('无效快照引用')
  return `objects/${digest}`
}
function metadata({files: _, ...info}: Entry): Snapshot { return info }
function nameOf(value: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 200) throw new Error('版本名无效')
  return value.trim()
}
// The caller supplies an independently authorized history directory, never
// derived from a project name or its parent. Files are immutable and shared.
function store<T>(storageRoot: string, fn: (root: Root, entries: Entry[]) => T): T {
  const root = new Root(storageRoot, true)
  if (root.read('project.json')) throw new Error('请使用独立的历史目录')
  return exclusive(root, () => {
    const data = root.read(catalog)
    const index = data ? JSON.parse(text(data)) : {version: 1, entries: []}
    if (index.version !== 1 || !Array.isArray(index.entries)) throw new Error('不支持的快照版本')
    for (const item of index.entries as Entry[]) {
      id(item.id); id(item.projectId)
      if (!Number.isSafeInteger(item.createdAt) || !['auto','delivery','trash'].includes(item.kind) || !item.files['project.json']) {
        throw new Error('快照目录损坏')
      }
      for (const digest of Object.values(item.files)) object(digest)
    }
    return fn(root, index.entries)
  })
}
const publish = (root: Root, entries: Entry[]) => atomic(root, catalog, json({ version: 1, entries }))
function find(entries: Entry[], key: string) {
  const entry = entries.find(e => e.id === key)
  if (!entry) throw new Error('找不到指定快照')
  return entry
}

export async function createSnapshot(storageRoot: string, project: Project, options: SnapshotOptions = {}): Promise<Snapshot> {
  const files = pack(project)
  const kind = options.kind ?? 'auto'
  if (!['auto','delivery','trash'].includes(kind)) throw new Error('无效快照类型')
  const entry: Entry = { id: randomUUID(), projectId: project.id, revision: project.revision, kind, createdAt: Date.now(), files: {} }
  if (options.name !== undefined) entry.name = nameOf(options.name)
  return store(storageRoot, (root, entries) => {
    for (const [path, bytes] of files) {
      const digest = hash(bytes)
      const file = object(digest)
      const previous = root.read(file)
      if (!previous) atomic(root, file, bytes)
      else if (hash(previous) !== digest) throw new Error('历史对象已损坏')
      entry.files[path] = digest
    }
    publish(root, [entry, ...entries])
    return metadata(entry)
  })
}
export async function listSnapshots(storageRoot: string, projectId?: string): Promise<Snapshot[]> {
  return store(storageRoot, (_, entries) => entries.filter(e => projectId === undefined || e.projectId === projectId).map(metadata))
}
export async function nameSnapshot(storageRoot: string, snapshotId: string, name: string): Promise<Snapshot> {
  return store(storageRoot, (root, entries) => {
    const entry = find(entries, snapshotId)
    entry.name = nameOf(name)
    publish(root, entries)
    return metadata(entry)
  })
}

// Return a draft, not a disk write. The caller owns undo grouping, validation
// against its live revision, and explicit choice of destination for trash.
export async function restoreSnapshot(storageRoot: string, snapshotId: string, current?: Project, frameId?: string): Promise<Project> {
  const saved = store(storageRoot, (root, entries) => {
    const entry = find(entries, snapshotId)
    const disk = unpack({read(file) {
      const digest = entry.files[file]
      const data = root.read(object(digest))
      if (!data || hash(data) !== digest) throw new Error(`快照依赖缺失或损坏: ${file}`)
      return data
    }})
    if (disk.external || disk.issues.length || entry.projectId !== disk.project.id || entry.revision !== disk.project.revision) {
      throw new Error('快照不完整')
    }
    return disk.project
  })
  if (!current && !frameId) return saved
  if (!current || current.id !== saved.id) throw new Error('恢复目标工程不一致')
  const next = frameId ? validateProject(current) : saved
  if (frameId) {
    const source = saved.boards.flatMap(b => b.frames).find(f => f.id === frameId)
    const target = next.boards.find(b => b.frames.some(f => f.id === frameId))
    if (!source || !target) throw new Error('找不到要恢复的画布')
    if (source.linkedTo || next.boards.some(b => b.frames.some(f => f.linkedTo === frameId))) throw new Error('关联画布需一并恢复')
    if (source.sectionId && !target.items.some(i => i.id === source.sectionId)) throw new Error('缺失分区依赖')
    target.frames[target.frames.findIndex(f => f.id === frameId)] = source
    for (const asset of saved.assets) {
      if (!source.html.includes(asset.data)) continue
      const exist = next.assets.find(a => a.id === asset.id)
      if (exist && exist.data !== asset.data) throw new Error(`素材版本冲突: ${asset.id}`)
      if (!exist) next.assets.push(asset)
    }
  }
  next.revision = current.revision + 1
  next.updatedAt = Date.now()
  return validateProject(next)
}

function references(entries: Entry[]) {
  const refs = new Map<string, number>()
  for (const entry of entries) for (const digest of Object.values(entry.files)) refs.set(digest, (refs.get(digest) ?? 0) + 1)
  return refs
}
export async function snapshotUsage(storageRoot: string) {
  return store(storageRoot, (root, entries) => {
    const refs = references(entries)
    let bytes = 0
    for (const digest of refs.keys()) bytes += fs.statSync(root.file(object(digest))).size
    return { bytes, snapshots: entries.length, objects: refs.size, references: Object.fromEntries(refs) }
  })
}
export async function cleanupSnapshots(storageRoot: string, retentionDays = 30) {
  if (!Number.isSafeInteger(retentionDays) || retentionDays < 0) throw new Error('无效保留天数')
  const cutoff = Date.now() - retentionDays * 86400000
  return store(storageRoot, (root, entries) => {
    const keep = entries.filter(e => e.name || e.kind === 'delivery' || e.createdAt > cutoff)
    const refs = references(keep)
    const unused = [...references(entries).keys()].filter(digest => !refs.has(digest))
    // Preflight all candidates and only unlink content-addressed objects that
    // this catalog actually owned. Never traverse or delete unknown files.
    for (const digest of unused) {
      const data = root.read(object(digest))
      if (data && hash(data) !== digest) throw new Error('清理目标已变更')
    }
    if (keep.length !== entries.length) publish(root, keep)
    let bytes = 0
    for (const digest of unused) {
      const data = root.read(object(digest))
      if (data && hash(data) === digest) { fs.unlinkSync(root.file(object(digest))); bytes += data.length }
    }
    return { removed: entries.length - keep.length, bytes }
  })
}
