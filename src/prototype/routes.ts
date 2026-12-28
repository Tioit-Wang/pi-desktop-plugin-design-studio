import type { Link, Project, Selection } from '../model'

// Only these engine actions consume `to`. Local actions may retain a stale
// destination after editing, and must never acquire a canvas wire from it.
export function needsFrame(action: Link['action']) {
  return action === 'navigate' || action === 'overlay'
}

export function startSelection(project: Project, start: string): Selection | undefined {
  const board = project.boards.find(b => b.frames.some(frame => frame.id === start))
  if (board) return {boardId:board.id, frameId:start}
}
