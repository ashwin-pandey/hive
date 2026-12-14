import { describe, it, expect } from 'vitest';
import { createTestEnv, type TestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedWorld } from '../../src/testing/seed';
import { beginSession } from '../../src/begin-session';
import { launchSession } from '../../src/launch-session';

const result = { status: 'done', summary: 'Done it', files_changed: ['a.ts'], notes_for_memory: ['use pnpm'], open_questions: [], assumptions: [] };
function setup() {
  const env = createTestEnv();
  seedWorld(env.db);
  const run = seedRun(env.db);
  const task = seedTask(env.db, { n: 1, state: 'ready', last_failure: 'old failure' });
  const h = beginSession(env.ctx, { task, run, role: 'builder', profile_id: 'pf_000001' })!;
  return { env, h };
}
const sid = (env: TestEnv) => [...env.db.tables.sessions.keys()][0]!;

describe('launchSession (builder)', () => {
  it('runs the eleven steps: worktree, context pack, prompt, policy, request, spawn, stream, result, classify, process', async () => {
    const { env, h } = setup();
    env.adapter.onRun = (req) => { env.fs.files.set(`${req.workdir}/.orch/out/result.json`, JSON.stringify(result)); };
    env.adapter.queue.push({ pid: 4242, events: [{ type: 'text', text: 'working' }], finish: { exit_code: 0 } });
    await launchSession(env.ctx, h);
    const id = sid(env);
    expect(env.git.callsOf('addWorktree')[0]!.args).toEqual(['r-000001.t1', 'orch/r-000001/t1', 'orch/r-000001/run']);
    expect(env.fs.files.has('/work/wt/.orch/in/task.json')).toBe(true);
    expect(env.fs.files.get('/work/wt/.orch/in/previous-failure.md')).toBe('old failure');
    expect(env.prompts.calls[0]!.kind).toBe('builder');
    expect(env.prompts.calls[0]!.vars.previous_failure).toBe('old failure');
    expect(env.policy.calls[0]!.args.slice(1)).toEqual(['strict', 'r-000001', 'r-000001.t1', 'builder']);
    const req = env.adapter.requests[0]!;
    expect(req).toMatchObject({ sessionId: id, role: 'builder', model: 'haiku', workdir: '/work/wt', prompt: expect.stringContaining('USER builder'), system: 'SYSTEM builder', limits: { maxTurns: 60, timeoutMs: 1200000 }, accountConfigDir: '/home/orch/accounts/a_000001/claude', gitIdentity: { name: 'orchestrator', email: 'orchestrator@localhost' } });
    expect(env.fs.files.has(req.policy.settingsPath)).toBe(true);
    expect(env.fs.files.get(`/home/orch/logs/r-000001/${id}.jsonl`)).toContain('"text":"working"');
    expect(env.state.live.size).toBe(0);
    expect(env.db.tables.sessions.get(id)).toMatchObject({ state: 'closed', outcome: 'done', result_status: 'done' });
    expect(env.db.tables.tasks.get('r-000001.t1')!.state).toBe('checking');
    expect(JSON.parse(env.fs.files.get(env.deps.paths.resultFile('r-000001', 1, 0))!).summary).toBe('Done it');
    expect(env.log.find('session.running').length).toBe(1);
  });
  it('registers the live session while the process runs and applies spawn_ok with the pid', async () => {
    const { env, h } = setup();
    const p = launchSession(env.ctx, h);
    await new Promise((r) => setImmediate(r));
    const id = sid(env);
    expect(env.state.live.has(id)).toBe(true);
    expect(env.state.live.get(id)).toMatchObject({ id, taskId: 'r-000001.t1', runId: 'r-000001', role: 'builder' });
    expect(env.db.tables.sessions.get(id)).toMatchObject({ state: 'running', pid: 4000 });
    env.adapter.runs[0]!.finish({ exit_code: 0 });
    await p;
    expect(env.state.live.size).toBe(0);
  });
  it('a worktree failure becomes a spawn failure: crashed/spawn_failed, infra attempt, nothing spawned', async () => {
    const { env, h } = setup();
    env.git.failures.addWorktree = new Error('disk full');
    await launchSession(env.ctx, h);
    expect(env.adapter.requests.length).toBe(0);
    expect(env.db.tables.sessions.get(sid(env))).toMatchObject({ state: 'closed', outcome: 'crashed', exit_reason: 'spawn_failed' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 1 });
    expect(env.log.find('session.spawn_failed')[0]!.fields).toEqual({ session: sid(env), error: 'disk full' });
  });
  it('an adapter spawn failure (pid null) is handled the same way', async () => {
    const { env, h } = setup();
    env.adapter.queue.push({ pid: null, finish: { spawn_failed: true, exit_code: null } });
    await launchSession(env.ctx, h);
    expect(env.db.tables.sessions.get(sid(env))).toMatchObject({ state: 'closed', exit_reason: 'spawn_failed' });
    expect(env.db.tables.tasks.get('r-000001.t1')).toMatchObject({ state: 'ready', infra_attempt: 1 });
  });
  it('never rejects, even when the prompt cannot be rendered', async () => {
    const { env, h } = setup();
    env.prompts.renderPrompt = () => { throw new Error('missing variable: goal'); };
    await expect(launchSession(env.ctx, h)).resolves.toBeUndefined();
    expect(env.db.tables.sessions.get(sid(env))!.exit_reason).toBe('spawn_failed');
  });
});

describe('launchSession with a custom command', () => {
  const aliasExec = (env: TestEnv) => {
    env.exec.on((a) => a[0] === '/bin/sh' && a[4] === 'claude', { stdout: '/u/claude\n' });
    env.exec.on((a) => a[0] === '/bin/sh', { exitCode: 1 });
    env.exec.on((a) => a.includes('alias -- "$1"'), { stdout: "claude-work='CLAUDE_CONFIG_DIR=$HOME/.claude-work claude'\n" });
  };
  it('expands a shell alias into the program, its variables and arguments before the spawn', async () => {
    const { env, h } = setup();
    env.db.tables.accounts.get('a_000001')!.command = 'claude-work';
    aliasExec(env);
    env.adapter.queue.push({ finish: { exit_code: 0 } });
    await launchSession(env.ctx, h);
    const req = env.adapter.requests[0]!;
    expect(req.claudeCommand).toBe('claude');
    expect(req.commandArgs).toEqual([]);
    expect(req.commandEnv).toEqual({ CLAUDE_CONFIG_DIR: `${process.env.HOME}/.claude-work` });
  });
  it('a command that is neither an executable nor an alias fails the session as a spawn failure with the reason', async () => {
    const { env, h } = setup();
    env.db.tables.accounts.get('a_000001')!.command = 'claude-work';
    env.exec.on((a) => a[0] === '/bin/sh', { exitCode: 1 });
    await launchSession(env.ctx, h);
    expect(env.adapter.requests.length).toBe(0);
    expect(env.db.tables.sessions.get(sid(env))).toMatchObject({ outcome: 'crashed', exit_reason: 'spawn_failed' });
    expect(String(env.log.find('session.spawn_failed')[0]!.fields.error)).toMatch(/not an executable on PATH and not an alias/);
  });
});
