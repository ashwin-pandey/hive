import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedWorld, defaultContract, T0 } from '../../src/testing/seed';
import { approvePlan } from '../../src/controls/approve-plan';

const t = (n: number, deps: number[] = []) => ({ n, title: `Task ${n}`, phase: 'core', description: `Do ${n}`, deps, owns_shared: [] as string[], contract: { ...defaultContract(), scope: { allow: [`src/t${n}/**`], deny: [] as string[] } } });
const body = { tasks: [t(1), t(2, [1])] };
function setup(runOver: object = {}, planBody: object = body) {
  const env = createTestEnv();
  seedWorld(env.db);
  seedRun(env.db, { state: 'awaiting_approval', session_budget: null, fast_test: null, approved_at: null, ...runOver });
  env.db.tables.plans.set('r-000001.v1', { id: 'r-000001.v1', run_id: 'r-000001', version: 1, body: planBody as never, created_at: 1, approved_at: null });
  env.exec.on((a) => a.includes('ls-tree'), { stdout: 'package.json\npnpm-lock.yaml\n' });
  env.exec.on((a) => a.some((x) => x.endsWith(':package.json')), { stdout: '{"scripts":{"test":"vitest run"}}' });
  env.exec.on((a) => a.includes('show'), { exitCode: 128 });
  return env;
}
describe('approvePlan', () => {
  it('scenario 1: creates the run branch, the tasks, budget 16 and fast_test, and the run is running', async () => {
    const env = setup();
    expect(await approvePlan(env.ctx, 'r-000001', 'r-000001.v1')).toEqual({ ok: true });
    expect(env.git.callsOf('fetchBase')[0]!.args).toEqual(['acme/app', 'main']);
    expect(env.git.callsOf('createRunBranch')[0]!.args).toEqual(['r-000001', 'a'.repeat(40)]);
    expect(env.db.tables.runs.get('r-000001')).toMatchObject({ state: 'running', session_budget: 16, fast_test: ['pnpm', 'test'], approved_at: T0 });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('ready');
    expect(env.db.tables.tasks.get('r-000001.t2')!.state).toBe('blocked');
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(expect.arrayContaining(['plan.approved', 'run.state_changed']));
  });
  it('fast_test from repo_policy wins and needs no repository inspection', async () => {
    const env = setup();
    env.db.tables.repoPolicies.set('acme/app', { repo: 'acme/app', require_ticket: false, test_argv: ['make', 'check'], updated_at: 1 });
    await approvePlan(env.ctx, 'r-000001', 'r-000001.v1');
    expect(env.db.tables.runs.get('r-000001')!.fast_test).toEqual(['make', 'check']);
    expect(env.exec.calls.length).toBe(0);
  });
  it('an invalid plan returns plan_invalid with the errors and changes nothing (no git call)', async () => {
    const env = setup({}, { tasks: [t(1, [2]), t(2, [1])] });
    const r = await approvePlan(env.ctx, 'r-000001', 'r-000001.v1');
    expect(r).toMatchObject({ ok: false, code: 'plan_invalid', errors: ['dependency cycle: 1 -> 2'] });
    expect(env.git.calls.length).toBe(0);
    expect(env.db.tables.runs.get('r-000001')!.state).toBe('awaiting_approval');
    expect(env.db.tables.tasks.size).toBe(0);
  });
  it('missing profiles and a missing ticket are plan_invalid errors', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'awaiting_approval', ticket: null });
    env.db.tables.plans.set('r-000001.v1', { id: 'r-000001.v1', run_id: 'r-000001', version: 1, body: body as never, created_at: 1, approved_at: null });
    env.db.tables.repoPolicies.set('acme/app', { repo: 'acme/app', require_ticket: true, test_argv: ['pnpm', 'test'], updated_at: 1 });
    const r = await approvePlan(env.ctx, 'r-000001', 'r-000001.v1');
    expect(r).toMatchObject({ ok: false, code: 'plan_invalid' });
    expect(r.ok === false && r.errors).toEqual(['no usable builder profile', 'no usable qa profile', 'a ticket is required for this repository']);
  });
  it('no test command found: no_test_command with the detection text, run stays awaiting_approval', async () => {
    const env = setup();
    env.exec.calls.length = 0;
    const e2 = createTestEnv();
    seedWorld(e2.db); seedRun(e2.db, { state: 'awaiting_approval', fast_test: null });
    e2.db.tables.plans.set('r-000001.v1', { id: 'r-000001.v1', run_id: 'r-000001', version: 1, body: body as never, created_at: 1, approved_at: null });
    e2.exec.on((a) => a.includes('ls-tree'), { stdout: 'README.md\nsrc/app.js\n' });
    e2.exec.on((a) => a.includes('show'), { exitCode: 128 });
    const r = await approvePlan(e2.ctx, 'r-000001', 'r-000001.v1');
    expect(r).toMatchObject({ ok: false, code: 'no_test_command' });
    expect(r.ok === false && r.message).toMatch(/^No test command found\./);
    expect(e2.db.tables.runs.get('r-000001')!.state).toBe('awaiting_approval');
    expect(e2.git.callsOf('createRunBranch').length).toBe(0);
  });
  it('conflict_state for a run that is not awaiting approval, a plan that is not the latest or was approved; not_found for unknown ids', async () => {
    const a = setup({ state: 'running' });
    expect(await approvePlan(a.ctx, 'r-000001', 'r-000001.v1')).toMatchObject({ ok: false, code: 'conflict_state' });
    const b = setup();
    b.db.tables.plans.set('r-000001.v2', { id: 'r-000001.v2', run_id: 'r-000001', version: 2, body: body as never, created_at: 2, approved_at: null });
    expect(await approvePlan(b.ctx, 'r-000001', 'r-000001.v1')).toMatchObject({ ok: false, code: 'conflict_state' });
    const c = setup();
    c.db.tables.plans.get('r-000001.v1')!.approved_at = 5;
    expect(await approvePlan(c.ctx, 'r-000001', 'r-000001.v1')).toMatchObject({ ok: false, code: 'conflict_state' });
    const d = setup();
    expect(await approvePlan(d.ctx, 'r-000009', 'r-000009.v1')).toMatchObject({ ok: false, code: 'not_found' });
    expect(await approvePlan(d.ctx, 'r-000001', 'r-000001.v9')).toMatchObject({ ok: false, code: 'not_found' });
  });
  it('a git auth failure while creating the run branch fails the run (fatal_error) and returns git_error; other git errors leave it awaiting', async () => {
    const a = setup();
    a.git.failures.fetchBase = Object.assign(new Error('auth failed'), { kind: 'auth' });
    expect(await approvePlan(a.ctx, 'r-000001', 'r-000001.v1')).toMatchObject({ ok: false, code: 'git_error', message: 'auth failed' });
    expect(a.db.tables.runs.get('r-000001')!.state).toBe('failed');
    const b = setup();
    b.git.failures.createRunBranch = Object.assign(new Error('disk full'), { kind: 'disk_full' });
    expect(await approvePlan(b.ctx, 'r-000001', 'r-000001.v1')).toMatchObject({ ok: false, code: 'git_error' });
    expect(b.db.tables.runs.get('r-000001')!.state).toBe('awaiting_approval');
    expect(b.db.tables.tasks.size).toBe(0);
  });
});
