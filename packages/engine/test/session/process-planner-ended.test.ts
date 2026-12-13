import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedSession, seedWorld, defaultContract } from '../../src/testing/seed';
import { DEFAULT_SESSION_END, writeSessionEnd } from '../../src/session-end-file';
import { processPlannerEnded } from '../../src/process-planner-ended';

const plan = { tasks: [{ n: 1, title: 'Core', phase: 'core', description: 'Do it', deps: [], owns_shared: [], contract: defaultContract() }] };
async function setup(kind: string, sess: object, end: object = {}, runOver: object = {}) {
  const env = createTestEnv();
  seedWorld(env.db);
  seedRun(env.db, { state: 'planning', guidance: 'old guidance', ...runOver });
  const s = seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'ended', outcome: 'done', exit_reason: 'exited', ended_at: 1800000000000, ...sess });
  const dir = env.deps.paths.planDir('r-000001');
  env.fs.files.set(`${dir}/kind-${s.id}`, kind);
  await writeSessionEnd(env.ctx, 'r-000001', s.id, { ...DEFAULT_SESSION_END, ...end });
  return { env, s, dir };
}
describe('processPlannerEnded: planner and plan_revise', () => {
  it('a valid plan from the planner: candidate.json written, guidance cleared, session settled, no run event', async () => {
    const { env, s, dir } = await setup('planner', {}, { file_state: 'valid', planner_json: plan });
    await processPlannerEnded(env.ctx, s);
    expect(JSON.parse(env.fs.files.get(`${dir}/candidate.json`)!)).toEqual(plan);
    expect(env.fs.files.has(`${dir}/revised.flag`)).toBe(false);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'planning', guidance: null });
    expect(env.db.tables.sessions.get(s.id)!.state).toBe('closed');
    expect(env.db.tables.events.filter((e) => e.kind === 'run.state_changed').length).toBe(0);
  });
  it('a valid revised plan also writes revised.flag', async () => {
    const { env, s, dir } = await setup('plan_revise', {}, { file_state: 'valid', planner_json: plan });
    await processPlannerEnded(env.ctx, s);
    expect(env.fs.files.has(`${dir}/candidate.json`)).toBe(true);
    expect(env.fs.files.get(`${dir}/revised.flag`)).toBe('');
  });
  it('an invalid plan from the planner: guidance names the errors, session settled, run stays planning while attempts are left', async () => {
    const { env, s } = await setup('planner', {}, { file_state: 'valid', planner_json: { tasks: [] } });
    await processPlannerEnded(env.ctx, s);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('planning');
    expect(env.db.tables.runs.get('r-000001')!.guidance).toBe('Your previous plan was invalid: $.tasks: must be a non-empty array');
    expect(env.db.tables.sessions.get(s.id)!.state).toBe('closed');
  });
  it('without any plan text the guidance names the outcome; the third failed planner session fails the run', async () => {
    const { env, s } = await setup('planner', { outcome: 'crashed' }, {});
    seedSession(env.db, { role: 'planner', task_id: null, state: 'closed', outcome: 'crashed', exit_reason: 'exited' });
    seedSession(env.db, { role: 'planner', task_id: null, state: 'closed', outcome: 'incomplete', exit_reason: 'exited' });
    await processPlannerEnded(env.ctx, s);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'failed' });
    expect(env.db.tables.runs.get('r-000001')!.guidance).toBe('Your previous plan was invalid: crashed');
  });
  it('a limit hit applies the account limit and counts as a failed planner session', async () => {
    const { env, s } = await setup('planner', { outcome: 'limit_hit' }, { limit: { resets_at: 1800003600000, account_id: 'a_000001' } });
    await processPlannerEnded(env.ctx, s);
    expect(env.db.tables.accounts.get('a_000001')!.limit_until).toBe(1800003600000);
    expect(env.db.tables.events.find((e) => e.kind === 'limit.hit')!.payload).toEqual({ account_id: 'a_000001', resets_at: 1800003600000 });
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('planning');
  });
  it('plan_revise with a bad result keeps the previous plan: candidate copied from the latest plan, revised.flag written, no run event', async () => {
    const { env, s, dir } = await setup('plan_revise', { outcome: 'incomplete' }, { file_state: 'invalid' });
    env.db.tables.plans.set('r-000001.v1', { id: 'r-000001.v1', run_id: 'r-000001', version: 1, body: plan, created_at: 1, approved_at: null });
    await processPlannerEnded(env.ctx, s);
    expect(JSON.parse(env.fs.files.get(`${dir}/candidate.json`)!)).toEqual(plan);
    expect(env.fs.files.has(`${dir}/revised.flag`)).toBe(true);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('planning');
    expect(env.db.tables.sessions.get(s.id)!.state).toBe('closed');
  });
  it('plan_revise with a bad result keeps an existing candidate.json untouched', async () => {
    const { env, s, dir } = await setup('plan_revise', { outcome: 'failed' });
    env.fs.files.set(`${dir}/candidate.json`, '{"tasks":"keep"}');
    await processPlannerEnded(env.ctx, s);
    expect(env.fs.files.get(`${dir}/candidate.json`)).toBe('{"tasks":"keep"}');
  });
});
describe('processPlannerEnded: plan_review', () => {
  it('a valid review is stored as review.json', async () => {
    const { env, s, dir } = await setup('plan_review', {}, { file_state: 'valid', planner_json: { gaps: ['t2: weak check'], ok: false } });
    await processPlannerEnded(env.ctx, s);
    expect(JSON.parse(env.fs.files.get(`${dir}/review.json`)!)).toEqual({ gaps: ['t2: weak check'], ok: false });
    expect(env.db.tables.sessions.get(s.id)!.state).toBe('closed');
  });
  it('any other review result writes the skipped marker', async () => {
    const { env, s, dir } = await setup('plan_review', { outcome: 'crashed' });
    await processPlannerEnded(env.ctx, s);
    expect(JSON.parse(env.fs.files.get(`${dir}/review.json`)!)).toEqual({ gaps: [], ok: true, skipped: true });
  });
  it('a missing kind file defaults to the planner kind; a run that is no longer planning only settles the session', async () => {
    const { env, s, dir } = await setup('planner', {}, { file_state: 'valid', planner_json: plan }, { state: 'cancelled' });
    env.fs.files.delete(`${dir}/kind-${s.id}`);
    await processPlannerEnded(env.ctx, s);
    expect(env.fs.files.has(`${dir}/candidate.json`)).toBe(false);
    expect(env.db.tables.sessions.get(s.id)!.state).toBe('closed');
  });
});
