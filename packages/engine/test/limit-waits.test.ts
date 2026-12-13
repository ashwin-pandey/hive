import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, T0 } from '../src/testing/seed';
import { expireLimitWaits } from '../src/expire-limit-waits';
import { autoResumeLimitPausedRuns } from '../src/auto-resume-limit-paused-runs';

describe('expireLimitWaits', () => {
  it('clears a limit wait whose wait_until has passed and writes task.wait_changed', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready', wait_reason: 'limit', wait_until: T0 + 1000 });
    expireLimitWaits(env.ctx, T0 + 1000);
    const t = env.db.tables.tasks.get('r-000001.t1')!;
    expect(t.wait_reason).toBeNull();
    expect(t.wait_until).toBeNull();
    const ev = env.db.tables.events.filter((e) => e.kind === 'task.wait_changed');
    expect(ev.length).toBe(1);
    expect(ev[0]!.payload).toEqual({ wait_reason: null, wait_until: null });
    expect(ev[0]!.task_id).toBe('r-000001.t1');
  });
  it('keeps a limit wait that is still in the future and other wait reasons', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready', wait_reason: 'limit', wait_until: T0 + 1001 });
    seedTask(env.db, { n: 2, state: 'ready', wait_reason: 'waiting_slot', wait_until: null });
    expireLimitWaits(env.ctx, T0 + 1000);
    expect(env.db.tables.tasks.get('r-000001.t1')!.wait_reason).toBe('limit');
    expect(env.db.tables.tasks.get('r-000001.t2')!.wait_reason).toBe('waiting_slot');
    expect(env.db.tables.events.filter((e) => e.kind === 'task.wait_changed').length).toBe(0);
  });
});

describe('autoResumeLimitPausedRuns', () => {
  it('scenario 7: a run paused for limit resumes once no task has a limit wait', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'limit' });
    seedTask(env.db, { n: 1, state: 'ready' });
    await autoResumeLimitPausedRuns(env.ctx, T0);
    const r = env.db.tables.runs.get('r-000001')!;
    expect(r.state).toBe('running');
    expect(r.pause_reason).toBeNull();
  });
  it('does not resume while a task still has a limit wait', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'limit' });
    seedTask(env.db, { n: 1, state: 'ready', wait_reason: 'limit', wait_until: T0 + 5000 });
    await autoResumeLimitPausedRuns(env.ctx, T0);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('paused');
  });
  it('never resumes a run paused for another reason', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'user' });
    await autoResumeLimitPausedRuns(env.ctx, T0);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('paused');
  });
});
