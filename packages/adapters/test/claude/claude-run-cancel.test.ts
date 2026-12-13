import { chmodSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, ClaudeAdapterConfig, RunFinish, RunRequest, SessionEvent } from '@orch/core/ports';
import { ClaudeRun } from '../../src/claude/claude-run';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orch-claude-cancel-')));
const bin = join(dir, 'claude');
// Every mode prints an init line (session_id carries a marker) once it is ready, then behaves as named.
writeFileSync(bin, `#!${process.execPath}
const { spawn } = require('child_process');
const init = (id) => process.stdout.write(JSON.stringify({ type: 'system', subtype: 'init', session_id: id, model: 'm' }) + '\\n');
const mode = process.env.ORCH_MODE;
const hold = () => setInterval(() => {}, 1000);
if (mode === 'sleep') { init('ready'); hold(); }
else if (mode === 'ignore-term') { process.on('SIGTERM', () => {}); init('ready'); hold(); }
else if (mode === 'grandchild-alive') { const g = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' }); init(String(g.pid)); hold(); }
else if (mode === 'grandchild-orphan') { const g = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' }); g.unref(); init(String(g.pid)); }
`);
chmodSync(bin, 0o755);

const cfg: ClaudeAdapterConfig = { claudeBin: bin, path: '/usr/bin:/bin', home: dir, scratchDir: dir, killGraceMs: 300 };
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function waitUntil(pred: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!pred() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
}
function start(mode: string, timeoutMs = 60000) {
  let mono = 1000;
  let tick: () => void = () => undefined;
  const events: SessionEvent[] = [];
  const d: AdapterDeps = {
    clock: { now: () => 1800000000000, mono: () => mono }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
    fs: { appendFile: async () => undefined } as unknown as AdapterDeps['fs'],
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)), every: (_ms, fn) => { tick = fn; return { stop: () => undefined }; },
  };
  const req = { sessionId: 's_00000001', runId: 'r-000001', taskId: null, role: 'builder', model: 'haiku', workdir: dir, prompt: 'p', system: '', limits: { maxTurns: 5, timeoutMs },
    policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null, accountConfigDir: '/a', env: { ORCH_MODE: mode }, rawLogPath: '' } as RunRequest;
  const run = new ClaudeRun(cfg, d, req, (e) => events.push(e));
  const ready = async (): Promise<string> => { await waitUntil(() => events.some((e) => e.type === 'init')); const e = events.find((x) => x.type === 'init'); return e && e.type === 'init' ? e.provider_session_id : ''; };
  return { run, events, ready, setMono: (v: number) => { mono = v; }, tick: () => tick() };
}

describe('ClaudeRun cancel, timeout and cleanup', () => {
  it('cancel sends SIGTERM to a normal child: signal SIGTERM and the given reason', async () => {
    const t = start('sleep');
    await t.ready();
    await t.run.cancel('skip');
    const f: RunFinish = await t.run.finished;
    expect(f.signal).toBe('SIGTERM');
    expect(f.exit_code).toBeNull();
    expect(f.cancel_reason).toBe('skip');
  });
  it('the first cancel reason wins and both promises resolve after finished', async () => {
    const t = start('sleep');
    await t.ready();
    const a = t.run.cancel('cancel');
    const b = t.run.cancel('run_cancel');
    await Promise.all([a, b]);
    expect((await t.run.finished).cancel_reason).toBe('cancel');
  });
  it('a child that ignores SIGTERM is killed with SIGKILL after killGraceMs', async () => {
    const t = start('ignore-term');
    await t.ready();
    const began = Date.now();
    await t.run.cancel('cancel');
    const f = await t.run.finished;
    expect(f.signal).toBe('SIGKILL');
    expect(Date.now() - began).toBeGreaterThanOrEqual(250);
  });
  it('cancel signals the whole process group: a live grandchild dies too', async () => {
    const t = start('grandchild-alive');
    const gpid = Number(await t.ready());
    expect(alive(gpid)).toBe(true);
    await t.run.cancel('cancel');
    await waitUntil(() => !alive(gpid));
    expect(alive(gpid)).toBe(false);
  });
  it('after a normal exit an orphaned grandchild is killed with SIGKILL to the group', async () => {
    const t = start('grandchild-orphan');
    const gpid = Number(await t.ready());
    const f = await t.run.finished;
    expect(f.exit_code).toBe(0);
    await waitUntil(() => !alive(gpid));
    expect(alive(gpid)).toBe(false);
  });
  it('the deadline poll cancels with reason timeout once clock.mono() reaches the deadline', async () => {
    const t = start('sleep', 5000);
    await t.ready();
    expect(t.run.getDeadlineMono()).toBe(6000);
    t.setMono(5999);
    t.tick();
    t.setMono(6000);
    t.tick();
    const f = await t.run.finished;
    expect(f.cancel_reason).toBe('timeout');
    expect(f.signal).toBe('SIGTERM');
  });
  it('setDeadlineMono(+gap) delays the timeout kill', async () => {
    const t = start('sleep', 5000);
    await t.ready();
    t.run.setDeadlineMono(t.run.getDeadlineMono() + 3000);
    t.setMono(7000);
    t.tick();
    await new Promise((r) => setTimeout(r, 200));
    expect(alive(t.run.pid as number)).toBe(true);
    t.setMono(9000);
    t.tick();
    expect((await t.run.finished).cancel_reason).toBe('timeout');
  });
  it('cancel after the run finished resolves and keeps cancel_reason null', async () => {
    const t = start('grandchild-orphan');
    await t.run.finished;
    await t.run.cancel('cancel');
    expect((await t.run.finished).cancel_reason).toBeNull();
  });
});
