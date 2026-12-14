import { chmodSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, ClaudeAdapterConfig, RunRequest, SessionEvent } from '@orch/core/ports';
import { createAntigravityAdapter } from '../../src/antigravity/create-antigravity-adapter';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orch-agy-')));
const bin = join(dir, 'agy');
const fixtures = new URL('../../fixtures/antigravity/', import.meta.url).pathname;
// A tiny node script standing in for `agy`: --version, usage, and a print-mode session that replays a fixture.
writeFileSync(bin, `#!${process.execPath}
const fs = require('fs');
const a = process.argv.slice(2);
if (a[0] === '--version') { console.log('1.5.30'); process.exit(0); }
if (a[0] === 'usage') {
  if (process.env.FAKE_SIGNED_OUT) { console.log('Error: Please sign in to view account usage.'); process.exit(0); }
  console.log('Gemini Models\\tFive Hour Limit Remaining\\t78%\\t2026-12-14T17:54:23Z');
  console.log('Gemini Models\\tWeekly Limit Remaining\\t54%\\t2026-12-19T14:25:16Z');
  process.exit(0);
}
if (process.env.ORCH_ARGV_OUT) fs.writeFileSync(process.env.ORCH_ARGV_OUT, JSON.stringify({ argv: a, home: process.env.HOME, cwd: process.cwd() }));
process.stdout.write(fs.readFileSync(process.env.ORCH_FIXTURE, 'utf8'));
`);
chmodSync(bin, 0o755);

const cfg: ClaudeAdapterConfig = { claudeBin: '/unused', antigravityBin: bin, path: '/usr/bin:/bin', home: dir, scratchDir: dir, killGraceMs: 300 };
const deps: AdapterDeps = {
  clock: { now: () => 1800000000000, mono: () => 0 }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
  fs: { appendFile: async () => undefined } as unknown as AdapterDeps['fs'],
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)), every: () => ({ stop: () => undefined }),
};
const mkReq = (over: Partial<RunRequest> = {}): RunRequest => {
  const acct = realpathSync(mkdtempSync(join(tmpdir(), 'orch-agy-acct-')));
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'orch-agy-work-')));
  return {
    sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder', model: 'gemini-4-carbon-low', workdir: work, prompt: 'Task.', system: 'sys',
    limits: { maxTurns: 5, timeoutMs: 60000 }, policy: { allowedTools: ['Read(./**)'], disallowedTools: ['Bash(git push*)'], settingsPath: '/s.json' }, gitIdentity: null,
    accountConfigDir: acct, env: {}, rawLogPath: join(acct, 'raw.jsonl'), ...over,
  } as RunRequest;
};
async function go(req: RunRequest, env: Record<string, string> = {}) {
  const adapter = createAntigravityAdapter(cfg, deps);
  const events: SessionEvent[] = [];
  const out = join(req.accountConfigDir, 'argv.json');
  const run = adapter.run({ ...req, env: { ORCH_FIXTURE: fixtures + 'session-tools.jsonl', ORCH_ARGV_OUT: out, ...env } }, (e) => events.push(e));
  return { adapter, run, events, finish: await run.finished, out };
}

describe('antigravity adapter', () => {
  it('reports provider antigravity', () => {
    expect(createAntigravityAdapter(cfg, deps).provider).toBe('antigravity');
  });

  it('runs a session end to end: events, summary, account HOME, then the quota lookup', async () => {
    const req = mkReq();
    const { events, finish, out } = await go(req);
    expect(finish.exit_code).toBe(0);
    expect(finish.spawn_failed).toBe(false);
    expect(events.some((e) => e.type === 'init')).toBe(true);
    expect(finish.summary.result).toMatchObject({ is_error: false, subtype: 'success' });
    expect(finish.summary.final_text).toContain('FINISHED');
    expect(finish.summary.tokens.tokens_out).toBeGreaterThan(0);
    // the child saw the account folder as HOME and its workdir
    const seen = JSON.parse(readFileSync(out, 'utf8'));
    expect(seen).toMatchObject({ home: req.accountConfigDir, cwd: req.workdir });
    expect(seen.argv).toEqual(expect.arrayContaining(['--mode', 'auto', '--model', 'gemini-4-carbon-low']));
    // quota windows were fetched after the process ended and folded into the summary
    expect(finish.summary.latest_rate?.five_hour?.utilization).toBeCloseTo(0.22);
    expect(finish.summary.worst_rate_status).toBe('allowed');
    expect(events.some((e) => e.type === 'rate_limit')).toBe(true);
  });

  it('uses the account custom command instead of the default binary', async () => {
    const custom = join(dir, 'agy-work');
    writeFileSync(custom, readFileSync(bin, 'utf8'));
    chmodSync(custom, 0o755);
    const { finish, events } = await go(mkReq({ claudeCommand: custom }));
    expect(finish.exit_code).toBe(0);
    expect(events.some((e) => e.type === 'init')).toBe(true);
  });

  it('turns a missing binary into spawn_failed with a spawn_error event', async () => {
    const { finish, events } = await go(mkReq({ claudeCommand: join(dir, 'does-not-exist') }));
    expect(finish.spawn_failed).toBe(true);
    expect(events.find((e) => e.type === 'spawn_error')).toMatchObject({ code: 'ENOENT' });
  });

  it('rejects a bad env override and an oversized prompt before spawning', async () => {
    const a = await go(mkReq({ env: {} }), { SECRET: '1' });
    expect(a.finish.spawn_failed).toBe(true);
    const b = await go(mkReq({ prompt: 'x'.repeat(250000) }));
    expect(b.events.find((e) => e.type === 'spawn_error')).toMatchObject({ code: 'prompt_too_large' });
  });

  it('probe: installed and signed in gives version and quota; signed out gives not_logged_in; missing gives not_installed', async () => {
    const adapter = createAntigravityAdapter(cfg, deps);
    const acct = realpathSync(mkdtempSync(join(tmpdir(), 'orch-agy-acct-')));
    const ok = await adapter.probe({ accountConfigDir: acct, model: 'gemini-4-carbon-low' });
    expect(ok).toMatchObject({ ok: true, version: '1.5.30' });
    if (ok.ok) expect(ok.rate?.five_hour?.utilization).toBeCloseTo(0.22);
    process.env.FAKE_SIGNED_OUT = '1';
    try {
      const out = createAntigravityAdapter({ ...cfg, path: process.env.PATH ?? '/usr/bin:/bin' }, deps);
      // env is not inherited by the child, so signed-out is simulated through a second fake binary
      const signedOut = join(dir, 'agy-out');
      writeFileSync(signedOut, `#!${process.execPath}\nconst a=process.argv.slice(2); if(a[0]==='--version'){console.log('1.5.30');} else {console.log('Error: Please sign in to view account usage.'); process.exitCode = 1;}\n`);
      chmodSync(signedOut, 0o755);
      expect(await out.probe({ accountConfigDir: acct, command: signedOut })).toMatchObject({ ok: false, code: 'not_logged_in' });
    } finally {
      delete process.env.FAKE_SIGNED_OUT;
    }
    expect(await adapter.probe({ accountConfigDir: acct, command: join(dir, 'nope') })).toMatchObject({ ok: false, code: 'not_installed' });
  });
});
