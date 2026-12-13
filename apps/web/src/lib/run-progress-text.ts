import type { Run } from '../api/types';

export function runProgressText(run: Run): string {
  const counts = run.task_counts;
  const total =
    counts.blocked + counts.ready + counts.building + counts.checking + counts.qa +
    counts.merging + counts.merged + counts.needs_you + counts.skipped + counts.cancelled;
  if (total === 0) return 'No tasks yet';
  return `${counts.merged} of ${total} tasks`;
}
