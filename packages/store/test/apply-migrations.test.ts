import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { applyMigrations } from '../src/apply-migrations';
import { makeAccount, makeProfile, makeRun, seed } from './helpers/fixtures';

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

  it('adds the optional account.command column to a database created before it existed', () => {
    const raw = new Database(':memory:');
    raw.exec("CREATE TABLE schema_version (version INTEGER NOT NULL); CREATE TABLE account (id TEXT PRIMARY KEY, label TEXT)");
    raw.exec("INSERT INTO account (id, label) VALUES ('a_abc123', 'old')");
    applyMigrations(raw);
    const cols = raw.prepare('PRAGMA table_info(account)').all().map((c) => (c as { name: string }).name);
    expect(cols).toContain('command');
    expect(raw.prepare('SELECT command FROM account').get()).toEqual({ command: null });
    expect(() => applyMigrations(raw)).not.toThrow();
  });

  it('loosens the old provider and model CHECK constraints on an existing database, keeping its rows', () => {
    const raw = new Database(':memory:');
    raw.exec(readFileSync(new URL('../migrations/001_init.sql', import.meta.url), 'utf8')
      .replace("CHECK (provider IN ('claude_code', 'antigravity', 'codex', 'fake'))", "CHECK (provider IN ('claude_code', 'fake'))")
      .replace('CHECK (length(model) BETWEEN 1 AND 80)', "CHECK (model IN ('sonnet', 'haiku', 'opus'))"));
    seed(raw, 'account', makeAccount());
    seed(raw, 'profile', makeProfile());
    expect(() => seed(raw, 'account', makeAccount({ id: 'a_abc124' as never, label: 'ag', provider: 'antigravity' as never }))).toThrow();
    applyMigrations(raw);
    expect(() => seed(raw, 'account', makeAccount({ id: 'a_abc124' as never, label: 'ag', provider: 'antigravity' as never }))).not.toThrow();
    expect(() => seed(raw, 'account', makeAccount({ id: 'a_abc125' as never, label: 'cx', provider: 'codex' as never }))).not.toThrow();
    expect(() => seed(raw, 'account', makeAccount({ id: 'a_abc126' as never, label: 'bad', provider: 'gpt' as never }))).toThrow();
    expect(() => seed(raw, 'profile', makeProfile({ id: 'pf_abc124' as never, account_id: 'a_abc124' as never, label: 'g', model: 'gemini-4-carbon-high' as never }))).not.toThrow();
    expect(raw.prepare('SELECT COUNT(*) AS n FROM account').get()).toEqual({ n: 3 });
    expect(raw.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(() => applyMigrations(raw)).not.toThrow();
  });

  it('loosens the run.preset CHECK so Standard is allowed, keeping existing runs and their tasks', () => {
    const raw = new Database(':memory:');
    raw.exec(readFileSync(new URL('../migrations/001_init.sql', import.meta.url), 'utf8')
      .replace("CHECK (preset IN ('strict', 'standard'))", "CHECK (preset IN ('strict'))"));
    seed(raw, 'run', makeRun());
    expect(() => seed(raw, 'run', makeRun({ id: 'r-abc124' as never, preset: 'standard' as never }))).toThrow();
    applyMigrations(raw);
    expect(() => seed(raw, 'run', makeRun({ id: 'r-abc124' as never, preset: 'standard' as never }))).not.toThrow();
    expect(() => seed(raw, 'run', makeRun({ id: 'r-abc125' as never, preset: 'open' as never }))).toThrow();
    expect(raw.prepare('SELECT COUNT(*) AS n FROM run').get()).toEqual({ n: 2 });
    expect(raw.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(raw.pragma('foreign_key_check')).toEqual([]);
    expect(() => applyMigrations(raw)).not.toThrow();
  });
});
