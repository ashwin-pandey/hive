import { chmodSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, ClaudeAdapterConfig, RunRequest, SessionEvent } from '@orch/core/ports';
import { createClaudeAdapter } from '../../src/claude/create-claude-adapter';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orch-adapter-')));
const bin = join(dir, 'claude');
writeFileSync(bin, `#!${process.execPath}
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
if (process.argv[2] === '--version') { console.log('2.1.346 (Claude Code)'); process.exit(0); }
out({ type: 'system', subtype: 'init', session_id: 'p1', model: 'claude-haiku-5-5', cwd: process.cwd(), permissionMode: 'dontAsk', claude_code_version: '2.1.346' });
if (process.env.ORCH_MODE === 'sleep') setInterval(() => {}, 1000);
else out({ type: 'result', subtype: 'success', is_error: false, result: 'OK', usage: { input_tokens: 1, output_tokens: 1 }, modelUsage: { 'claude-haiku-5-5': {} } });
`);
chmodSync(bin, 0o755);
const cfg: ClaudeAdapterConfig = { claudeBin: bin, path: '/usr/bin:/bin', home: dir, scratchDir: dir, killGraceMs: 300 };
const deps: AdapterDeps = {
  clock: { now: () => 1800000000000, mono: () => 0 }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
  fs: { appendFile: async () => undefined } as unknown as AdapterDeps['fs'], sleep: (ms) => new Promise((r) => setTimeout(r, ms)), every: () => ({ stop: () => undefined }),
};
const req = (over: Partial<RunRequest> = {}): RunRequest => ({
  sessionId: 's_00000001', runId: 'r-000001', taskId: null, role: 'planner', model: 'haiku', workdir: dir, prompt: 'p', system: '', limits: { maxTurns: 1, timeoutMs: 60000 },
  policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null, accountConfigDir: '/acct', env: {}, rawLogPath: '', ...over,
} as RunRequest);

describe('createClaudeAdapter', () => {
  it('has provider claude_code', () => {
    expect(createClaudeAdapter(cfg, deps).provider).toBe('claude_code');
  });
  it('run starts the process and delivers events; the finish has exit code 0', async () => {
    const events: SessionEvent[] = [];
    const run = createClaudeAdapter(cfg, deps).run(req(), (e) => events.push(e));
    expect(typeof run.pid).toBe('number');
    const f = await run.finished;
    expect(f.exit_code).toBe(0);
    expect(events.map((e) => e.type)).toEqual(['init', 'usage', 'result']);
  });
  it('rejects a forbidden env key with spawn_error bad_env and starts no process', async () => {
    const events: SessionEvent[] = [];
    const run = createClaudeAdapter({ ...cfg, claudeBin: join(dir, 'does-not-exist') }, deps).run(req({ env: { GH_TOKEN: 'x' } }), (e) => events.push(e));
    expect(run.pid).toBeNull();
    const f = await run.finished;
    expect(f.spawn_failed).toBe(true);
    expect(events).toEqual([{ type: 'spawn_error', code: 'bad_env', message: 'bad_env: GH_TOKEN' }]);
  });
  it('rejects an oversized prompt with spawn_error prompt_too_large', async () => {
    const events: SessionEvent[] = [];
    const run = createClaudeAdapter(cfg, deps).run(req({ prompt: 'a'.repeat(200001) }), (e) => events.push(e));
    expect((await run.finished).spawn_failed).toBe(true);
    expect(events[0]).toMatchObject({ type: 'spawn_error', code: 'prompt_too_large' });
  });
  it('cancel stops a running session with the given reason', async () => {
    const a = createClaudeAdapter(cfg, deps);
    const events: SessionEvent[] = [];
    const run = a.run(req({ env: { ORCH_MODE: 'sleep' } }), (e) => events.push(e));
    while (!events.some((e) => e.type === 'init')) await new Promise((r) => setTimeout(r, 20));
    await a.cancel(run, 'cancel');
    expect(await run.finished).toMatchObject({ cancel_reason: 'cancel', signal: 'SIGTERM' });
  });
  it('cancel on a request rejected before spawn just waits for finished', async () => {
    const a = createClaudeAdapter(cfg, deps);
    const run = a.run(req({ env: { PATH: 'x' } }), () => undefined);
    await expect(a.cancel(run, 'cancel')).resolves.toBeUndefined();
  });
  it('probe checks the version and runs one session', async () => {
    const r = await createClaudeAdapter(cfg, deps).probe({ accountConfigDir: '/acct' });
    expect(r).toEqual({ ok: true, version: '2.1.346', model: 'claude-haiku-5-5', rate: null });
  });
  it('probe reports not_installed for a missing executable and never throws', async () => {
    const r = await createClaudeAdapter({ ...cfg, claudeBin: join(dir, 'nope') }, deps).probe({ accountConfigDir: '/acct' });
    expect(r).toMatchObject({ ok: false, code: 'not_installed' });
  });
});
