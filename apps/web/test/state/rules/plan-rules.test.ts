import { describe, expect, it } from 'vitest';
import { planSaved } from '../../../src/state/rules/plan-saved';
import { planApproved } from '../../../src/state/rules/plan-approved';
import { budgetExhausted } from '../../../src/state/rules/budget-exhausted';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';
import { initialState } from '../../../src/state/initial-state';

const TS = '2026-12-13T09:21:00.000Z';

describe('planSaved', () => {
  const ev = makeEvent({ kind: 'plan.saved', payload: { plan_id: 'r-4kx9m2.v3', version: 3, task_count: 4 } });
  it('queues a plan refetch and touches run.updated_at', () => {
    const s = planSaved(stateFromFixture('plan-review'), ev);
    expect(s.pending).toEqual([{ kind: 'plan', id: 'r-4kx9m2' }]);
    expect(s.runs['r-4kx9m2']?.updated_at).toBe(TS);
  });
  it('still queues the refetch when the run is unknown', () => {
    const s = planSaved(initialState(), ev);
    expect(s.pending).toEqual([{ kind: 'plan', id: 'r-4kx9m2' }]);
    expect(s.runs).toEqual({});
  });
  it('keeps the loaded plan until the refetch replaces it', () => {
    const base = stateFromFixture('plan-review');
    expect(planSaved(base, ev).plans['r-4kx9m2']).toBe(base.plans['r-4kx9m2']);
  });
});

describe('planApproved', () => {
  const ev = (version: number) => makeEvent({ kind: 'plan.approved', payload: { plan_id: 'r-4kx9m2.v' + version, version, task_count: 2, session_budget: 16 } });
  it('marks the loaded plan approved when the version matches and sets the run budget', () => {
    const s = planApproved(stateFromFixture('plan-review'), ev(2));
    expect(s.plans['r-4kx9m2']?.plan.approved_at).toBe(TS);
    expect(s.runs['r-4kx9m2']?.session_budget).toBe(16);
  });
  it('leaves the plan alone when the version differs', () => {
    const s = planApproved(stateFromFixture('plan-review'), ev(1));
    expect(s.plans['r-4kx9m2']?.plan.approved_at).toBeNull();
    expect(s.runs['r-4kx9m2']?.session_budget).toBe(16);
  });
  it('does nothing for an unknown run and plan', () => {
    const base = initialState();
    expect(planApproved(base, ev(2))).toBe(base);
  });
});

describe('budgetExhausted', () => {
  it('sets session_budget and sessions_used from the payload', () => {
    const s = budgetExhausted(stateFromFixture('running'), makeEvent({ kind: 'budget.exhausted', payload: { session_budget: 22, used: 22 } }));
    expect(s.runs['r-4kx9m2']?.session_budget).toBe(22);
    expect(s.runs['r-4kx9m2']?.sessions_used).toBe(22);
  });
  it('is idempotent', () => {
    const ev = makeEvent({ kind: 'budget.exhausted', payload: { session_budget: 30, used: 30 } });
    const once = budgetExhausted(stateFromFixture('running'), ev);
    expect(budgetExhausted(once, ev).runs).toEqual(once.runs);
  });
  it('ignores an unknown run', () => {
    const base = initialState();
    expect(budgetExhausted(base, makeEvent({ kind: 'budget.exhausted', payload: { session_budget: 1, used: 1 } }))).toBe(base);
  });
});
