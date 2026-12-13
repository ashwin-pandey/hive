import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { applyMigrations } from '../src/apply-migrations';
import { makeRun, seed } from './helpers/fixtures';

const TABLES = ['schema_version', 'repo_policy', 'run', 'plan', 'task', 'task_dep', 'account', 'profile', 'session', 'check_result', 'finding', 'event', 'setting', 'idempotency'];

function fresh(): Database.Database {
  const raw = new Database(':memory:');
  applyMigrations(raw);
  return raw;
}

describe('applyMigrations', () => {
  it('creates every table and records schema version 1', () => {
    const raw = fresh();
    const names = raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => (r as { name: string }).name);
    for (const t of TABLES) expect(names).toContain(t);
    expect(raw.prepare('SELECT version FROM schema_version').all()).toEqual([{ version: 1 }]);
  });

  it('is a no-op when called again on a migrated database', () => {
    const raw = fresh();
    seed(raw, 'run', makeRun());
    expect(() => applyMigrations(raw)).not.toThrow();
    expect(raw.prepare('SELECT COUNT(*) AS c FROM schema_version').get()).toEqual({ c: 1 });
    expect(raw.prepare('SELECT COUNT(*) AS c FROM run').get()).toEqual({ c: 1 });
  });

  it('turns foreign keys on', () => {
    expect(fresh().pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('rejects a run with an unknown state', () => {
    expect(() => seed(fresh(), 'run', makeRun({ state: 'nope' as never }))).toThrow();
  });

  it('rejects a run whose run_branch does not match its id', () => {
    expect(() => seed(fresh(), 'run', makeRun({ run_branch: 'orch/x/run' }))).toThrow();
  });

  it('rejects a run id with a character outside the id alphabet', () => {
    expect(() => seed(fresh(), 'run', makeRun({ id: 'r-ilou00' as never }))).toThrow();
  });

  it('rejects a task id that does not equal run_id + ".t" + n', () => {
    const raw = fresh();
    seed(raw, 'run', makeRun());
    expect(() => seed(raw, 'task', { ...mismatchedTask(), id: 'r-4kx9m2.t9' })).toThrow();
  });

  it('rejects a task_dep that points at a missing task (foreign keys are on)', () => {
    expect(() => fresh().prepare("INSERT INTO task_dep (task_id, depends_on) VALUES ('r-4kx9m2.t1', 'r-4kx9m2.t77')").run()).toThrow();
  });

  it('never deletes or updates event rows', () => {
    const raw = fresh();
    raw.prepare("INSERT INTO event (ts, kind) VALUES (1, 'limit.hit')").run();
    expect(() => raw.exec('DELETE FROM event')).toThrow(/never deleted/);
    expect(() => raw.exec("UPDATE event SET ts = 2")).toThrow(/immutable/);
  });

  it('rejects an unknown event kind and an unknown setting key', () => {
    const raw = fresh();
    expect(() => raw.prepare("INSERT INTO event (ts, kind) VALUES (1, 'limit_hit')").run()).toThrow();
    expect(() => raw.prepare("INSERT INTO setting (key, value, updated_at) VALUES ('nope', '1', 1)").run()).toThrow();
  });
});

function mismatchedTask(): Record<string, unknown> {
  return {
    id: 'r-4kx9m2.t1', run_id: 'r-4kx9m2', n: 2, title: 't', phase: '', description: '', contract_json: '{}', state: 'ready',
    attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, created_at: 1, updated_at: 1,
  };
}
