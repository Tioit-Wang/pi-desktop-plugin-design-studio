import type { Project } from '../../src/model'
import { hash, json, Root } from './files'
import { pack, unpack, type ProjectIssue } from './format'
import { commit, conflict, exclusive, recover } from './transaction'
import { wrote } from './watch'

export { watchProject } from './watch'
export { createSnapshot, listSnapshots, nameSnapshot, restoreSnapshot, cleanupSnapshots, snapshotUsage } from './snapshots'
export type { Snapshot, SnapshotOptions } from './snapshots'
export type { ProjectIssue } from './format'

const observed = new Map<string, string>()
const key = (root: Root) => process.platform === 'win32' ? root.path.toLowerCase() : root.path
const fingerprint = (files: Map<string, string | null>) => hash(json([...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)))

export async function loadProjectWithStatus(root: string): Promise<{
  project: Project; issues: ProjectIssue[]; recovered: boolean; baseline: string
}> {
  const dir = new Root(root)
  return exclusive(dir, () => {
    const recovered = recover(dir)
    const { project, files, issues } = unpack(dir)
    const baseline = fingerprint(files)
    observed.set(key(dir), baseline)
    return { project, issues, recovered, baseline }
  })
}

export async function loadProject(root: string): Promise<Project> {
  return (await loadProjectWithStatus(root)).project
}

// A separate per-editor baseline keeps a second reader from acknowledging an
// external edit on behalf of a still-dirty first reader of the same revision.
export async function saveProjectAtBaseline(root: string, p: Project, expectedRevision?: number, baseline?: string): Promise<string> {
  return persist(root, p, expectedRevision, baseline, false)
}

// Explicit repair only: never commit the read-only placeholders returned by
// loadProjectWithStatus or overwrite newer edits made after the damage report.
export async function repairProject(root: string, restored: Project, expectedRevision: number, baseline: string): Promise<string> {
  if (!baseline) conflict('缺少修复基线')
  return persist(root, restored, expectedRevision, baseline, true)
}

function persist(root: string, p: Project, expectedRevision: number | undefined, baseline: string | undefined, repair: boolean) {
  const files = pack(p)
  const dir = new Root(root, expectedRevision === undefined)
  const changed = new Set<string>()
  const next = exclusive(dir, () => {
    if (dir.read('snapshots.json')) throw new Error('历史目录不可作为工程目录')
    recover(dir)
    const exists = !!dir.read('project.json')
    if (exists !== (expectedRevision !== undefined)) conflict(exists ? '工程已存在' : '工程已被移除')
    const previous = exists ? unpack(dir) : undefined
    if (previous) {
      if (previous.project.id !== p.id || previous.project.revision !== expectedRevision || p.revision <= previous.project.revision) {
        conflict('标识或版本不匹配 / revision')
      }
      const expected = baseline ?? observed.get(key(dir))
      if (repair && previous.issues.some(({path}) => !files.has(path) || files.get(path)!.includes('data-ds-id="missing-source"'))) {
        conflict('修复内容不完整')
      }
      if ((!repair && previous.issues.length) || (expected === undefined ? previous.external : expected !== fingerprint(previous.files))) {
        conflict('文件缺失、损坏或已被外部修改，请重新载入并合并')
      }
    }
    const hashes = new Map([...files].map(([name, bytes]) => [name, hash(bytes)]))
    for (const name of new Set([...hashes.keys(), ...(previous?.files.keys() ?? [])])) {
      if (hashes.get(name) !== previous?.files.get(name)) changed.add(name)
    }
    commit(dir, previous?.files ?? new Map(), files)
    const result = fingerprint(hashes)
    observed.set(key(dir), result)
    return result
  })
  wrote(dir, changed)
  return next
}

export async function saveProject(root: string, p: Project, expectedRevision?: number): Promise<void> {
  await saveProjectAtBaseline(root, p, expectedRevision)
}
