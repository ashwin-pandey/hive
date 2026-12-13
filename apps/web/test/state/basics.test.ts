import { describe, expect, it } from 'vitest';
import { msToIso } from '../../src/lib/ms-to-iso';
import { isTerminalRun } from '../../src/lib/is-terminal-run';
import { enqueue } from '../../src/state/enqueue';
import { initialState } from '../../src/state/initial-state';

describe('msToIso', () => {
  it('formats epoch milliseconds as ISO 8601 UTC', () => {
    expect(msToIso(1797120000000)).toBe('2026-12-13T00:00:00.000Z');
    expect(msToIso(0)).toBe('1970-01-01T00:00:00.000Z');
  });
});

describe('isTerminalRun', () => {
  it('is true for done, failed and cancelled only', () => {
    for (const s of ['done', 'failed', 'cancelled'] as const) expect(isTerminalRun(s)).toBe(true);
    for (const s of ['planning', 'awaiting_approval', 'running', 'paused', 'finishing'] as const) expect(isTerminalRun(s)).toBe(false);
  });
});

describe('enqueue', () => {
  it('appends new keys in order', () => {
    const s = enqueue(initialState(), { kind: 'run', id: 'r-4kx9m2' }, { kind: 'accounts' });
    expect(s.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }, { kind: 'accounts' }]);
  });
  it('dedupes by kind and id', () => {
    const a = enqueue(initialState(), { kind: 'run', id: 'r-4kx9m2' });
    const b = enqueue(a, { kind: 'run', id: 'r-4kx9m2' }, { kind: 'task', id: 'r-4kx9m2.t1' }, { kind: 'task', id: 'r-4kx9m2.t1' });
    expect(b.pending).toEqual([{ kind: 'run', id: 'r-4kx9m2' }, { kind: 'task', id: 'r-4kx9m2.t1' }]);
  });
  it('treats the same kind with another id as a different key', () => {
    const s = enqueue(initialState(), { kind: 'profiles', id: 'a_aaaaaa' }, { kind: 'profiles', id: 'a_bbbbbb' });
    expect(s.pending).toHaveLength(2);
  });
  it('dedupes accounts (no id)', () => {
    const s = enqueue(enqueue(initialState(), { kind: 'accounts' }), { kind: 'accounts' });
    expect(s.pending).toEqual([{ kind: 'accounts' }]);
  });
  it('returns the same state object when nothing was added', () => {
    const a = enqueue(initialState(), { kind: 'accounts' });
    expect(enqueue(a, { kind: 'accounts' })).toBe(a);
  });
  it('does not mutate the input state', () => {
    const a = initialState();
    enqueue(a, { kind: 'accounts' });
    expect(a.pending).toEqual([]);
  });
});
