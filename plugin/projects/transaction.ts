import * as fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { hash, json, Root, text } from './files'
import { unpack } from './format'

const journal = '.ds-pending.json'
const lock = '.ds-lock'
export function conflict(reason: string): never {
  throw Object.assign(new Error(`工程冲突 / conflict: ${reason}`), { code: 'PROJECT_CONFLICT' })
}

// All cooperating writers, including other plugin processes, use the same lock.
// The exclusive section is synchronous. An interrupted process leaves a PID for recovery.
export function exclusive<T>(root: Root, work: () => T): T {
  const owner = root.read(lock)
  if (owner) {
    const pid = Number(text(owner))
    if (!Number.isSafeInteger(pid) || pid < 1) conflict('锁文件损坏，请检查目录')
    try { process.kill(pid, 0); conflict('目录正在使用') }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error }
    fs.unlinkSync(root.file(lock))
  }
  root.stage(lock, Buffer.from(String(process.pid)))
  try { return work() } finally { fs.unlinkSync(root.file(lock)) }
}

export function atomic(root: Root, file: string, data: Buffer, guard?: () => void) {
  const temp = `.ds-${randomUUID()}.tmp`
  root.stage(temp, data)
  try {
    const target = root.file(file, true)
    guard?.()
    fs.renameSync(root.file(temp), target)
    root.syncParent(file)
  } finally {
    const path = root.file(temp)
    if (fs.existsSync(path)) fs.unlinkSync(path)
  }
}

type Entry = { path: string; before: string | null; content: string | null }
const managed = /^(?:project\.json|DESIGN\.md|(?:libraries|components)\/index\.json|design-system\/tokens\.json|mock-data\/data\.json|prototypes\/(?:links|flows)\.json|annotations\/[\w-]+\.json|boards\/[\w-]+\/board\.json|(?:frames|components)\/[\w-]+\/index\.html|assets\/[\w-]+\.[a-z\d]+)$/
const digest = (data?: Buffer) => data ? hash(data) : null
function check(root: Root, path: string, expected: string | null) {
  if (digest(root.read(path)) !== expected) conflict(`外部文件已更改: ${path}`)
}

// The prepared record is the commit point. Each entry has only two permitted
// states: original digest or intended digest. Never replay over a third version.
function replay(root: Root, entries: Entry[], restoring = false) {
  if (!Array.isArray(entries) || entries.at(-1)?.path !== 'project.json') throw new Error('恢复记录不完整')
  const paths = new Set<string>()
  const pending = []
  const overlay = new Map<string, Buffer | undefined>()
  for (const { path, before, content } of entries) {
    if (typeof path !== 'string' || !managed.test(path) || paths.has(path.toLowerCase()) ||
        (content !== null && typeof content !== 'string')) throw new Error('非法恢复记录')
    paths.add(path.toLowerCase())
    const current = digest(root.read(path))
    const next = content === null ? undefined : Buffer.from(content, 'base64')
    if (content !== null && next?.toString('base64') !== content) throw new Error('恢复内容编码损坏')
    overlay.set(path, next)
    if (current === digest(next)) continue
    if (current !== before) conflict(`恢复期间检测到外部更改: ${path}`)
    pending.push({ path, before, next })
  }
  if (restoring) {
    // Validate the *complete intended view* before touching a single file.
    // In particular a corrupt/future index must not authorize a downgrade.
    const intended = unpack({read: path => overlay.has(path) ? overlay.get(path) : root.read(path)})
    if (intended.issues.length || intended.external) conflict('恢复依赖缺失或已被修改')
    for (const [path, next] of overlay) {
      if (next && !intended.files.has(path)) throw new Error('未声明的恢复目标')
    }
    const current = root.read('project.json')
    if (current && !current.equals(overlay.get('project.json')!)) {
      const index = JSON.parse(text(current).replace(/^\uFEFF/, ''))
      if (![0, 1, undefined].includes(index.version) || (index.format !== undefined && index.format !== 'design-studio/1') ||
          index.id !== intended.project.id || (index.revision ?? 0) >= intended.project.revision) conflict('恢复版本不匹配')
    }
  }
  for (const { path, before, next } of pending) {
    if (next) atomic(root, path, next, () => check(root, path, before))
    else {
      check(root, path, before)
      fs.unlinkSync(root.file(path))
      root.syncParent(path)
    }
  }
  fs.unlinkSync(root.file(journal))
  root.syncParent(journal)
}
export function recover(root: Root) {
  const data = root.read(journal)
  if (!data) return false
  const record = JSON.parse(text(data))
  if (record.version !== 1 || record.digest !== hash(json(record.entries))) throw new Error('恢复记录已损坏或版本未知')
  replay(root, record.entries, true)
  return true
}
export function commit(root: Root, previous: Map<string, string | null>, files: Map<string, Buffer>) {
  const entries: Entry[] = []
  const names = new Set([...previous.keys(), ...files.keys()])
  names.delete('project.json')
  names.add('project.json') // publish the index last
  for (const path of names) {
    const before = previous.get(path) ?? null
    check(root, path, before)
    const next = files.get(path)
    if (digest(next) !== before) entries.push({ path, before, content: next?.toString('base64') ?? null })
  }
  if (!entries.length) return
  if (entries.at(-1)?.path !== 'project.json') conflict('工程索引未更新')
  atomic(root, journal, json({ version: 1, digest: hash(json(entries)), entries }), () => check(root, journal, null))
  replay(root, entries)
}
