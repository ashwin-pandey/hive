import type { EventRow, NeedsYouReason, Task, TaskState } from '../../api/types';
import { enqueue } from '../enqueue';
import { computeTaskCounts } from '../task-counts';
import type { AppState, PendingFetch } from '../types';

export function taskStateChanged(state: AppState, event: EventRow): AppState {
  const taskId = event.task_id;
  const runId = event.run_id;
  if (taskId === null) return state;
  const existing = state.tasks[taskId];
  if (!existing) {
    if (runId === null) return enqueue(state, { kind: 'task', id: taskId });
    return enqueue(state, { kind: 'run', id: runId }, { kind: 'task', id: taskId });
  }

  const p = event.payload;
  const to = p['to'] as TaskState;
  const task: Task = {
    ...existing,
    state: to,
    attempt: p['attempt'] as number,
    infra_attempt: p['infra_attempt'] as number,
    conflict_rounds: p['conflict_rounds'] as number,
    format_retries: p['format_retries'] as number,
    updated_at: event.ts,
    needs_reason: (p['needs_reason'] as NeedsYouReason | null | undefined) ?? null,
  };
  if (to !== 'ready' && to !== 'qa') {
    task.wait_reason = null;
    task.wait_until = null;
  }

  const tasks = { ...state.tasks, [taskId]: task };
  let next: AppState = { ...state, tasks };

  const pending: PendingFetch[] = [];
  if (to === 'needs_you' || to === 'merged') pending.push({ kind: 'task', id: taskId });

  if (runId !== null) {
    const run = state.runs[runId];
    if (state.tasksLoaded[runId]) {
      if (run) {
        next = { ...next, runs: { ...state.runs, [runId]: { ...run, task_counts: computeTaskCounts(tasks, runId) } } };
      }
    } else {
      pending.push({ kind: 'run', id: runId });
    }
  }

  return pending.length > 0 ? enqueue(next, ...pending) : next;
}
