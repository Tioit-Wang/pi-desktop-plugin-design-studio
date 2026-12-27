import * as fs from 'node:fs'
import * as path from 'node:path'
import { createHash } from 'node:crypto'

export const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
export const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n')
export const text = (data: Buffer) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data)
export function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(value) || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(value)) {
    throw new Error('非法工程标识 / unsafe id')
  }
  return value
}

function info(file: string) {
  // NTFS file IDs can exceed Number.MAX_SAFE_INTEGER. Keep all identity
  // comparisons lossless, including the opened descriptor below.
  const stat = fs.lstatSync(file, { bigint: true, throwIfNoEntry: false })
  if (stat && (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink !== 1n)))) {
    throw new Error('拒绝符号链接、硬链接或特殊文件 / unsafe link')
  }
  return stat
}

// Never interpret a manifest value as an OS path. Walk one component at a time,
// including the granted root itself; never create an ungranted ancestor.
function directory(file: string, create: boolean) {
  let stat = info(file)
  if (!stat && create) {
    fs.mkdirSync(file, { mode: 0o700 })
    stat = info(file)
  }
  if (!stat?.isDirectory()) throw new Error('目录不存在或不安全 / invalid directory')
  return stat
}

export class Root {
  readonly path: string
  private readonly identity: fs.BigIntStats
  constructor(root: string, create = false) {
    if (!path.isAbsolute(root) || root.includes('\0') || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(root) ||
        (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(root))) throw new Error('必须传入已授权的绝对目录')
    this.path = path.resolve(root)
    const base = path.parse(this.path).root
    if (base === this.path) throw new Error('禁止使用磁盘根目录')
    let part = base
    for (const segment of this.path.slice(base.length).split(path.sep)) {
      if (process.platform === 'win32' && /[:. ]$|:/.test(segment)) throw new Error('非法目录')
      part = path.join(part, segment)
      directory(part, create && part === this.path)
    }
    this.identity = directory(this.path, false)
    if (path.relative(this.path, fs.realpathSync.native(this.path)) !== '') throw new Error('目录链接越界')
  }

  file(relative: string, createParents = false): string {
    const segments = relative.split('/')
    if (!segments.every(s => /^[a-zA-Z0-9_.-]+$/.test(s) && !s.endsWith('.') && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s))) {
      throw new Error('非法相对路径 / unsafe path')
    }
    const stat = directory(this.path, false)
    if (stat.dev !== this.identity.dev || stat.ino !== this.identity.ino || stat.birthtimeNs !== this.identity.birthtimeNs ||
        path.relative(this.path, fs.realpathSync.native(this.path)) !== '') {
      throw new Error('授权目录已替换')
    }
    let target = this.path
    for (const segment of segments.slice(0, -1)) {
      target = path.join(target, segment)
      if (!createParents && !info(target)) break
      directory(target, createParents)
    }
    target = path.join(this.path, ...segments)
    info(target)
    return target
  }

  read(relative: string): Buffer | undefined {
    const target = this.file(relative)
    const stat = info(target)
    if (!stat) return
    if (!stat.isFile()) throw new Error(`不是普通文件: ${relative}`)
    const fd = fs.openSync(target, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0))
    try {
      const current = fs.fstatSync(fd, { bigint: true })
      if (current.dev !== stat.dev || current.ino !== stat.ino || current.birthtimeNs !== stat.birthtimeNs || current.nlink !== 1n) throw new Error('文件已替换')
      return fs.readFileSync(fd)
    } finally { fs.closeSync(fd) }
  }

  stage(relative: string, data: Buffer) {
    const fd = fs.openSync(this.file(relative, true), 'wx', 0o600)
    try { fs.writeFileSync(fd, data); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  }

  syncParent(relative: string) {
    if (process.platform === 'win32') return // Windows does not expose directory fsync.
    const fd = fs.openSync(path.dirname(this.file(relative)), 'r')
    try { fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  }
}
