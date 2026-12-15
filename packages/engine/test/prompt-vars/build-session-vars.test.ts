import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { loadUniversal } from '../../src/prompt-vars/load-universal';
import { buildSessionVars } from '../../src/prompt-vars/build-session-vars';

describe('loadUniversal', () => {
  it('uses the packaged default when the universal file does not exist', async () => {
    const env = createTestEnv();
    expect(await loadUniversal(env.ctx)).toBe('UNIVERSAL DEFAULT');
  });
  it('uses the file <home>/universal.md when it exists', async () => {
    const env = createTestEnv();
    env.fs.files.set('/home/orch/universal.md', 'CUSTOM RULES\n');
    expect(await loadUniversal(env.ctx)).toBe('CUSTOM RULES\n');
  });
});
describe('buildSessionVars', () => {
  it('builder: universal text, task fields and the key set of the builder prompt', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'starting' });
    const v = await buildSessionVars(env.ctx, makeHandle(env, 's_00000001'));
    expect(v.universal_instructions).toBe('UNIVERSAL DEFAULT');
    expect(v.task_id).toBe('r-000001.t1');
    expect(Object.keys(v).length).toBe(21);
  });
  it('qa: the 16 qa keys', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'qa' }); seedSession(env.db, { role: 'qa', profile_id: 'pf_000002', state: 'starting' });
    expect(Object.keys(await buildSessionVars(env.ctx, makeHandle(env, 's_00000001'))).length).toBe(16);
  });
  it('planner: fetches repo info, uses run.guidance, resolves the fast test and keeps the planner key set', async () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning', fast_test: null, guidance: 'Keep it small' });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.exec.on((a) => a.includes('ls-tree'), { stdout: 'package.json\npnpm-lock.yaml\n' });
    env.exec.on((a) => a.some((x) => x.endsWith(':package.json')), { stdout: '{"scripts":{"test":"vitest run"}}' });
    env.exec.on((a) => a.includes('show'), { exitCode: 128 });
    const v = await buildSessionVars(env.ctx, makeHandle(env, 's_00000001'));
    expect(v.fast_test).toBe('["pnpm","test"]');
    expect(v.user_guidance).toBe('Keep it small');
    expect(v.repo_files).toBe('package.json\npnpm-lock.yaml');
    expect(Object.keys(v).sort()).toEqual(['base_branch', 'builder_commands', 'builder_models', 'fast_test', 'goal', 'readme_excerpt', 'repo', 'repo_files', 'run_id', 'universal_instructions', 'user_guidance']);
  });
  it('plan_review reads candidate.json from the plan directory as compact JSON', async () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning', fast_test: ['pnpm', 'test'] });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.exec.on((a) => a.includes('ls-tree'), { stdout: 'a.ts\n' });
    env.exec.on((a) => a.includes('show'), { exitCode: 128 });
    env.fs.files.set(env.deps.paths.planDir('r-000001') + '/candidate.json', '{ "tasks": [ ] }');
    const v = await buildSessionVars(env.ctx, makeHandle(env, 's_00000001', { kind: 'plan_review' }));
    expect(v.plan_json).toBe('{"tasks":[]}');
    expect(Object.keys(v).sort()).toEqual(['fast_test', 'goal', 'plan_json', 'repo_files', 'universal_instructions']);
  });
  it('plan_revise after a review uses the review gaps and no guidance; after a rejection it uses the latest plan and run.guidance', async () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning', fast_test: ['pnpm', 'test'], guidance: 'Split task 2' });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.exec.on((a) => a.includes('ls-tree'), { stdout: 'a.ts\n' });
    env.exec.on((a) => a.includes('show'), { exitCode: 128 });
    env.db.tables.plans.set('r-000001.v1', { id: 'r-000001.v1', run_id: 'r-000001', version: 1, body: { tasks: [] }, created_at: 1, approved_at: null });
    const dir = env.deps.paths.planDir('r-000001');
    const h = makeHandle(env, 's_00000001', { kind: 'plan_revise' });
    const rejected = await buildSessionVars(env.ctx, h);
    expect(rejected.gaps).toBe('(none)');
    expect(rejected.user_guidance).toBe('Split task 2');
    expect(rejected.plan_json).toBe('{"tasks":[]}');
    env.fs.files.set(dir + '/candidate.json', '{"tasks":[{"n":1}]}');
    env.fs.files.set(dir + '/review.json', '{"gaps":["t1: weak check"],"ok":false}');
    const reviewed = await buildSessionVars(env.ctx, h);
    expect(reviewed.gaps).toBe('- t1: weak check');
    expect(reviewed.user_guidance).toBe('(none)');
    expect(reviewed.plan_json).toBe('{"tasks":[{"n":1}]}');
  });
  it('a missing test command makes planner variables fail with no_test_command', async () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning', fast_test: null });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.exec.on((a) => a.includes('ls-tree'), { stdout: 'README.md\nsrc/app.js\n' });
    env.exec.on((a) => a.includes('show'), { exitCode: 128 });
    await expect(buildSessionVars(env.ctx, makeHandle(env, 's_00000001'))).rejects.toThrow('no_test_command');
  });
  it('a new project (only README) gets the placeholder fast test in the planner variables', async () => {
    const env = createTestEnv();
    seedWorld(env.db);
    seedRun(env.db, { state: 'planning', fast_test: null });
    seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.exec.on((a) => a.includes('ls-tree'), { stdout: 'README.md\n' });
    env.exec.on((a) => a.includes('show'), { exitCode: 128 });
    const vars = await buildSessionVars(env.ctx, makeHandle(env, 's_00000001'));
    expect(vars.fast_test).toBe('["git","diff","--check"]');
  });
});
