import { describe, it, expect } from 'vitest';
import { runView } from '../../src/views/run-view';
import { fixtureBody, rowFromApi } from '../helpers/fixtures';

const api = fixtureBody('running', 'getRun');
const { task_counts, sessions_used, ...rest } = api;
const row = { ...rowFromApi(rest, ['created_at', 'updated_at', 'approved_at', 'finished_at']), guidance: 'private note' } as any;

describe('runView', () => {
  it('reproduces the getRun fixture body from a database row (ms to ISO, counts added)', () => {
    expect(runView(row, task_counts, sessions_used)).toEqual(api);
  });
  it('never exposes guidance', () => {
    expect('guidance' in runView(row, task_counts, sessions_used)).toBe(false);
  });
  it('keeps null timestamps as null and converts a finished_at', () => {
    const v = runView({ ...row, finished_at: 1797153330000, approved_at: null }, task_counts, 0);
    expect(v.finished_at).toBe('2026-12-13T09:15:30.000Z');
    expect(v.approved_at).toBeNull();
    expect(v.sessions_used).toBe(0);
  });
});
