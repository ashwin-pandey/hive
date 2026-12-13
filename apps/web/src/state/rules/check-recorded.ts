import type { EventRow } from '../../api/types';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

export function checkRecorded(state: AppState, event: EventRow): AppState {
  const taskId = event.task_id;
  if (taskId === null || !Object.prototype.hasOwnProperty.call(state.checks, taskId)) return state;
  return enqueue(state, { kind: 'checks', id: taskId });
}
