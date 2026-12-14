import { chmodSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, ClaudeAdapterConfig, RunRequest, SessionEvent } from '@orch/core/ports';
import { createCodexAdapter } from '../../src/codex/create-codex-adapter';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orch-codex-')));
const bin = join(dir, 'codex');
const fixtures = new URL('../../fixtures/codex/', import.meta.url).pathname;
// A tiny node script standing in for `codex`: --version, `login status`, and `exec` replaying a fixture.
writeFileSync(bin, `#!${process.execPath}
const fs = require('fs');
const a = process.argv.slice(2);
if (a[0] === '--version') { console.log('codex-cli 0.46.0'); process.exit(0); }
if (a[0] === 'login') {
  if (fs.existsSync((process.env.CODEX_HOME || '') + '/auth.json')) { console.log('Logged in using ChatGPT'); process.exit(0); }
  console.error('Not logged in'); process.exit(1);
}
if (process.env.ORCH_ARGV_OUT) fs.writeFileSync(process.env.ORCH_ARGV_OUT, JSON.stringify({ argv: a, codexHome: process.env.CODEX_HOME, cwd: process.cwd(), rules: fs.existsSync(process.env.CODEX_HOME + '/rules/hive.rules') ? fs.readFileSync(process.env.CODEX_HOME + '/rules/hive.rules', 'utf8') : null }));
process.stdout.write(fs.readFileSync(process.env.ORCH_FIXTURE, 'utf8'));
process.exit(Number(process.env.ORCH_EXIT || 0));
`);
chmodSync(bin, 0o755);

const cfg: ClaudeAdapterConfig = { claudeBin: '/unused', codexBin: bin, path: '/usr/bin:/bin', home: dir, scratchDir: dir, killGraceMs: 300 };
const deps: AdapterDeps = {
  clock: { now: () => 1800000000000, mono: () => 0 }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
  fs: { appendFile: async () => undefined } as unknown as AdapterDeps['fs'],
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)), every: () => ({ stop: () => undefined }),
};
const mkReq = (over: Partial<RunRequest> = {}): RunRequest => {
  const acct = realpathSync(mkdtempSync(join(tmpdir(), 'orch-codex-acct-')));
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'orch-codex-work-')));
  return {
    sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder', model: 'gpt-5-codex', workdir: work, prompt: 'Task.', system: 'sys',
    limits: { maxTurns: 5, timeoutMs: 60000 }, policy: { allowedTools: [], disallowedTools: ['Bash(git push*)', 'Bash(curl*)'], settingsPath: '/s.json' }, gitIdentity: null,
    accountConfigDir: acct, env: {}, rawLogPath: join(acct, 'raw.jsonl'), ...over,
  } as RunRequest;
};
async function go(req: RunRequest, fixture = 'session-ok.jsonl', env: Record<string, string> = {}) {
  const adapter = createCodexAdapter(cfg, deps);
  const events: SessionEvent[] = [];
  const out = join(req.accountConfigDir, 'argv.json');
  const run = adapter.run({ ...req, env: { ORCH_FIXTURE: fixtures + fixture, ORCH_ARGV_OUT: out, ...env } }, (e) => events.push(e));
  return { run, events, finish: await run.finished, out };
}

describe('codex adapter', () => {
  it('reports provider codex', () => {
    expect(createCodexAdapter(cfg, deps).provider).toBe('codex');
  });

  it('runs a session end to end: events, summary, CODEX_HOME and workdir', async () => {
    const req = mkReq();
    const { events, finish, out } = await go(req);
    expect(finish.exit_code).toBe(0);
    expect(events.some((e) => e.type === 'init')).toBe(true);
    expect(finish.summary.result).toMatchObject({ is_error: false, subtype: 'success' });
    expect(finish.summary.final_text).toContain('FINISHED');
    expect(finish.summary.tokens.tokens_out).toBe(122);
    const seen = JSON.parse(readFileSync(out, 'utf8'));
    expect(seen).toMatchObject({ codexHome: req.accountConfigDir, cwd: req.workdir });
    expect(seen.argv[0]).toBe('exec');
  });

  it('a usage-limit failure finishes with an error result and a limit line the engine can read', async () => {
    const { finish } = await go(mkReq(), 'session-limit.jsonl', { ORCH_EXIT: '1' });
    expect(finish.exit_code).toBe(1);
    expect(finish.summary.result?.is_error).toBe(true);
    expect(finish.summary.result?.result_text).toMatch(/limit reached \| \d{10}/);
  });

  it('uses the account custom command, and reports a missing binary as spawn_failed', async () => {
    const custom = join(dir, 'codex-work');
    writeFileSync(custom, readFileSync(bin, 'utf8'));
    chmodSync(custom, 0o755);
    expect((await go(mkReq({ claudeCommand: custom }))).finish.exit_code).toBe(0);
    const missing = await go(mkReq({ claudeCommand: join(dir, 'nope') }));
    expect(missing.finish.spawn_failed).toBe(true);
    expect(missing.events.find((e) => e.type === 'spawn_error')).toMatchObject({ code: 'ENOENT' });
  });

  it('an alias-expanded command passes its arguments first and its variables win over the adapter\'s', async () => {
    const out = join(dir, 'alias-out.json');
    const home = join(dir, 'alias-home');
    await go(mkReq({ commandArgs: ['--profile', 'work'], commandEnv: { CODEX_HOME: home } }), 'session-ok.jsonl', { ORCH_ARGV_OUT: out });
    const seen = JSON.parse(readFileSync(out, 'utf8'));
    expect(seen.argv.slice(0, 2)).toEqual(['--profile', 'work']);
    expect(seen.codexHome).toBe(home);
  });

  it('probe: signed in, signed out, and not installed', async () => {
    const adapter = createCodexAdapter(cfg, deps);
    const acct = realpathSync(mkdtempSync(join(tmpdir(), 'orch-codex-acct-')));
    expect(await adapter.probe({ accountConfigDir: acct })).toMatchObject({ ok: false, code: 'not_logged_in' });
    writeFileSync(join(acct, 'auth.json'), '{}');
    expect(await adapter.probe({ accountConfigDir: acct })).toMatchObject({ ok: true, version: '0.46.0' });
    expect(await adapter.probe({ accountConfigDir: acct, command: join(dir, 'nope') })).toMatchObject({ ok: false, code: 'not_installed' });
  });
});
