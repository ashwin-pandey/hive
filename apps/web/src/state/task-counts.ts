import type { Task, TaskCounts } from '../api/types';

export function computeTaskCounts(tasks: Record<string, Task>, runId: string): TaskCounts {
  const counts: TaskCounts = {
    blocked: 0, ready: 0, building: 0, checking: 0, qa: 0,
    merging: 0, merged: 0, needs_you: 0, skipped: 0, cancelled: 0,
  };
  for (const task of Object.values(tasks)) {
    if (task.run_id !== runId) continue;
    counts[task.state] += 1;
  }
  return counts;
}
