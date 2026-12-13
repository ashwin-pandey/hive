import { describe, expect, it } from 'vitest';
import { runCreated } from '../../../src/state/rules/run-created';
import { runStateChanged } from '../../../src/state/rules/run-state-changed';
import { initialState } from '../../../src/state/initial-state';
import { makeEvent } from '../../helpers/make-event';
import { stateFromFixture } from '../../helpers/state-from-fixture';

const TS = '2026-12-13T09:21:00.000Z';
const ZERO = { blocked: 0, ready: 0, building: 0, checking: 0, qa: 0, merging: 0, merged: 0, needs_you: 0, skipped: 0, cancelled: 0 };

describe('runCreated', () => {
  const ev = makeEvent({ id: 5, run_id: 'r-3mq7zt', kind: 'run.created', payload: { repo: 'solarsquare/itt-api', base_branch: 'main', goal: 'Add health endpoint', ticket: null } });
  it('inserts a stub run, prepends it to runOrder, bumps runsTotal and queues a refetch', () => {
    const s = runCreated(initialState(), ev);
    expect(s.runs['r-3mq7zt']).toEqual({
      id: 'r-3mq7zt', repo: 'solarsquare/itt-api', base_branch: 'main', run_branch: 'orch/r-3mq7zt/run', goal: 'Add health endpoint',
      project_kind: 'existing', state: 'planning', pause_reason: null, ticket: null, preset: 'strict', session_budget: null, fast_test: null,
      fix_rounds: 0, pr_url: null, created_at: TS, updated_at: TS, approved_at: null, finished_at: null, task_counts: ZERO, sessions_used: 0,
    });
    expect(s.runOrder).toEqual(['r-3mq7zt']);
    expect(s.runsTotal).toBe(1);
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-3mq7zt' }]);
  });
  it('puts the new run first', () => {
    const base = stateFromFixture('running');
    const s = runCreated(base, ev);
    expect(s.runOrder).toEqual(['r-3mq7zt', 'r-4kx9m2']);
    expect(s.runsTotal).toBe(2);
  });
  it('keeps the ticket from the payload', () => {
    const s = runCreated(initialState(), makeEvent({ run_id: 'r-3mq7zt', kind: 'run.created', payload: { repo: 'a/b', base_branch: 'dev', goal: 'g', ticket: 'ITT-9' } }));
    expect(s.runs['r-3mq7zt']?.ticket).toBe('ITT-9');
    expect(s.runs['r-3mq7zt']?.base_branch).toBe('dev');
  });
  it('does nothing when the run is already known', () => {
    const base = stateFromFixture('running');
    const again = runCreated(base, makeEvent({ run_id: 'r-4kx9m2', kind: 'run.created', payload: { repo: 'x/y', base_branch: 'main', goal: 'g', ticket: null } }));
    expect(again).toBe(base);
  });
});

describe('runStateChanged', () => {
  const change = (to: string, over: Record<string, unknown> = {}, from = 'running') =>
    makeEvent({ kind: 'run.state_changed', payload: { from, to, event: 'x', pause_reason: null, ...over } });
  it('enqueues a refetch for an unknown run and changes nothing else', () => {
    const s = runStateChanged(initialState(), change('paused'));
    expect(s.runs).toEqual({});
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }]);
  });
  it('sets state, pause_reason and updated_at, and refetches on paused', () => {
    const s = runStateChanged(stateFromFixture('running'), change('paused', { pause_reason: 'budget' }));
    const run = s.runs['r-4kx9m2']!;
    expect(run.state).toBe('paused');
    expect(run.pause_reason).toBe('budget');
    expect(run.updated_at).toBe(TS);
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }]);
  });
  it('sets finished_at on a terminal state and refetches on done', () => {
    const s = runStateChanged(stateFromFixture('running'), change('done', {}, 'finishing'));
    expect(s.runs['r-4kx9m2']?.finished_at).toBe(TS);
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }]);
  });
  it('sets finished_at on cancelled without a refetch', () => {
    const s = runStateChanged(stateFromFixture('running'), change('cancelled'));
    expect(s.runs['r-4kx9m2']?.finished_at).toBe(TS);
    expect(s.pending).toEqual([]);
  });
  it('sets approved_at when approval moves to running, and refetches', () => {
    const base = stateFromFixture('plan-review');
    const s = runStateChanged(base, change('running', {}, 'awaiting_approval'));
    expect(s.runs['r-4kx9m2']?.state).toBe('running');
    expect(s.runs['r-4kx9m2']?.approved_at).toBe(TS);
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }]);
  });
  it('does not refetch for finishing and leaves finished_at alone', () => {
    const s = runStateChanged(stateFromFixture('running'), change('finishing'));
    expect(s.pending).toEqual([]);
    expect(s.runs['r-4kx9m2']?.finished_at).toBeNull();
  });
  it('does not mutate the input state', () => {
    const base = stateFromFixture('running');
    runStateChanged(base, change('paused', { pause_reason: 'user' }));
    expect(base.runs['r-4kx9m2']?.state).toBe('running');
  });
});
