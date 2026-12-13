import { describe, it, expect } from 'vitest';
import { getRunOr404, getTaskOr404, runViewOf } from '../../src/routes/run-lookup';
import { createFakeDb } from '../helpers/fake-db';
import { makeRun, makeSession, makeTask } from '../helpers/rows';
import { ApiError } from '../../src/errors/api-error';

const db = createFakeDb({ runs: [makeRun()], tasks: [makeTask(), makeTask({ id: 'r-4kx9m2.t2', n: 2, state: 'merged' })], sessions: [makeSession()] });

describe('getRunOr404', () => {
  it('returns the run row', () => {
    expect(getRunOr404(db.read, 'r-4kx9m2').id).toBe('r-4kx9m2');
  });
  it('throws not_found for a well-formed unknown id', () => {
    try { getRunOr404(db.read, 'r-zzzzzz'); throw new Error('no throw'); } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).code).toBe('not_found');
    }
  });
  it('throws validation_failed for a malformed id', () => {
    try { getRunOr404(db.read, 'nope'); throw new Error('no throw'); } catch (e) {
      expect((e as ApiError).code).toBe('validation_failed');
    }
  });
});

describe('getTaskOr404', () => {
  it('returns the task row, not_found for unknown, validation_failed for malformed', () => {
    expect(getTaskOr404(db.read, 'r-4kx9m2.t2').n).toBe(2);
    expect(() => getTaskOr404(db.read, 'r-4kx9m2.t9')).toThrow(/does not exist/);
    try { getTaskOr404(db.read, 'r-4kx9m2'); throw new Error('no throw'); } catch (e) { expect((e as ApiError).code).toBe('validation_failed'); }
  });
});

describe('runViewOf', () => {
  it('adds the task counts and sessions used from the database', () => {
    const v: any = runViewOf(db.read, makeRun());
    expect(v.task_counts).toMatchObject({ ready: 1, merged: 1, blocked: 0 });
    expect(v.sessions_used).toBe(1);
    expect(v.created_at).toBe('2026-12-13T09:05:30.000Z');
    expect('guidance' in v).toBe(false);
  });
});
