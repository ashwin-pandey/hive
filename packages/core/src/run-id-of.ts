import { TASK_ID_PATTERN } from './enums';
import type { RunId, TaskId } from './types';

/** Returns the run id of a task id, e.g. `r-4kx9m2.t3` -> `r-4kx9m2`. */
export function runIdOf(taskId: TaskId): RunId {
  if (!TASK_ID_PATTERN.test(taskId)) {
    throw new Error(`invalid task id: ${taskId}`);
  }
  return taskId.slice(0, taskId.indexOf('.')) as RunId;
}
