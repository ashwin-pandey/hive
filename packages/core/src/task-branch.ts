import { nOf } from './n-of';
import { runIdOf } from './run-id-of';
import type { TaskId } from './types';

/**
 * The only place a task branch name is built: `orch/<runId>/t<n>`.
 * The task id's dot never appears in the branch name. An invalid task id throws via runIdOf.
 */
export function taskBranch(taskId: TaskId): string {
  return `orch/${runIdOf(taskId)}/t${nOf(taskId)}`;
}
