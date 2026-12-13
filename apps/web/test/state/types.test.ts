import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { initialState } from '../../src/state/initial-state';
import { emptyState } from '../helpers/state-from-fixture';

const typesText = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../src/state/types.ts'), 'utf8');

describe('state/types.ts', () => {
  it('exports the state types', () => {
    for (const n of ['Conn', 'AppState', 'PendingFetch', 'SnapshotPatch', 'Action']) {
      expect(typesText).toMatch(new RegExp(`export (type|interface) ${n}\\b`));
    }
  });
  it('lists the five connection values', () => {
    expect(typesText).toContain("'idle' | 'loading' | 'live' | 'reconnecting' | 'offline'");
  });
  it('declares the five action kinds', () => {
    for (const a of ["type: 'reset'", "type: 'conn'", "type: 'snapshot'", "type: 'event'", "type: 'pending_done'"]) expect(typesText).toContain(a);
  });
});

describe('initialState', () => {
  it('matches the empty state used by the test helpers', () => {
    expect(initialState()).toEqual(emptyState());
  });
  it('returns a fresh object every call', () => {
    const a = initialState();
    a.runs['x'] = {} as never;
    a.pending.push({ kind: 'accounts' });
    expect(initialState().runs).toEqual({});
    expect(initialState().pending).toEqual([]);
  });
  it('starts idle with lastEventId 0', () => {
    expect(initialState().conn).toBe('idle');
    expect(initialState().lastEventId).toBe(0);
    expect(initialState().settings).toBeNull();
  });
});
