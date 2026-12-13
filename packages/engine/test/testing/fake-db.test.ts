import { describe, it, expect } from 'vitest';
import { createFakeDb } from '../../src/testing/fake-db';

const row = <T,>(o: object): T => o as unknown as T;
const run = (state: string) => row<never>({ id: 'r-000001', state, created_at: 1 });
const task = (state: string) => row<never>({ id: 'r-000001.t1', run_id: 'r-000001', n: 1, state });

describe('createFakeDb', () => {
  it('commits a transaction and makes the rows readable through db.read', () => {
    const db = createFakeDb();
    db.tx((t) => { t.insertRun(run('running')); t.insertTasks([task('ready')]); });
    expect(db.read.getRun('r-000001')!.state).toBe('running');
    expect(db.tables.tasks.size).toBe(1);
  });
  it('rolls everything back and rethrows when the function throws', () => {
    const db = createFakeDb();
    expect(() => db.tx((t) => { t.insertRun(run('running')); throw new Error('boom'); })).toThrow('boom');
    expect(db.tables.runs.size).toBe(0);
  });
  it('update methods are compare-and-set', () => {
    const db = createFakeDb();
    db.tx((t) => { t.insertTasks([task('ready')]); });
    const r1 = db.tx((t) => t.updateTask('r-000001.t1', 'building', { state: 'checking' }));
    expect(r1).toBe(false);
    expect(db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    const r2 = db.tx((t) => t.updateTask('r-000001.t1', 'ready', { state: 'building', attempt: 1 }));
    expect(r2).toBe(true);
    expect(db.tables.tasks.get('r-000001.t1')!.attempt).toBe(1);
    expect(db.tx((t) => t.updateTask('r-000001.t9', 'ready', {}))).toBe(false);
  });
  it('numbers events, check results and findings from 1', () => {
    const db = createFakeDb();
    const ids = db.tx((t) => [
      t.insertEvent(row({ run_id: null, task_id: null, session_id: null, ts: 1, kind: 'error', payload: {} })),
      t.insertEvent(row({ run_id: null, task_id: null, session_id: null, ts: 2, kind: 'error', payload: {} })),
      t.insertCheckResult(row({ run_id: 'r-000001', task_id: null })),
      t.insertFinding(row({ run_id: 'r-000001', task_id: 'r-000001.t1' })),
    ]);
    expect(ids).toEqual([1, 2, 1, 1]);
    expect(db.tables.events.map((e) => e.id)).toEqual([1, 2]);
  });
  it('rejects a transaction function that returns a promise', () => {
    const db = createFakeDb();
    expect(() => db.tx(() => Promise.resolve(1) as never)).toThrow(TypeError);
  });
  it('rejects a nested transaction', () => {
    const db = createFakeDb();
    expect(() => db.tx(() => db.tx(() => 1))).toThrow('nested transaction');
  });
  it('runs afterCommit callbacks only after a commit', () => {
    const db = createFakeDb();
    const seen: string[] = [];
    db.tx((t) => { t.afterCommit(() => seen.push('a')); });
    expect(seen).toEqual(['a']);
    try { db.tx((t) => { t.afterCommit(() => seen.push('b')); throw new Error('x'); }); } catch { /* expected */ }
    expect(seen).toEqual(['a']);
  });
  it('upsertSetting writes into tables.settings', () => {
    const db = createFakeDb();
    db.tx((t) => t.upsertSetting('global_max_parallel', 2, 5));
    expect(db.tables.settings.global_max_parallel).toBe(2);
  });
});
