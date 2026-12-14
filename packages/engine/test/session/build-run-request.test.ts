import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeHandle } from '../../src/testing/make-handle';
import { seedRun, seedTask, seedSession, seedWorld } from '../../src/testing/seed';
import { buildRunRequest } from '../../src/build-run-request';

const policy = { allowedTools: ['Read', 'Edit'], disallowedTools: ['Bash(git push*)'], settingsPath: '/home/orch/runs/r-000001/policy/r-000001.t1.settings.json', settingsJson: { permissions: { allow: [], deny: [] } } };
const prompt = { system: 'SYS', user: 'USR' };

describe('buildRunRequest', () => {
  it('builder request: model, limits from config, account dir, git identity, raw log path', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'starting' });
    const req = await buildRunRequest(env.ctx, makeHandle(env, 's_00000001'), { workdir: '/work/wt', prompt, policy });
    expect(req).toEqual({ sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder', model: 'haiku', workdir: '/work/wt', prompt: 'USR', system: 'SYS', limits: { maxTurns: 60, timeoutMs: 1200000 }, policy: { allowedTools: ['Read', 'Edit'], disallowedTools: ['Bash(git push*)'], settingsPath: policy.settingsPath }, claudeCommand: null, accountConfigDir: '/home/orch/accounts/a_000001/claude', gitIdentity: { name: 'orchestrator', email: 'orchestrator@localhost' }, env: {}, rawLogPath: '/home/orch/logs/r-000001/s_00000001.raw.jsonl' });
  });
  it('qa and planner requests have no git identity and their own limits; git settings come from the database', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db, { state: 'planning' }); seedSession(env.db, { role: 'planner', task_id: null, profile_id: 'pf_000003', state: 'starting' });
    env.db.tables.settings.git_user_name = 'Bot';
    const req = await buildRunRequest(env.ctx, makeHandle(env, 's_00000001'), { workdir: '/work/plan', prompt, policy });
    expect(req.gitIdentity).toBeNull();
    expect(req.taskId).toBeNull();
    expect(req.model).toBe('sonnet');
    expect(req.limits).toEqual({ maxTurns: 40, timeoutMs: 900000 });
    const e2 = createTestEnv();
    seedWorld(e2.db); seedRun(e2.db); seedTask(e2.db, { n: 1, state: 'building' }); seedSession(e2.db, { state: 'starting' });
    e2.db.tables.settings.git_user_name = 'Bot'; e2.db.tables.settings.git_user_email = 'bot@x.test';
    expect((await buildRunRequest(e2.ctx, makeHandle(e2, 's_00000001'), { workdir: '/w', prompt, policy })).gitIdentity).toEqual({ name: 'Bot', email: 'bot@x.test' });
  });
  it('provider fake reads ORCH_FAKE_SCENARIO from the first line of scenario.txt, default success', async () => {
    const env = createTestEnv();
    seedWorld(env.db); seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' }); seedSession(env.db, { state: 'starting' });
    env.db.tables.accounts.get('a_000001')!.provider = 'fake';
    const h = makeHandle(env, 's_00000001');
    expect((await buildRunRequest(env.ctx, h, { workdir: '/w', prompt, policy })).env).toEqual({ ORCH_FAKE_SCENARIO: 'success' });
    env.fs.files.set('/home/orch/accounts/a_000001/claude/scenario.txt', ' crash \nignored line\n');
    expect((await buildRunRequest(env.ctx, h, { workdir: '/w', prompt, policy })).env).toEqual({ ORCH_FAKE_SCENARIO: 'crash' });
  });
});
