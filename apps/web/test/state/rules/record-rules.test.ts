import { describe, expect, it } from 'vitest';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';
import { checkRecorded } from '../../../src/state/rules/check-recorded';
import { qaVerdict } from '../../../src/state/rules/qa-verdict';
import { findingRecorded } from '../../../src/state/rules/finding-recorded';

const T1 = 'r-4kx9m2.t1';
const T2 = 'r-4kx9m2.t2';
const TS = '2026-12-13T09:21:00.000Z';

describe('checkRecorded', () => {
  const ev = (task: string | null) => makeEvent({ task_id: task, kind: 'check.recorded', payload: { check_result_id: 9, kind: 'contract', check_id: 'unit', label: 'Unit tests', status: 'pass', attempt: 1, exit_code: 0, duration_ms: 10 } });
  it('queues a checks refetch when that task checks are loaded', () => {
    expect(checkRecorded(stateFromFixture('running'), ev(T1)).pending).toEqual([{ kind: 'checks', id: T1 }]);
  });
  it('ignores a task whose checks are not loaded', () => {
    const base = stateFromFixture('running');
    expect(checkRecorded(base, ev(T2))).toBe(base);
  });
  it('ignores an event without a task', () => {
    const base = stateFromFixture('running');
    expect(checkRecorded(base, ev(null))).toBe(base);
  });
});

describe('qaVerdict', () => {
  const ev = (session: string, count: number, verdict = 'fail') => makeEvent({ task_id: T1, session_id: session, kind: 'qa.verdict', payload: { verdict, summary: 's', finding_count: count, attempt: 1 } });
  it('sets the verdict of a known session', () => {
    expect(qaVerdict(stateFromFixture('running'), ev('s_k3m9q2xa', 0, 'pass')).sessions['s_k3m9q2xa']?.verdict).toBe('pass');
  });
  it('queues a findings refetch when findings are loaded and the count is above zero', () => {
    const s = qaVerdict(stateFromFixture('running'), ev('s_k3m9q2xa', 2));
    expect(s.pending).toEqual([{ kind: 'findings', id: T1 }]);
  });
  it('does not refetch for a zero count or unloaded findings', () => {
    expect(qaVerdict(stateFromFixture('running'), ev('s_k3m9q2xa', 0)).pending).toEqual([]);
    const base = { ...stateFromFixture('running'), findings: {} };
    expect(qaVerdict(base, ev('s_k3m9q2xa', 3)).pending).toEqual([]);
  });
  it('ignores an unknown session', () => {
    const base = { ...stateFromFixture('running'), findings: {} };
    expect(qaVerdict(base, ev('s_zzzzzzzz', 1))).toBe(base);
  });
});

describe('findingRecorded', () => {
  const ev = (id: number, task = T1) => makeEvent({ task_id: task, session_id: 's_k3m9q2xa', kind: 'finding.recorded', payload: { finding_id: id, severity: 'medium', file: 'src/a.ts', line: 7, reason: 'r' + id } });
  const row = (id: number) => ({ id, run_id: 'r-4kx9m2', task_id: T1, session_id: 's_k3m9q2xa', severity: 'medium', file: 'src/a.ts', line: 7, reason: 'r' + id, created_at: TS });
  it('appends a new finding with created_at from the event', () => {
    expect(findingRecorded(stateFromFixture('running'), ev(5)).findings[T1]).toEqual([row(5)]);
  });
  it('does not duplicate an id that is already stored', () => {
    const once = findingRecorded(stateFromFixture('running'), ev(5));
    expect(findingRecorded(once, ev(5)).findings[T1]).toEqual([row(5)]);
  });
  it('keeps ids ascending', () => {
    let s = findingRecorded(stateFromFixture('running'), ev(7));
    s = findingRecorded(s, ev(5));
    expect(s.findings[T1]?.map((f) => f.id)).toEqual([5, 7]);
  });
  it('ignores a task whose findings are not loaded', () => {
    const base = stateFromFixture('running');
    expect(findingRecorded(base, ev(5, T2))).toBe(base);
  });
});
