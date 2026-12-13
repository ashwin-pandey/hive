import { TASK_ID_PATTERN } from './enums';
import type { TaskId } from './types';

/** Returns the task number of a task id, e.g. `r-4kx9m2.t10` -> `10`. */
export function nOf(taskId: TaskId): number {
  if (!TASK_ID_PATTERN.test(taskId)) {
    throw new Error(`invalid task id: ${taskId}`);
  }
  return Number(taskId.slice(taskId.indexOf('.t') + 2));
}
