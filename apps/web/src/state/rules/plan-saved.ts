import type { EventRow } from '../../api/types';
import type { AppState } from '../types';
import { enqueue } from '../enqueue';

/**
 * plan.saved: queue a plan refetch (the refetch replaces the stored plan, so
 * `plans` is left alone) and stamp the run's updated_at with the event time.
 */
export function planSaved(state: AppState, event: EventRow): AppState {
  const runId = event.run_id;
  if (runId === null) return state;

  let next = enqueue(state, { kind: 'plan', id: runId });
  const run = next.runs[runId];
  if (run && run.updated_at !== event.ts) {
    next = { ...next, runs: { ...next.runs, [runId]: { ...run, updated_at: event.ts } } };
  }
  return next;
}
