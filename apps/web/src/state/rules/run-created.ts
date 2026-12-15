import type { EventRow, Run } from '../../api/types';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

export function runCreated(state: AppState, event: EventRow): AppState {
  const id = event.run_id;
  if (id === null || state.runs[id] !== undefined) return state;
  const p = event.payload;
  const run: Run = {
    id,
    repo: p['repo'] as string,
    base_branch: p['base_branch'] as string,
    run_branch: 'orch/' + id + '/run',
    goal: p['goal'] as string,
    project_kind: 'existing',
    state: 'planning',
    pause_reason: null,
    ticket: (p['ticket'] as string | null | undefined) ?? null,
    preset: p['preset'] === 'standard' ? 'standard' : 'strict',
    session_budget: null,
    fast_test: null,
    fix_rounds: 0,
    pr_url: null,
    created_at: event.ts,
    updated_at: event.ts,
    approved_at: null,
    finished_at: null,
    task_counts: { blocked: 0, ready: 0, building: 0, checking: 0, qa: 0, merging: 0, merged: 0, needs_you: 0, skipped: 0, cancelled: 0 },
    sessions_used: 0,
  };
  return enqueue(
    { ...state, runs: { ...state.runs, [id]: run }, runOrder: [id, ...state.runOrder], runsTotal: state.runsTotal + 1 },
    { kind: 'run', id },
  );
}
