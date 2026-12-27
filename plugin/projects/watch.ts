import * as fs from 'node:fs'
import * as path from 'node:path'
import { Root } from './files'

// Avoid recursive fs.watch: on some platforms it follows symlinks. Rebuild
// directory subscriptions after atomic replacements and directory additions.
const subscribers = new Map<string, Set<(changed: Set<string>) => void>>()
const key = (root: Root) => process.platform === 'win32' ? root.path.toLowerCase() : root.path
export function wrote(root: Root, changed: Set<string>) {
  for (const notify of subscribers.get(key(root)) ?? []) notify(changed)
}

export function watchProject(root: string, onChange: () => void): () => void {
  const base = new Root(root)
  const watchers = new Map<string, fs.FSWatcher>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false
  let last = new Map<string, string>()
  const listeners = subscribers.get(key(base)) ?? new Set()
  function schedule() {
    if (closed) return
    clearTimeout(timer)
    timer = setTimeout(() => refresh(), 90)
  }
  function scan() {
    const files = new Map<string, string>()
    const dirs = new Set<string>()
    function walk(dir: string) {
      // Validate the bound root even if the directory itself was moved.
      base.file('project.json')
      const relative = path.relative(base.path, dir)
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('目录越界')
      const stat = fs.lstatSync(dir)
      if (stat.isSymbolicLink() || !stat.isDirectory() || path.relative(dir, fs.realpathSync.native(dir))) throw new Error('目录链接')
      dirs.add(dir)
      if (!watchers.has(dir)) {
        const watcher = fs.watch(dir, { persistent: false }, schedule)
        watcher.on('error', () => { watcher.close(); watchers.delete(dir); schedule() })
        watchers.set(dir, watcher)
      }
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.ds-') || entry.name === '.git') continue
        const file = path.join(dir, entry.name)
        const name = path.relative(base.path, file).split(path.sep).join('/')
        if (entry.isDirectory() && !entry.isSymbolicLink()) walk(file)
        else {
          const s = fs.lstatSync(file, { bigint: true })
          files.set(name, `${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`)
        }
      }
    }
    walk(base.path)
    for (const [dir, watcher] of watchers) {
      if (!dirs.has(dir)) { watcher.close(); watchers.delete(dir) }
    }
    return files
  }
  function refresh(changed = new Set<string>()) {
    if (closed) return
    let next: Map<string, string>
    try { next = scan() }
    catch { dispose(); onChange(); return }
    const external = [...new Set([...next.keys(), ...last.keys()])]
      .some(name => !changed.has(name) && next.get(name) !== last.get(name))
    last = next
    if (external) queueMicrotask(() => { if (!closed) onChange() })
  }
  function dispose() {
    closed = true
    clearTimeout(timer)
    for (const watcher of watchers.values()) watcher.close()
    watchers.clear()
    listeners.delete(refresh)
    if (!listeners.size) subscribers.delete(key(base))
  }
  try { last = scan() } catch (error) { dispose(); throw error }
  listeners.add(refresh)
  subscribers.set(key(base), listeners)
  return dispose
}
