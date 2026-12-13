import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { rejectPlan } from '../../src/controls/reject-plan';
import { pauseRun } from '../../src/controls/pause-run';
import { resumeRun } from '../../src/controls/resume-run';

describe('rejectPlan', () => {
  function setup() {
    const env = createTestEnv();
    seedRun(env.db, { state: 'awaiting_approval', guidance: null });
    const dir = env.deps.paths.planDir('r-000001');
    for (const f of ['candidate.json', 'review.json', 'revised.flag']) env.fs.files.set(`${dir}/${f}`, 'x');
    env.fs.files.set(`${dir}/kind-s_00000001`, 'planner');
    return { env, dir };
  }
  it('stores the guidance with the event, removes the candidate, review and revised files, run goes back to planning', async () => {
    const { env, dir } = setup();
    expect(await rejectPlan(env.ctx, 'r-000001', 'Split task 2')).toEqual({ ok: true });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'planning', guidance: 'Split task 2' });
    for (const f of ['candidate.json', 'review.json', 'revised.flag']) expect(env.fs.files.has(`${dir}/${f}`)).toBe(false);
    expect(env.fs.files.has(`${dir}/kind-s_00000001`)).toBe(true);
  });
  it('empty or null guidance leaves the stored guidance alone', async () => {
    const { env } = setup();
    env.db.tables.runs.get('r-000001')!.guidance = 'earlier';
    await rejectPlan(env.ctx, 'r-000001', '   ');
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'planning', guidance: 'earlier' });
  });
  it('not_found and conflict_state', async () => {
    const { env } = setup();
    expect(await rejectPlan(env.ctx, 'r-000009', null)).toMatchObject({ ok: false, code: 'not_found' });
    env.db.tables.runs.get('r-000001')!.state = 'running';
    expect(await rejectPlan(env.ctx, 'r-000001', 'x')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(env.db.tables.runs.get('r-000001')!.guidance).toBeNull();
  });
});
describe('pauseRun and resumeRun', () => {
  it('pause: running -> paused (user); live sessions are untouched; a second pause is conflict_state', async () => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'running' });
    expect(await pauseRun(env.ctx, 'r-000001')).toEqual({ ok: true });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'paused', pause_reason: 'user' });
    expect(env.db.tables.sessions.get('s_00000001')!.state).toBe('running');
    expect(await pauseRun(env.ctx, 'r-000001')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(await pauseRun(env.ctx, 'r-000009')).toMatchObject({ ok: false, code: 'not_found' });
  });
  it('scenario 10: resume after a budget pause adds 10 to the budget', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'paused', pause_reason: 'budget', session_budget: 2 });
    expect(await resumeRun(env.ctx, 'r-000001')).toEqual({ ok: true });
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'running', session_budget: 12, pause_reason: null });
    expect(env.kicks.count).toBeGreaterThan(0);
  });
  it('resume after final_check_failed goes to finishing; user and limit pauses go to running; a running run is conflict_state', async () => {
    const a = createTestEnv(); seedRun(a.db, { state: 'paused', pause_reason: 'final_check_failed' });
    await resumeRun(a.ctx, 'r-000001');
    expect(a.db.tables.runs.get('r-000001')!.state).toBe('finishing');
    const b = createTestEnv(); seedRun(b.db, { state: 'paused', pause_reason: 'limit' });
    await resumeRun(b.ctx, 'r-000001');
    expect(b.db.tables.runs.get('r-000001')!.state).toBe('running');
    const c = createTestEnv(); seedRun(c.db);
    expect(await resumeRun(c.ctx, 'r-000001')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(await resumeRun(c.ctx, 'r-000009')).toMatchObject({ ok: false, code: 'not_found' });
  });
});
