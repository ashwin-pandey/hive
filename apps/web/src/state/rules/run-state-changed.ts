import type { EventRow, Run, RunPauseReason, RunState } from '../../api/types';
import { isTerminalRun } from '../../lib/is-terminal-run';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

export function runStateChanged(state: AppState, event: EventRow): AppState {
  const id = event.run_id;
  if (id === null) return state;
  const current = state.runs[id];
  if (current === undefined) return enqueue(state, { kind: 'run', id });
  const to = event.payload['to'] as RunState;
  const from = event.payload['from'];
  const run: Run = {
    ...current,
    state: to,
    pause_reason: (event.payload['pause_reason'] as RunPauseReason | null | undefined) ?? null,
    updated_at: event.ts,
  };
  if (isTerminalRun(to)) run.finished_at = event.ts;
  if (from === 'awaiting_approval' && to === 'running') run.approved_at = event.ts;
  const next: AppState = { ...state, runs: { ...state.runs, [id]: run } };
  if (to === 'running' || to === 'done' || to === 'paused') return enqueue(next, { kind: 'run', id });
  return next;
}
