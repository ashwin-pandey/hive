import type { TaskState } from '@orch/core/enums';
import type { Run } from '@orch/core/types';

// Same conversion as the shared helper (epoch ms -> ISO-8601 string), kept local so the
// module does not import from util/, which the package lint rules restrict.
function toIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function runView(run: Run, taskCounts: Record<TaskState, number>, sessionsUsed: number): Record<string, unknown> {
  const { guidance: _guidance, ...rest } = run;
  return {
    ...rest,
    created_at: toIso(run.created_at),
    updated_at: toIso(run.updated_at),
    approved_at: run.approved_at === null ? null : toIso(run.approved_at),
    finished_at: run.finished_at === null ? null : toIso(run.finished_at),
    task_counts: taskCounts,
    sessions_used: sessionsUsed,
  };
}
