import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { mergeProjects, validateProject } from '../src/core'
import { framesOf, getFrame, type Activity, type Project } from '../src/model'
import { nameError, type Destination } from '../src/workspace/home/projects'
import { cleanupSnapshots, createSnapshot, listSnapshots, restoreSnapshot, loadProjectWithStatus, saveProjectAtBaseline, repairProject } from './projects'
import { id as safeId, Root } from './projects/files'
import { conflict } from './projects/transaction'

type Permission = { id: string; path: string }
type Grant = (arg: { kind: 'choose' | 'workspace' | 'check' | 'release'; id?: string }) => Promise<Permission | null>
type Event = import('../src/workspace/storage').Update
type Status = Awaited<ReturnType<typeof loadProjectWithStatus>>
type Starter = import('../src/workspace/storage').Starter
type Entry = Status & { root: Root; permission?: Permission; stop?: () => void }

function damage({ project, issues, baseline }: Status): Event['damage'] {
  if (!issues.length) return
  const [issue] = issues
  const frames = framesOf(project)
  const frame = issues.length === 1 && issue.reason === 'missing'
    ? frames.find(f => !f.linkedTo && issue.path === `frames/${f.id}/index.html`) : undefined
  return { baseline, frameId: frame && !frames.some(f => f.linkedTo === frame.id) ? frame.id : undefined }
}

export class Repository {
  private readonly entries = new Map<string, Entry>()
  private pending = Promise.resolve()
  private closed = false

  constructor(private readonly dataPath: string, private readonly grant: Grant, private readonly emit: (event: Event) => void) {}

  // Serialize map changes across asynchronous permission checks, including watcher callbacks.
  private run<T>(work: () => Promise<T>): Promise<T> {
    const result = this.pending.then(() => { this.active(); return work() })
    this.pending = result.then(() => {}, () => {})
    return result
  }

  private active() {
    if (this.closed) throw Error('项目库已关闭')
  }

  private directory(name: 'projects' | 'forgotten' | 'history') {
    const data = new Root(this.dataPath, true)
    return new Root(data.file(name), true)
  }

  private entry(id: string) {
    const entry = this.entries.get(id)
    if (!entry) throw Error('工程未载入')
    return entry
  }

  private async check(permission?: Permission) {
    this.active()
    if (!permission) return
    const current = await this.grant({ kind: 'check', id: permission.id })
    this.active()
    if (!current || current.id !== permission.id || current.path !== permission.path) throw Error('目录授权已撤销或变更')
  }

  private async access(entry: Entry) {
    try {
      await this.check(entry.permission)
      entry.root.file('project.json') // also pins the original directory identity
    } catch (error) {
      entry.stop?.()
      if (!this.closed && this.entries.delete(entry.project.id)) {
        this.emit({ lostAccess: entry.project.id, message: `目录无法访问：${error}` })
        await this.release(entry.permission)
      }
      throw error
    }
  }

  private async release(permission?: Permission) {
    if (!permission || [...this.entries.values()].some(e => e.permission?.id === permission.id)) return
    try { await this.grant({ kind: 'release', id: permission.id }) }
    catch (error) { this.emit({ message: `撤销目录授权失败：${error}` }) }
  }

  async init(starters: readonly Starter[] = []): Promise<void> {
    return this.run(async () => {
      let local: Root, forgotten: Root
      try {
        local = this.directory('projects')
        forgotten = this.directory('forgotten')
      } catch (error) { this.emit({ message: `无法扫描本地工程目录：${error}` }); return }
      if (starters.length) await this.seed(local, forgotten, starters)
      let names: string[]
      try { names = fs.readdirSync(local.path) } catch (error) { this.emit({ message: `无法扫描本地工程目录：${error}` }); return }
      for (const name of names) {
        this.active()
        try {
          if (name.startsWith('.ds-')) continue
          if (this.entries.has(name) || forgotten.read(safeId(name))) continue
          const root = new Root(local.file(name))
          const status = await loadProjectWithStatus(root.path)
          if (status.project.id !== name) conflict('工程目录与标识不匹配')
          await this.attach({ root, ...status })
        } catch (error) { this.emit({ message: `跳过本地工程 ${name}：${error}` }) }
      }
    })
  }

  // Only adds missing local demo projects, staged privately under the data root
  // and published by rename so a partial write can never be scanned as a project.
  private async seed(local: Root, forgotten: Root, starters: readonly Starter[]) {
    for (const starter of starters) {
      this.active()
      let label = String(starter?.id)
      let staging: string | undefined
      try {
        const id = safeId(starter.id)
        label = id
        if (this.entries.has(id) || forgotten.read(id)) continue
        const target = join(local.path, id)
        if (fs.lstatSync(target, { throwIfNoEntry: false })) continue
        const project = validateProject(starter.create())
        if (project.id !== id) throw Error('示例工程标识不匹配')
        staging = join(local.path, `.ds-seed-${randomUUID()}`)
        fs.mkdirSync(staging, { mode: 0o700 })
        await saveProjectAtBaseline(staging, project)
        try { fs.renameSync(staging, target) }
        catch (error) { if (!fs.lstatSync(target, { throwIfNoEntry: false })) throw error }
      } catch (error) {
        this.emit({ message: `示例工程 ${label} 初始化失败：${error}` })
      } finally {
        if (staging) try { fs.rmSync(staging, { recursive: true, force: true }) } catch { /* Best effort cleanup of our staging directory. */ }
      }
    }
  }

  list(): Project[] {
    return structuredClone([...this.entries.values()].map(e => e.project))
  }

  damages() {
    return Object.fromEntries([...this.entries].filter(([, e]) => e.issues.length).map(([id, e]) => [id, damage(e)]))
  }

  async verify(id: string, refresh = false) {
    return this.run(async () => {
      const entry = this.entry(id)
      if (refresh) {
        // Selection and tools cannot rely on the debounced watcher having run.
        const disk = await this.read(entry)
        if (disk.baseline !== entry.baseline) {
          Object.assign(entry, disk)
          this.publish(entry, '外部修改', undefined, true)
        }
      } else await this.access(entry)
      return structuredClone(entry.project)
    })
  }

  async versions(id: string) {
    return this.run(async () => {
      await this.access(this.entry(id))
      const dir = this.directory('history').path
      const snapshots = (await listSnapshots(dir, id)).filter(s => s.name || s.kind === 'delivery').reverse()
      return Promise.all(snapshots.map(async s => ({ snapshotId: s.id, name: s.name, at: s.createdAt, delivery: s.kind === 'delivery', project: await restoreSnapshot(dir, s.id) })))
    })
  }

  private async attach(entry: Entry) {
    const id = safeId(entry.project.id)
    if (this.entries.has(id)) conflict('工程标识已存在')
    await this.check(entry.permission)
    this.watch(entry)
    this.entries.set(id, entry)
    this.publish(entry)
    return structuredClone(entry.project)
  }

  private publish(entry: Entry, label?: string, activity?: Activity, external = false) {
    const message = entry.issues.length ? `工程文件损坏或缺失，当前只读：${entry.issues.map(i => i.path).join('、')}`
      : entry.recovered ? '已恢复中断的工程写入' : undefined
    this.emit({ project: structuredClone(entry.project), damage: damage(entry), label, activity, message, external })
  }

  async create(p: Project, destination: Destination): Promise<Project | null> {
    const project = validateProject(p)
    return this.run(async () => {
      const id = safeId(project.id)
      if (this.entries.has(id)) conflict('工程标识已存在')
      if (!['local', 'folder', 'workspace'].includes(destination)) throw Error('无效的项目位置')
      const error = nameError(project.name)
      if (error || project.name !== project.name.trim()) throw Error(error || '项目名称首尾不能有空格')
      const permission = destination === 'local' ? undefined :
        await this.grant({ kind: destination === 'workspace' ? 'workspace' : 'choose' })
      if (permission === null) return null
      try {
        const binding = permission && { ...permission }
        await this.check(binding)
        const parent = binding ? new Root(new Root(binding.path).file('design-studio'), true) : this.directory('projects')
        const target = join(parent.path, binding ? project.name : id)
        // Reserve even an empty destination exclusively; never adopt existing contents.
        fs.mkdirSync(target, { mode: 0o700 })
        const root = new Root(target)
        await this.check(binding)
        root.file('project.json')
        const baseline = await saveProjectAtBaseline(root.path, project)
        if (!binding) fs.rmSync(this.directory('forgotten').file(id), { force: true })
        return await this.attach({ root, permission: binding, project, baseline, issues: [], recovered: false })
      } catch (error) { await this.release(permission); throw error }
    })
  }

  async pick(excluded: string[] = []): Promise<Project | null> {
    return this.run(async () => {
      const selected = await this.grant({ kind: 'choose' })
      if (!selected) return null
      const permission = { ...selected }
      try {
        await this.check(permission)
        const root = new Root(permission.path)
        if (!root.read('project.json')) throw Error('请选择完整工程目录')
        const status = await loadProjectWithStatus(root.path)
        if (excluded.includes(status.project.id)) conflict('请先在版本历史中处理此工程的未保存草稿')
        return await this.attach({ root, permission, ...status })
      } catch (error) { await this.release(permission); throw error }
    })
  }

  private async read(entry: Entry) {
    await this.access(entry)
    const status = await loadProjectWithStatus(entry.root.path)
    if (status.project.id !== entry.project.id) conflict('工程标识已变更')
    return status
  }

  private async writable(entry: Entry) {
    const disk = await this.read(entry)
    if (disk.issues.length || entry.issues.length) {
      Object.assign(entry, disk)
      this.publish(entry, '外部修改', undefined, true)
      conflict('工程文件损坏或缺失，只读；修复后请重新载入')
    }
    return disk
  }

  async repair(id: string, frameId: string, snapshotId: string, baseline: string): Promise<Project> {
    return this.run(async () => {
      const entry = this.entry(id)
      if (!frameId || !baseline || entry.baseline !== baseline || damage(entry)?.frameId !== frameId) {
        conflict('仅可修复当前唯一缺失的独立画布，请重新检查')
      }
      const disk = await this.read(entry)
      if (disk.baseline !== baseline || damage(disk)?.frameId !== frameId) conflict('工程已变更，请重新检查')
      const history = this.directory('history').path
      const version = (await listSnapshots(history, id)).find(s => s.id === snapshotId && (s.name || s.kind === 'delivery'))
      if (!version) conflict('请选择本工程的命名或交付版本')
      const source = await restoreSnapshot(history, version.id)
      const frame = getFrame(source, frameId)
      if (source.id !== id || !frame || frame.linkedTo || frame.html.includes('data-ds-id="missing-source"')) conflict('历史画布不可用')
      const next = structuredClone(disk.project)
      getFrame(next, frameId)!.html = frame.html
      next.revision++
      next.updatedAt = Math.max(Date.now(), next.updatedAt + 1)
      await this.access(entry)
      const repaired = await repairProject(entry.root.path, next, disk.project.revision, baseline)
      const reopened = await this.read(entry)
      Object.assign(entry, reopened)
      if (repaired !== reopened.baseline || reopened.issues.length) {
        this.publish(entry, '外部修改', undefined, true)
        conflict('修复后工程再次变更，请重新检查')
      }
      this.publish(entry, '修复缺失画布', undefined, true)
      return structuredClone(entry.project)
    })
  }

  async save(p: Project, base: Project, label: string, activity?: Activity): Promise<Project> {
    let next = validateProject(p)
    const before = validateProject(base)
    return this.run(async () => {
      const entry = this.entry(next.id)
      if (before.id !== next.id || next.revision <= before.revision || before.revision !== entry.project.revision ||
          (activity && (next.revision - 1 !== before.revision || !isDeepStrictEqual(before, entry.project)))) {
        conflict('工程标识或基线版本不匹配')
      }
      const disk = await this.writable(entry)
      if (disk.project.revision < before.revision) conflict('磁盘版本已回退')
      if (!isDeepStrictEqual(before, disk.project)) {
        if (activity) conflict('AI 修改期间工程已变更')
        const merged = mergeProjects(before, next, disk.project)
        if (merged.conflicts.length) conflict(merged.conflicts.join('、'))
        next = merged.project
      }
      await this.access(entry)
      const baseline = await saveProjectAtBaseline(entry.root.path, next, disk.project.revision, disk.baseline)
      Object.assign(entry, { project: next, baseline, recovered: false })
      this.publish(entry, label, activity)
      return structuredClone(next)
    })
  }

  async forget(id: string, removedBy?: string): Promise<void> {
    return this.run(async () => {
      const entry = this.entries.get(id)
      if (!entry) return
      if (!entry.permission) {
        const forgotten = this.directory('forgotten')
        if (!forgotten.read(id)) forgotten.stage(id, Buffer.alloc(0))
      }
      entry.stop?.()
      this.entries.delete(id)
      await this.release(entry.permission)
      this.emit({ removed: id, removedBy })
    })
  }

  async snapshot(id: string, name: string, delivery: boolean, expected?: Project): Promise<string> {
    return this.run(async () => {
      const entry = this.entry(id)
      const disk = await this.writable(entry)
      if (entry.baseline !== disk.baseline || (expected && !isDeepStrictEqual(validateProject(expected), disk.project))) conflict('磁盘工程已变更，请重新载入')
      await this.access(entry)
      return (await createSnapshot(this.directory('history').path, disk.project, { name: name || undefined, kind: delivery ? 'delivery' : 'auto' })).id
    })
  }

  async cleanup(): Promise<unknown> {
    return this.run(() => cleanupSnapshots(this.directory('history').path, 30))
  }

  // watchProject rescans before its callback. Here the asynchronous grant check
  // must precede even a directory rescan, so subscribe non-recursively ourselves.
  private watch(entry: Entry) {
    const watchers: fs.FSWatcher[] = []
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => { clearTimeout(timer); for (const watcher of watchers) watcher.close() }
    const schedule = (_event: string, name: string | null) => {
      if (name?.startsWith('.ds-')) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        void this.run(async () => {
          if (this.entries.get(entry.project.id) !== entry || entry.stop !== stop) return
          await this.access(entry)
          this.watch(entry)
          const status = await this.read(entry)
          if (status.baseline === entry.baseline) return // own writes
          Object.assign(entry, status)
          this.publish(entry, '外部修改', undefined, true)
        }).catch(error => {
          if (!this.closed && this.entries.get(entry.project.id) === entry) this.emit({ message: `工程读取失败，暂停写入：${error}` })
        })
      }, 100)
    }
    function walk(dir: Root) {
      const watcher = fs.watch(dir.path, { persistent: false }, schedule)
      watchers.push(watcher)
      watcher.on('error', () => schedule('error', null))
      for (const item of fs.readdirSync(dir.path, { withFileTypes: true })) {
        if (item.isDirectory() && !item.isSymbolicLink() && !item.name.startsWith('.ds-') && item.name !== '.git') {
          walk(new Root(join(dir.path, item.name)))
        }
      }
    }
    try {
      entry.root.file('project.json')
      walk(entry.root)
      entry.stop?.()
      entry.stop = stop
    } catch (error) { stop(); throw error }
  }

  dispose(): void {
    this.closed = true
    const permissions = new Map<string, Permission>()
    for (const entry of this.entries.values()) {
      entry.stop?.()
      if (entry.permission) permissions.set(entry.permission.id, entry.permission)
    }
    this.entries.clear()
    for (const permission of permissions.values()) void this.release(permission)
  }
}
