import { describe, it, expect } from 'vitest';
import { createFakeDb } from '../../src/testing/fake-db';
import { T0, defaultContract, seedRun, seedTask, seedSession, seedWorld, seedDep } from '../../src/testing/seed';

describe('seed helpers', () => {
  it('seedRun inserts r-000001 with the documented defaults and applies overrides', () => {
    const db = createFakeDb();
    const r = seedRun(db, { state: 'planning', session_budget: null });
    expect(T0).toBe(1800000000000);
    expect(r).toBe(db.tables.runs.get('r-000001'));
    expect(r).toMatchObject({ id: 'r-000001', repo: 'acme/app', base_branch: 'main', run_branch: 'orch/r-000001/run', state: 'planning', session_budget: null, fast_test: ['pnpm', 'test'], fix_rounds: 0, pr_url: null, guidance: null, pause_reason: null, created_at: T0, finished_at: null, preset: 'strict' });
    expect(seedRun(db, { id: 'r-000002' }).state).toBe('running');
  });
  it('seedTask builds the id from run and n, with a valid contract', () => {
    const db = createFakeDb();
    const t = seedTask(db, { n: 3, state: 'building' });
    expect(t.id).toBe('r-000001.t3');
    expect(t).toMatchObject({ run_id: 'r-000001', title: 'Task 3', state: 'building', attempt: 0, wait_reason: null, branch: 'orch/r-000001/t3', merged_sha: null, last_failure: null });
    expect(JSON.parse(t.contract_json)).toEqual(defaultContract());
    expect(seedTask(db, { n: 1, run_id: 'r-000002' }).id).toBe('r-000002.t1');
    expect(seedTask(db, { n: 2 }).state).toBe('ready');
  });
  it('defaultContract allows src/** and has one test check', () => {
    expect(defaultContract()).toEqual({ scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks: [{ id: 'test', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }] });
  });
  it('seedSession numbers ids s_00000001, s_00000002 and defaults to a running builder of t1', () => {
    const db = createFakeDb();
    const a = seedSession(db);
    const b = seedSession(db, { state: 'ended', role: 'qa', task_id: 'r-000001.t2' });
    expect(a.id).toBe('s_00000001');
    expect(b.id).toBe('s_00000002');
    expect(a).toMatchObject({ run_id: 'r-000001', task_id: 'r-000001.t1', profile_id: 'pf_000001', role: 'builder', state: 'running', outcome: null, exit_reason: null, pid: 4242, started_at: T0, ended_at: null, tokens_in: 0, attempt: 0 });
    expect(b.state).toBe('ended');
    expect(db.tables.sessions.size).toBe(2);
  });
  it('seedWorld adds two connected accounts and three profiles', () => {
    const db = createFakeDb();
    seedWorld(db);
    expect([...db.tables.accounts.keys()]).toEqual(['a_000001', 'a_000002']);
    expect(db.tables.accounts.get('a_000001')).toMatchObject({ provider: 'claude_code', state: 'connected', limit_until: null, max_sessions_per_5h: null, config_dir: '/home/orch/accounts/a_000001/claude' });
    const p = db.tables.profiles;
    expect(p.get('pf_000001')).toMatchObject({ account_id: 'a_000001', model: 'haiku', roles: ['builder', 'qa'], max_parallel: 2, state: 'active' });
    expect(p.get('pf_000002')).toMatchObject({ account_id: 'a_000002', model: 'sonnet', roles: ['builder', 'qa'], max_parallel: 1 });
    expect(p.get('pf_000003')).toMatchObject({ account_id: 'a_000001', model: 'sonnet', roles: ['planner'], max_parallel: 1 });
  });
  it('seedDep links two tasks of r-000001 by n', () => {
    const db = createFakeDb();
    seedDep(db, 2, 1);
    expect(db.tables.taskDeps).toEqual([{ task_id: 'r-000001.t2', depends_on: 'r-000001.t1' }]);
  });
});
