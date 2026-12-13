import type { Task } from '../api/types';

/** Short dependency label such as `after t2, t10`, or `-` when the task has no dependencies. */
export function depsLabel(task: Task): string {
  if (task.deps.length === 0) {
    return '-';
  }
  const ids = task.deps
    .map((dep) => dep.slice(dep.lastIndexOf('.') + 1))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  return `after ${ids.join(', ')}`;
}
