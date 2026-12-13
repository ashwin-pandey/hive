import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../src/testing/test-env';
import { seedRun, seedTask, seedSession, seedWorld } from '../src/testing/seed';
import { settleEndedStep } from '../src/settle-ended-step';
import { planningStep } from '../src/planning-step';

describe('settleEndedStep', () => {
  it('settles an ended session whose task no longer wants it (stale) to closed', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'ready' });
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'exited', ended_at: 1800000000000 });
    await settleEndedStep(env.ctx);
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('closed');
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
  });
  it('does nothing when no session is ended', async () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'running' });
    await settleEndedStep(env.ctx);
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('running');
    expect(env.db.tables.events.length).toBe(0);
  });
});

describe('planningStep', () => {
  it('returns the slots unchanged when no run is planning', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'running' });
    expect(await planningStep(env.ctx, 3)).toBe(3);
  });
  it('returns the slots unchanged when there is no planner profile', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'planning', session_budget: null, fast_test: null });
    expect(await planningStep(env.ctx, 3)).toBe(3);
    expect(env.db.tables.sessions.size).toBe(0);
  });
  it('consumes no slot when slots is 0', async () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning', session_budget: null, fast_test: null });
    expect(await planningStep(env.ctx, 0)).toBe(0);
    expect(env.db.tables.sessions.size).toBe(0);
  });
});
