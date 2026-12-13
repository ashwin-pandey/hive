import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { sessionStateChanged } from '../../../src/state/rules/session-state-changed';

const TS = '2026-12-13T09:21:00.000Z';
const ev = (session: string, payload: Record<string, unknown>) =>
  makeEvent({ id: 42, task_id: 'r-4kx9m2.t2', session_id: session, kind: 'session.state_changed', payload: { from: null, to: 'starting', outcome: null, exit_reason: null, role: 'builder', profile_id: 'pf_7bq2zc', ...payload } });

describe('sessionStateChanged', () => {
  it('inserts a stub session when from is null, and queues session and run refetches', () => {
    const s = sessionStateChanged(stateFromFixture('running'), ev('s_k3m9q2xb', {}));
    expect(s.sessions['s_k3m9q2xb']).toEqual({
      id: 's_k3m9q2xb', run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t2', profile_id: 'pf_7bq2zc', role: 'builder', state: 'starting', outcome: null,
      exit_reason: null, result_status: null, verdict: null, attempt: 0, pid: null, provider_session_id: null, model_used: null, log_path: null,
      started_at: TS, ended_at: null, tokens_in: 0, tokens_out: 0,
    });
    expect(s.pending).toEqual([{ kind: 'session', id: 's_k3m9q2xb' }, { kind: 'run', id: 'r-4kx9m2' }]);
  });
  it('also builds a stub when from is set but the session is unknown', () => {
    const s = sessionStateChanged(initialState(), ev('s_k3m9q2xc', { from: 'starting', to: 'running' }));
    expect(s.sessions['s_k3m9q2xc']?.state).toBe('running');
    expect(s.pending).toHaveLength(2);
  });
  it('updates state, outcome and exit_reason of a known session', () => {
    const s = sessionStateChanged(stateFromFixture('running'), ev('s_k3m9q2xa', { from: 'running', to: 'ended', outcome: 'done', exit_reason: 'exited' }));
    const x = s.sessions['s_k3m9q2xa']!;
    expect([x.state, x.outcome, x.exit_reason, x.ended_at]).toEqual(['ended', 'done', 'exited', TS]);
    expect(s.pending).toEqual([]);
  });
  it('does not overwrite an existing ended_at', () => {
    const base = stateFromFixture('running');
    const closed = base.sessions['s_p1a2b3cd']!;
    const s = sessionStateChanged(base, ev('s_p1a2b3cd', { from: 'ended', to: 'closed', outcome: 'done', exit_reason: 'exited' }));
    expect(s.sessions['s_p1a2b3cd']?.ended_at).toBe(closed.ended_at);
  });
  it('leaves ended_at null while the session is still running', () => {
    const s = sessionStateChanged(stateFromFixture('running'), ev('s_k3m9q2xa', { from: 'starting', to: 'running' }));
    expect(s.sessions['s_k3m9q2xa']?.ended_at).toBeNull();
  });
  it('does not mutate the input state', () => {
    const base = stateFromFixture('running');
    sessionStateChanged(base, ev('s_k3m9q2xa', { from: 'running', to: 'ended', outcome: 'done', exit_reason: 'exited' }));
    expect(base.sessions['s_k3m9q2xa']?.state).toBe('running');
  });
});
