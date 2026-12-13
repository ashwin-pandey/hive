import type { EventRow, TaskWaitReason, Task } from '../../api/types';
import type { AppState } from '../types';
import { enqueue } from '../enqueue';
import { msToIso } from '../../lib/ms-to-iso';

interface WaitChangedPayload {
  wait_reason: TaskWaitReason | null;
  wait_until: number | null;
}

export function taskWaitChanged(state: AppState, event: EventRow): AppState {
  const taskId = event.task_id as string;
  const task: Task | undefined = state.tasks[taskId];
  if (!task) {
    return enqueue(state, { kind: 'task', id: taskId });
  }
  const payload = event.payload as unknown as WaitChangedPayload;
  const waitReason = payload.wait_reason;
  const waitUntil = payload.wait_until === null ? null : msToIso(payload.wait_until);
  if (task.wait_reason === waitReason && task.wait_until === waitUntil) {
    return state;
  }
  return {
    ...state,
    tasks: {
      ...state.tasks,
      [taskId]: { ...task, wait_reason: waitReason, wait_until: waitUntil },
    },
  };
}
