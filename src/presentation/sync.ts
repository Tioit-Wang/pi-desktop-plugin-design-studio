import { validateProject } from '../core/validate'
import type { Project } from '../model'

export type Cursor = { projectId?: string; revision?: number }
export type Presentation = { projectId: string; project?: Project; flowId?: string; sequence: number }
type Launch = { project: Project; flowId?: string; sequence: number }

/** The cursor acknowledges receipt, not playback. While paused we retain only the newest revision. */
export class PresentationSync {
  private received?: Launch
  private shown?: Launch
  private paused = false
  private disposed = false
  private busy = false

  constructor(private readonly render: (launch: Launch, restart: boolean) => void) {}

  get status() {
    return { project: this.shown?.project, paused: this.paused, pending: this.received !== this.shown }
  }

  async refresh(read: (cursor: Cursor) => Promise<Presentation>) {
    if (this.disposed || this.busy) return
    this.busy = true
    try {
      const prev = this.received, project = prev?.project
      const next = await read(project ? { projectId: project.id, revision: project.revision } : {})
      if (this.disposed) return
      if (!Number.isSafeInteger(next.sequence) || next.sequence < 0 || !next.projectId ||
          (next.flowId !== undefined && typeof next.flowId !== 'string')) throw Error('无效的演示指令')
      if (prev && next.sequence < prev.sequence) return
      const launch = next.sequence !== prev?.sequence
      const same = next.projectId === project?.id
      if (!launch && !same) return
      const incoming = next.project === undefined && same ? project : validateProject(next.project)
      if (!incoming || incoming.id !== next.projectId) throw Error('演示工程与指令不匹配')
      if (same && incoming.revision < project.revision) return
      if (launch || !same || incoming.revision !== project.revision) {
        this.received = { project: incoming, sequence: next.sequence, flowId: launch ? next.flowId : prev.flowId }
      }
      this.flush()
    } finally {
      this.busy = false
    }
  }

  setPaused(paused: boolean) {
    this.paused = paused
    this.flush()
  }

  private flush() {
    const next = this.received
    if (!next || next === this.shown || this.disposed) return
    // Explicitly presenting again starts a new session, even with no project delta.
    const restart = this.shown?.sequence !== next.sequence
    if (this.paused && !restart) return
    this.render(next, restart)
    this.paused = false
    this.shown = next
  }

  dispose() {
    this.disposed = true
    this.received = this.shown = undefined
  }
}
