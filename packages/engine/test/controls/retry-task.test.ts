import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { retryTask } from '../../src/controls/retry-task';

describe('retryTask (scenario 13)', () => {
  it('needs_you -> ready with counters reset, reasons cleared and the guidance stored; worktree and branch kept', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'infra_exhausted', attempt: 3, infra_attempt: 3, conflict_rounds: 1, format_retries: 1, last_failure: 'x', wait_reason: null });
    expect(await retryTask(env.ctx, 'r-000001.t1', 'Use a smaller change')).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, needs_reason: null, guidance: 'Use a smaller change', branch: 'orch/r-000001/t1' });
    expect(env.git.calls.length).toBe(0);
    expect(env.kicks.count).toBeGreaterThan(0);
  });
  it('a retry after a permission block drops the stale "Permission denied" failure, and keeps any other failure text', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'permission_blocked', last_failure: 'Permission denied for: Bash. Adjust the task or retry.' });
    seedTask(env.db, { n: 2, state: 'needs_you', needs_reason: 'attempts_exhausted', last_failure: 'contract/unit: fail' });
    expect(await retryTask(env.ctx, 'r-000001.t1', null)).toEqual({ ok: true });
    expect(await retryTask(env.ctx, 'r-000001.t2', null)).toEqual({ ok: true });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', last_failure: null });
    expect(env.db.tables.tasks.get('r-000001.t2')).toMatchObject({ state: 'ready', last_failure: 'contract/unit: fail' });
  });
  it('empty guidance stores nothing', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'blocked' });
    await retryTask(env.ctx, 'r-000001.t1', '  ');
    expect(env.db.tables.tasks.get('r-000001.t1')!.guidance).toBeNull();
    await retryTask(env.ctx, 'r-000001.t1', null);
  });
  it('only needs_you tasks can be retried; a running task gives conflict_state and keeps its guidance', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' });
    expect(await retryTask(env.ctx, 'r-000001.t1', 'x')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(env.db.tables.tasks.get('r-000001.t1')!.guidance).toBeNull();
    expect(await retryTask(env.ctx, 'r-000001.t9' as never, null)).toMatchObject({ ok: false, code: 'not_found' });
  });
});

describe('retryTask widens scope for blocked tasks', () => {
  it('does not fail when the repository cannot be read', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'needs_you', needs_reason: 'blocked', last_failure: 'tests/game.test.js fails' });
    expect(await retryTask(env.ctx, 'r-000001.t1', null)).toEqual({ ok: true });
  });
});
