import type { EventRow, Task } from '../../api/types';
import type { AppState } from '../types';

interface MergeResultPayload {
  result: 'ok' | 'red' | 'conflict' | 'error';
  merged_sha: string | null;
  message: string;
}

export function mergeResult(state: AppState, event: EventRow): AppState {
  const taskId = event.task_id as string;
  const task: Task | undefined = state.tasks[taskId];
  if (!task) return state;
  const payload = event.payload as unknown as MergeResultPayload;
  const patch: Partial<Pick<Task, 'last_failure' | 'merged_sha'>> =
    payload.result === 'ok' ? { merged_sha: payload.merged_sha } : { last_failure: payload.message };
  const changed = Object.entries(patch).some(([key, value]) => task[key as keyof typeof patch] !== value);
  if (!changed) return state;
  return {
    ...state,
    tasks: { ...state.tasks, [taskId]: { ...task, ...patch } },
  };
}
