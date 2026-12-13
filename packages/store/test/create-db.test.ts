import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/create-db';
import { makeAccount, makeProfile, makeRun, makeSession, makeTask } from './helpers/fixtures';

const READS = ['getRun', 'listRuns', 'getTask', 'listTasks', 'listTaskDeps', 'getSession', 'listSessions', 'listSessionsForScheduling', 'getAccount', 'listAccounts', 'getProfile', 'listProfiles', 'getSettings', 'getRepoPolicy', 'getLatestPlan', 'listChecks', 'listFindings', 'pageRuns', 'pageTasks', 'pageChecks', 'pageFindings', 'pageSessions', 'pageAccounts', 'pageProfiles', 'listPlans', 'getPlanByVersion', 'listEventsAfter', 'newestEventId', 'taskCounts', 'sessionsUsed', 'countActiveRuns', 'getIdempotency'];
const WRITES = ['updateTask', 'updateRun', 'updateSession', 'updateAccount', 'insertRun', 'insertSession', 'insertPlan', 'insertTasks', 'insertTaskDeps', 'insertCheckResult', 'insertFinding', 'insertEvent', 'insertIdempotency', 'deleteIdempotencyBefore', 'upsertSetting', 'upsertRepoPolicy', 'insertAccount', 'deleteAccount', 'insertProfile', 'updateProfile', 'deleteProfile', 'afterCommit'];
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe('createDb', () => {
  it('db.read has exactly the 32 read methods and no write method', () => {
    const db = createDb(':memory:');
    expect(Object.keys(db.read).sort()).toEqual([...READS].sort());
    for (const w of WRITES) expect(w in db.read).toBe(false);
    db.close();
  });

  it('the Tx given to db.tx has every read and every write method', () => {
    const db = createDb(':memory:');
    db.tx((t) => {
      for (const name of [...READS, ...WRITES]) expect(typeof (t as unknown as Record<string, unknown>)[name]).toBe('function');
    });
    db.close();
  });

  it('a committed transaction is visible through db.read; the migration and default settings are in place', () => {
    const db = createDb(':memory:');
    db.tx((t) => {
      t.insertRun(makeRun({ fast_test: ['pnpm', 'test'] }));
      t.insertTasks([makeTask(1), makeTask(2), makeTask(3)]);
      t.insertTaskDeps([{ task_id: 'r-4kx9m2.t2' as never, depends_on: 'r-4kx9m2.t1' as never }]);
      t.insertAccount(makeAccount());
      t.insertProfile(makeProfile());
      t.insertSession(makeSession());
    });
    expect(db.read.getRun('r-4kx9m2' as never)?.fast_test).toEqual(['pnpm', 'test']);
    expect(db.read.listTasks('r-4kx9m2' as never).map((t) => t.n)).toEqual([1, 2, 3]);
    expect(db.read.listTaskDeps('r-4kx9m2' as never)).toHaveLength(1);
    expect(db.read.sessionsUsed('r-4kx9m2' as never)).toBe(1);
    expect(db.read.getSettings().global_max_parallel).toBe(4);
    db.close();
  });

  it('a transaction that throws rolls back every write and rethrows', () => {
    const db = createDb(':memory:');
    expect(() => db.tx((t) => { t.insertRun(makeRun()); t.insertTasks([makeTask(1)]); throw new Error('stop'); })).toThrow('stop');
    expect(db.read.getRun('r-4kx9m2' as never)).toBeNull();
    expect(db.read.listTasks('r-4kx9m2' as never)).toEqual([]);
    db.close();
  });

  it('compare-and-set: a stale expected state returns false; a Tx that then throws leaves the row untouched', () => {
    const db = createDb(':memory:');
    db.tx((t) => { t.insertRun(makeRun()); t.insertTasks([makeTask(1)]); });
    expect(db.tx((t) => t.updateTask('r-4kx9m2.t1' as never, 'building', { state: 'checking' }))).toBe(false);
    expect(() => db.tx((t) => {
      expect(t.updateTask('r-4kx9m2.t1' as never, 'ready', { state: 'building', attempt: 1 })).toBe(true);
      throw new Error('rollback');
    })).toThrow('rollback');
    expect(db.read.getTask('r-4kx9m2.t1' as never)).toMatchObject({ state: 'ready', attempt: 0 });
    db.close();
  });

  it('afterCommit runs after the commit only, and a returned Promise is rejected with TypeError', () => {
    const db = createDb(':memory:');
    const seen: string[] = [];
    db.tx((t) => { t.insertRun(makeRun()); t.afterCommit(() => seen.push(db.read.getRun('r-4kx9m2' as never) ? 'visible' : 'missing')); });
    expect(seen).toEqual(['visible']);
    expect(() => db.tx((async () => 1) as never)).toThrow(TypeError);
    db.close();
  });

  it('events written inside a transaction are listed in order and newestEventId follows', () => {
    const db = createDb(':memory:');
    db.tx((t) => {
      t.insertRun(makeRun());
      t.insertEvent({ run_id: 'r-4kx9m2' as never, task_id: null, session_id: null, ts: 1, kind: 'run.created', payload: { a: 1 } });
      t.insertEvent({ run_id: 'r-4kx9m2' as never, task_id: null, session_id: null, ts: 2, kind: 'plan.saved', payload: {} });
    });
    expect(db.read.newestEventId()).toBe(2);
    expect(db.read.listEventsAfter({ after: 1, limit: 5 }).map((e) => e.kind)).toEqual(['plan.saved']);
    db.close();
  });

  it('a database file keeps its data after close and reopen', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orch-db-'));
    dirs.push(dir);
    const path = join(dir, 'sub', 'orch.db');
    const first = createDb(path);
    first.tx((t) => t.insertRun(makeRun()));
    first.close();
    const second = createDb(path);
    expect(second.read.getRun('r-4kx9m2' as never)?.goal).toBe('g');
    second.close();
  });
});
