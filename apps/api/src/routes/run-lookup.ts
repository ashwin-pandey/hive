import type { Reads } from '@orch/core/ports';
import { RUN_ID_PATTERN, TASK_ID_PATTERN } from '@orch/core/enums';
import type { Run, Task } from '@orch/core/types';
import { ApiError } from '../errors/api-error';
import { runView } from '../views/run-view';

// Same behavior as util/parse-id-param (kept local: the package lint rules restrict importing util/ from routes/).
function parseId(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value === 'string' && pattern.test(value)) return value;
  throw new ApiError('validation_failed', `The path parameter ${field} is malformed.`, {
    fields: [{ field, message: `${field} does not match ${pattern.source}` }],
  });
}

export function getRunOr404(db: Reads, runId: unknown): Run {
  const id = parseId(runId, RUN_ID_PATTERN, 'runId');
  const run = db.getRun(id as Run['id']);
  if (run === null) throw new ApiError('not_found', `Run ${id} does not exist.`);
  return run;
}

export function getTaskOr404(db: Reads, taskId: unknown): Task {
  const id = parseId(taskId, TASK_ID_PATTERN, 'taskId');
  const task = db.getTask(id as Task['id']);
  if (task === null) throw new ApiError('not_found', `Task ${id} does not exist.`);
  return task;
}

export function runViewOf(db: Reads, run: Run): Record<string, unknown> {
  return { ...runView(run, db.taskCounts(run.id), db.sessionsUsed(run.id)), title: db.getLatestPlan(run.id)?.body.title ?? null };
}
