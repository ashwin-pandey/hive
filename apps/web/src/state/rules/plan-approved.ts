import type { EventRow } from '../../api/types';
import type { AppState } from '../types';

/**
 * plan.approved: when the loaded plan has the same version, stamp its
 * approved_at; when the run is loaded, set its session_budget from the payload.
 * Values are set absolutely, never incremented. Returns `state` if nothing changes.
 */
export function planApproved(state: AppState, event: EventRow): AppState {
  const runId = event.run_id;
  if (runId === null) return state;

  const { version, session_budget: sessionBudget } = event.payload;
  const ts = event.ts;

  let plans = state.plans;
  const detail = state.plans[runId];
  if (detail && typeof version === 'number' && detail.plan.version === version && detail.plan.approved_at !== ts) {
    plans = {
      ...state.plans,
      [runId]: { ...detail, plan: { ...detail.plan, approved_at: ts } },
    };
  }

  let runs = state.runs;
  const run = state.runs[runId];
  if (run && typeof sessionBudget === 'number' && run.session_budget !== sessionBudget) {
    runs = { ...state.runs, [runId]: { ...run, session_budget: sessionBudget } };
  }

  if (plans === state.plans && runs === state.runs) return state;
  return { ...state, plans, runs };
}
