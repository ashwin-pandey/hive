import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../src/open-database';
import { makeRun, seed } from './helpers/fixtures';

const dirs: string[] = [];
function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), 'orch-store-'));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('openDatabase', () => {
  it('opens an in-memory database with the schema and foreign keys on', () => {
    const raw = openDatabase(':memory:');
    expect(raw.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(raw.prepare('SELECT version FROM schema_version').all()).toEqual([{ version: 1 }]);
    raw.close();
  });

  it('creates missing parent directories and sets WAL, foreign keys and busy_timeout 5000', () => {
    const path = join(tmp(), 'nested', 'deeper', 'orch.db');
    const raw = openDatabase(path);
    expect(raw.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(raw.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(raw.pragma('busy_timeout', { simple: true })).toBe(5000);
    raw.close();
  });

  it('reopens an existing file keeping its data and applying the migration only once', () => {
    const path = join(tmp(), 'orch.db');
    const first = openDatabase(path);
    seed(first, 'run', makeRun());
    first.close();
    const second = openDatabase(path);
    expect(second.prepare('SELECT id FROM run').all()).toEqual([{ id: 'r-4kx9m2' }]);
    expect(second.prepare('SELECT COUNT(*) AS c FROM schema_version').get()).toEqual({ c: 1 });
    expect(second.pragma('foreign_keys', { simple: true })).toBe(1);
    second.close();
  });

  it('throws when the path cannot be opened as a database file', () => {
    expect(() => openDatabase(tmp())).toThrow();
  });
});
