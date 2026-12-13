import { describe, it, expect } from 'vitest';
import { toApiCheck, toApiEvent, toApiFinding, toApiNote, toApiSession } from '../../src/views/record-views';
import { fixtureBody, rowFromApi } from '../helpers/fixtures';

describe('record views', () => {
  it('toApiSession converts started_at and ended_at', () => {
    const api = fixtureBody('running', 'listSessions').items[0];
    expect(toApiSession(rowFromApi(api, ['started_at', 'ended_at']) as any)).toEqual(api);
  });
  it('toApiCheck converts created_at', () => {
    const api = fixtureBody('running', 'listTaskChecks').items[0];
    expect(toApiCheck(rowFromApi(api, ['created_at']) as any)).toEqual(api);
  });
  it('toApiNote converts created_at', () => {
    const api = fixtureBody('running', 'listMemoryNotes').items[0];
    expect(toApiNote(rowFromApi(api, ['created_at']) as any)).toEqual(api);
  });
  it('toApiFinding converts created_at', () => {
    const row = { id: 3, run_id: 'r-4kx9m2', task_id: 'r-4kx9m2.t1', session_id: 's_k3m9q2xa', severity: 'low', file: null, line: null, reason: 'x', created_at: 1797153330000 };
    expect(toApiFinding(row as any)).toEqual({ ...row, created_at: '2026-12-13T09:15:30.000Z' });
  });
  it('toApiEvent builds the envelope in the documented key order with an ISO ts', () => {
    const row = { id: 43, run_id: 'r-4kx9m2', task_id: null, session_id: null, ts: 1797153330010, kind: 'plan.saved', payload: { plan_id: 'r-4kx9m2.v1', version: 1, task_count: 4 } };
    const v = toApiEvent(row as any);
    expect(Object.keys(v)).toEqual(['id', 'run_id', 'task_id', 'session_id', 'ts', 'kind', 'payload']);
    expect(JSON.stringify(v)).toBe('{"id":43,"run_id":"r-4kx9m2","task_id":null,"session_id":null,"ts":"2026-12-13T09:15:30.010Z","kind":"plan.saved","payload":{"plan_id":"r-4kx9m2.v1","version":1,"task_count":4}}');
  });
});
