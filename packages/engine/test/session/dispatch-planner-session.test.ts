import { describe, it, expect, vi } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedSession, seedWorld, defaultContract, T0 } from '../../src/testing/seed';
import { dispatchPlannerSession } from '../../src/dispatch-planner-session';

const launched = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock('../../src/launch-session', () => ({ launchSession: async (_ctx: unknown, h: { session: { id: string } }) => { launched.ids.push(h.session.id); } }));

const plan = { tasks: [{ n: 1, title: 'Core', phase: 'core', description: 'Do it', deps: [], owns_shared: [], contract: defaultContract() }] };
function setup(runOver: object = {}) {
  const env = createTestEnv();
  seedWorld(env.db);
  const run = seedRun(env.db, { state: 'planning', session_budget: null, fast_test: null, ...runOver });
  launched.ids.length = 0;
  return { env, run, dir: env.deps.paths.planDir('r-000001') };
}
describe('dispatchPlannerSession', () => {
  it('starts a planner session: ensureBare, fetchBase, session row, kind file, launch; returns true', async () => {
    const { env, run, dir } = setup();
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(true);
    expect(env.git.callsOf('ensureBare')[0]!.args).toEqual(['acme/app']);
    expect(env.git.callsOf('fetchBase')[0]!.args).toEqual(['acme/app', 'main']);
    const s = [...env.db.tables.sessions.values()][0]!;
    expect(s).toMatchObject({ role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting', attempt: 0 });
    expect(env.fs.files.get(`${dir}/kind-${s.id}`)).toBe('planner');
    expect(launched.ids).toEqual([s.id]);
  });
  it('after a candidate without review the kind is plan_review; with a review that has gaps it is plan_revise', async () => {
    const { env, run, dir } = setup();
    env.fs.files.set(`${dir}/candidate.json`, JSON.stringify(plan));
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(true);
    const s1 = [...env.db.tables.sessions.values()][0]!;
    expect(env.fs.files.get(`${dir}/kind-${s1.id}`)).toBe('plan_review');
    env.db.tables.sessions.get(s1.id)!.state = 'closed';
    env.fs.files.set(`${dir}/review.json`, JSON.stringify({ gaps: ['t1: weak'], ok: false }));
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(true);
    const s2 = [...env.db.tables.sessions.values()][1]!;
    expect(env.fs.files.get(`${dir}/kind-${s2.id}`)).toBe('plan_revise');
  });
  it('a rejected plan (no candidate, a latest plan) starts plan_revise', async () => {
    const { env, run, dir } = setup();
    env.db.tables.plans.set('r-000001.v1', { id: 'r-000001.v1', run_id: 'r-000001', version: 1, body: plan, created_at: 1, approved_at: null });
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(true);
    expect(env.fs.files.get(`${dir}/kind-${[...env.db.tables.sessions.keys()][0]}`)).toBe('plan_revise');
  });
  it('returns false and starts nothing while a planner-role session is open', async () => {
    const { env, run } = setup();
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'running' });
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(false);
    expect(env.db.tables.sessions.size).toBe(1);
    expect(env.git.calls.length).toBe(0);
  });
  it('returns false without git calls when no planner profile can be picked', async () => {
    const env = createTestEnv();
    const run = seedRun(env.db, { state: 'planning' });
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(false);
    expect(env.git.calls.length).toBe(0);
    expect(env.db.tables.sessions.size).toBe(0);
  });
  it('stage ready: fires plan_ready with candidate.json, saves the plan, removes the markers, clears guidance, consumes no slot', async () => {
    const { env, run, dir } = setup({ guidance: 'old' });
    env.fs.files.set(`${dir}/candidate.json`, JSON.stringify(plan));
    env.fs.files.set(`${dir}/review.json`, '{"gaps":[],"ok":true}');
    env.fs.files.set(`${dir}/revised.flag`, '');
    env.fs.files.set(`${dir}/kind-s_00000001`, 'planner');
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(false);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'awaiting_approval', guidance: null });
    expect(env.db.tables.plans.get('r-000001.v1')!.body).toEqual(plan);
    for (const f of ['candidate.json', 'review.json', 'revised.flag', 'kind-s_00000001']) expect(env.fs.files.has(`${dir}/${f}`)).toBe(false);
    expect(env.db.tables.sessions.size).toBe(0);
    expect(launched.ids).toEqual([]);
  });
  it('scenario 18: a GitError of kind auth during fetch fails the run with fatal_error and starts nothing', async () => {
    const { env, run } = setup();
    env.git.failures.fetchBase = Object.assign(new Error('auth'), { kind: 'auth' });
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(false);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'failed', finished_at: T0 });
    expect(env.db.tables.sessions.size).toBe(0);
  });
  it('a network git error leaves the run planning and is logged', async () => {
    const { env, run } = setup();
    env.git.failures.fetchBase = Object.assign(new Error('timeout'), { kind: 'network' });
    expect(await dispatchPlannerSession(env.ctx, run)).toBe(false);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('planning');
    expect(env.log.find('tick.error').length + env.log.find('job.error').length).toBeGreaterThan(0);
  });
});
