import { describe, expect, it } from 'vitest';
import { applyEvent } from '../../src/state/apply-event';
import { initialState } from '../../src/state/initial-state';
import { makeEvent } from '../helpers/make-event';
import { stateFromFixture } from '../helpers/state-from-fixture';
import type { AppState } from '../../src/state/types';
import type { EventRow } from '../../src/api/types';

const T2 = 'r-4kx9m2.t2';
interface Case { name: string; state: () => AppState; ev: EventRow; check: (s: AppState) => unknown; expected: unknown }
const run = () => stateFromFixture('running');

const cases: Case[] = [
  { name: 'run.created', state: initialState, ev: makeEvent({ kind: 'run.created', run_id: 'r-3mq7zt', payload: { repo: 'a/b', base_branch: 'main', goal: 'g', ticket: null } }), check: (s) => s.runOrder, expected: ['r-3mq7zt'] },
  { name: 'run.state_changed', state: run, ev: makeEvent({ kind: 'run.state_changed', payload: { from: 'running', to: 'paused', event: 'x', pause_reason: 'user' } }), check: (s) => s.runs['r-4kx9m2']?.state, expected: 'paused' },
  { name: 'plan.saved', state: run, ev: makeEvent({ kind: 'plan.saved', payload: { plan_id: 'r-4kx9m2.v2', version: 2, task_count: 2 } }), check: (s) => s.pending, expected: [{ kind: 'plan', id: 'r-4kx9m2' }] },
  { name: 'plan.approved', state: run, ev: makeEvent({ kind: 'plan.approved', payload: { plan_id: 'r-4kx9m2.v2', version: 2, task_count: 2, session_budget: 9 } }), check: (s) => s.runs['r-4kx9m2']?.session_budget, expected: 9 },
  { name: 'task.state_changed', state: run, ev: makeEvent({ kind: 'task.state_changed', task_id: T2, payload: { from: 'building', to: 'checking', event: 'e', attempt: 1, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null } }), check: (s) => s.tasks[T2]?.state, expected: 'checking' },
  { name: 'task.wait_changed', state: run, ev: makeEvent({ kind: 'task.wait_changed', task_id: T2, payload: { wait_reason: 'waiting_slot', wait_until: null } }), check: (s) => s.tasks[T2]?.wait_reason, expected: 'waiting_slot' },
  { name: 'session.state_changed', state: run, ev: makeEvent({ kind: 'session.state_changed', task_id: T2, session_id: 's_zzzzzzz1', payload: { from: null, to: 'starting', outcome: null, exit_reason: null, role: 'qa', profile_id: 'pf_9c3dxe' } }), check: (s) => s.sessions['s_zzzzzzz1']?.role, expected: 'qa' },
  { name: 'check.recorded', state: run, ev: makeEvent({ kind: 'check.recorded', task_id: 'r-4kx9m2.t1', payload: { check_result_id: 3, kind: 'scope', check_id: 'scope', label: 'l', status: 'pass', attempt: 0, exit_code: 0, duration_ms: 1 } }), check: (s) => s.pending, expected: [{ kind: 'checks', id: 'r-4kx9m2.t1' }] },
  { name: 'qa.verdict', state: run, ev: makeEvent({ kind: 'qa.verdict', task_id: T2, session_id: 's_k3m9q2xa', payload: { verdict: 'pass', summary: 's', finding_count: 0, attempt: 1 } }), check: (s) => s.sessions['s_k3m9q2xa']?.verdict, expected: 'pass' },
  { name: 'finding.recorded', state: run, ev: makeEvent({ kind: 'finding.recorded', task_id: 'r-4kx9m2.t1', session_id: 's_k3m9q2xa', payload: { finding_id: 4, severity: 'low', file: null, line: null, reason: 'r' } }), check: (s) => s.findings['r-4kx9m2.t1']?.length, expected: 1 },
  { name: 'merge.result', state: run, ev: makeEvent({ kind: 'merge.result', task_id: T2, payload: { result: 'red', merged_sha: null, message: 'bad' } }), check: (s) => s.tasks[T2]?.last_failure, expected: 'bad' },
  { name: 'memory.note_added', state: run, ev: makeEvent({ kind: 'memory.note_added', session_id: 's_k3m9q2xa', payload: { seq: 2, text: 'n' } }), check: (s) => s.memory['r-4kx9m2']?.length, expected: 2 },
  { name: 'limit.hit', state: run, ev: makeEvent({ kind: 'limit.hit', run_id: null, payload: { account_id: 'a_4kx9m2', resets_at: 1797120000000 } }), check: (s) => s.accounts['a_4kx9m2']?.rate_status, expected: 'rejected' },
  { name: 'usage.updated', state: run, ev: makeEvent({ kind: 'usage.updated', run_id: null, payload: { account_id: 'a_4kx9m2', five_hour_utilization: 0.9, seven_day_utilization: 0.1, rate_status: 'allowed_warning' } }), check: (s) => s.accounts['a_4kx9m2']?.five_hour_utilization, expected: 0.9 },
  { name: 'budget.exhausted', state: run, ev: makeEvent({ kind: 'budget.exhausted', payload: { session_budget: 5, used: 5 } }), check: (s) => s.runs['r-4kx9m2']?.sessions_used, expected: 5 },
  { name: 'tick.gap', state: run, ev: makeEvent({ kind: 'tick.gap', run_id: null, payload: { gap_ms: 20000, extended: true } }), check: (s) => s.lastTickGap?.gap_ms, expected: 20000 },
  { name: 'setting.changed', state: run, ev: makeEvent({ kind: 'setting.changed', run_id: null, payload: { key: 'global_max_parallel', value: 2 } }), check: (s) => s.settings?.global_max_parallel, expected: 2 },
  { name: 'account.changed', state: run, ev: makeEvent({ kind: 'account.changed', run_id: null, payload: { account_id: 'a_4kx9m2', change: 'deleted' } }), check: (s) => Object.keys(s.accounts), expected: [] },
  { name: 'profile.changed', state: run, ev: makeEvent({ kind: 'profile.changed', run_id: null, payload: { profile_id: 'pf_7bq2zc', account_id: 'a_4kx9m2', change: 'deleted' } }), check: (s) => Object.keys(s.profiles), expected: ['pf_9c3dxe'] },
  { name: 'error', state: run, ev: makeEvent({ kind: 'error', payload: { code: 'x', message: 'boom', scope: 'engine' } }), check: (s) => s.notices[0]?.text, expected: 'boom' },
];

describe('applyEvent', () => {
  it('covers all 20 event kinds', () => {
    expect(new Set(cases.map((c) => c.name)).size).toBe(20);
  });
  for (const c of cases) {
    it(`routes ${c.name} to its rule`, () => {
      expect(c.check(applyEvent(c.state(), c.ev))).toEqual(c.expected);
    });
  }
  it('returns the same state for an unknown kind', () => {
    const base = run();
    expect(applyEvent(base, makeEvent({ kind: 'nope.kind' as never }))).toBe(base);
  });
  it('does not touch lastEventId or the ring', () => {
    const base = run();
    const s = applyEvent(base, makeEvent({ id: 99, kind: 'tick.gap', payload: { gap_ms: 1, extended: false } }));
    expect(s.lastEventId).toBe(base.lastEventId);
    expect(s.ring).toBe(base.ring);
  });
});
