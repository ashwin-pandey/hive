import type { EventRow } from '../../api/types';
import type { AppState } from '../types';

/**
 * budget.exhausted: set the run's session_budget and sessions_used from the
 * payload (absolute values, never incremented). Unknown runs leave state untouched.
 */
export function budgetExhausted(state: AppState, event: EventRow): AppState {
  const runId = event.run_id;
  if (runId === null) return state;

  const run = state.runs[runId];
  if (!run) return state;

  const { session_budget: sessionBudget, used } = event.payload;
  if (typeof sessionBudget !== 'number' || typeof used !== 'number') return state;
  if (run.session_budget === sessionBudget && run.sessions_used === used) return state;

  return {
    ...state,
    runs: { ...state.runs, [runId]: { ...run, session_budget: sessionBudget, sessions_used: used } },
  };
}
