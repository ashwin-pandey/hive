import type { EventRow, Session } from '../../api/types';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

export function sessionStateChanged(state: AppState, event: EventRow): AppState {
  const id = event.session_id;
  const runId = event.run_id;
  if (id === null || runId === null) return state;
  const p = event.payload;
  const to = p['to'] as Session['state'];
  const existing = state.sessions[id];
  if (p['from'] === null || existing === undefined) {
    const stub: Session = {
      id,
      run_id: runId,
      task_id: event.task_id,
      profile_id: p['profile_id'] as Session['profile_id'],
      role: p['role'] as Session['role'],
      state: to,
      outcome: null,
      exit_reason: null,
      result_status: null,
      verdict: null,
      attempt: 0,
      pid: null,
      provider_session_id: null,
      model_used: null,
      log_path: null,
      started_at: event.ts,
      ended_at: null,
      tokens_in: 0,
      tokens_out: 0,
    };
    return enqueue(
      { ...state, sessions: { ...state.sessions, [id]: stub } },
      { kind: 'session', id },
      { kind: 'run', id: runId },
    );
  }
  const updated: Session = {
    ...existing,
    state: to,
    outcome: p['outcome'] as Session['outcome'],
    exit_reason: p['exit_reason'] as Session['exit_reason'],
  };
  if ((to === 'ended' || to === 'closed') && existing.ended_at === null) {
    updated.ended_at = event.ts;
  }
  return { ...state, sessions: { ...state.sessions, [id]: updated } };
}
