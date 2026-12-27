import type { Project } from '../model';
import { mergeProjects } from './index';

export interface HistoryEntry {
  label: string;
  before: Project;
  after: Project;
  at: number;
  actor?: string;
  named?: boolean;
}

function replay(current: Project, from: Project, to: Project): Project {
  const { project, conflicts } = mergeProjects(from, current, to);
  if (conflicts.length) throw Error(`历史变更冲突: ${conflicts.join('、')}`);
  return project;
}

export function undoEntry(current: Project, entry: HistoryEntry): Project {
  return replay(current, entry.after, entry.before);
}
export function redoEntry(current: Project, entry: HistoryEntry): Project {
  return replay(current, entry.before, entry.after);
}
