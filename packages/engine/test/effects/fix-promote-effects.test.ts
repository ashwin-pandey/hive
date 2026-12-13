import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedDep } from '../../src/testing/seed';
import { promoteReadyTasks } from '../../src/effects/promote-ready-tasks';
import { buildFixContract } from '../../src/build-fix-contract';
import { createFixTask } from '../../src/effects/create-fix-task';

describe('promoteReadyTasks', () => {
  it('fires deps_met (expected blocked) for blocked tasks whose dependencies are merged or skipped', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'merged' });
    seedTask(env.db, { n: 2, state: 'skipped' });
    seedTask(env.db, { n: 3, state: 'building' });
    seedTask(env.db, { n: 4, state: 'blocked' });
    seedTask(env.db, { n: 5, state: 'blocked' });
    seedTask(env.db, { n: 6, state: 'blocked' });
    seedDep(env.db, 4, 1); seedDep(env.db, 4, 2);
    seedDep(env.db, 5, 3);
    env.db.tx((t) => { promoteReadyTasks(makeEffectCtx(env, t, { machine: 'run', task: null })); });
    expect(env.nested.map((n) => [n.id, n.event, n.expected_from])).toEqual([['r-000001.t4', 'deps_met', 'blocked'], ['r-000001.t6', 'deps_met', 'blocked']]);
  });
  it('does nothing with no blocked task', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    env.db.tx((t) => { promoteReadyTasks(makeEffectCtx(env, t, { machine: 'run', task: null })); });
    expect(env.nested).toEqual([]);
  });
});
describe('buildFixContract', () => {
  it('returns the fix contract of the run fast_test', () => {
    expect(buildFixContract(['pnpm', 'test'])).toEqual({ scope: { allow: ['**'], deny: ['.github/**', '.orch/**', '.claude/**', '.git/**'] }, protected: [], creates: [], allow_empty: false, checks: [{ id: 'fast_test', label: 'Repository tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 900 }] });
  });
});
describe('createFixTask (scenario 14)', () => {
  it('inserts task n = max + 1 in state ready, with the failing output tail, and raises the budget', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'finishing', fix_rounds: 0, session_budget: 16 });
    seedTask(env.db, { n: 1, state: 'merged' }); seedTask(env.db, { n: 3, state: 'merged' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { machine: 'run', task: null, params: { fix_failure_text: 'FAIL src/a.test.ts' } }); createFixTask(ec); expect(ec.patch).toEqual({ session_budget: 19 }); });
    const t4 = env.db.tables.tasks.get('r-000001.t4')!;
    expect(t4).toMatchObject({ n: 4, phase: 'fix', title: 'Fix failing final check (round 1)', state: 'ready', attempt: 0, branch: null, run_id: 'r-000001' });
    expect(t4.description).toBe('The full test suite failed on the integrated run branch. Make it pass without weakening tests.\n\nFAIL src/a.test.ts');
    expect(JSON.parse(t4.contract_json)).toEqual(buildFixContract(['pnpm', 'test']));
    expect(env.db.tables.taskDeps).toEqual([]);
  });
  it('round number follows fix_rounds, the description keeps only the last 2000 characters of the output', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'finishing', fix_rounds: 1 });
    seedTask(env.db, { n: 1, state: 'merged' });
    env.db.tx((t) => { createFixTask(makeEffectCtx(env, t, { machine: 'run', task: null, params: { fix_failure_text: 'a'.repeat(3000) + 'END' } })); });
    const t2 = env.db.tables.tasks.get('r-000001.t2')!;
    expect(t2.title).toBe('Fix failing final check (round 2)');
    expect(t2.description.endsWith('\n\n' + 'a'.repeat(1997) + 'END')).toBe(true);
  });
  it('throws when the run has no fast_test', () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'finishing', fast_test: null });
    env.db.tx((t) => { expect(() => createFixTask(makeEffectCtx(env, t, { machine: 'run', task: null }))).toThrow('fast_test missing'); });
  });
});
