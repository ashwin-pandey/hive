import { chmodSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, ClaudeAdapterConfig, RunRequest, SessionEvent } from '@orch/core/ports';
import { buildArgv } from '../../src/claude/build-argv';
import { ClaudeRun } from '../../src/claude/claude-run';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'orch-claude-run-')));
const bin = join(dir, 'claude');
// A tiny node script standing in for the claude executable. ORCH_MODE picks the behavior.
writeFileSync(bin, `#!${process.execPath}
const fs = require('fs');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const result = (text) => out({ type: 'result', subtype: 'success', is_error: false, result: text, usage: {}, modelUsage: {} });
const mode = process.env.ORCH_MODE;
if (mode === 'fixture') { process.stdout.write(fs.readFileSync(process.env.ORCH_FIXTURE, 'utf8')); }
else if (mode === 'stderr') { process.stderr.write('warn line\\n'); result('x'); process.exitCode = 3; }
else if (mode === 'stdin') { result('stdin:' + (fs.fstatSync(0).isFIFO() ? 'pipe' : 'other')); }
else if (mode === 'env') { result(JSON.stringify({ cfg: process.env.CLAUDE_CONFIG_DIR, leak: process.env.ORCH_PARENT_ONLY === undefined ? 'none' : 'leaked', gh: process.env.GH_TOKEN === undefined ? 'none' : 'set', cwd: process.cwd(), term: process.env.GIT_TERMINAL_PROMPT })); }
else if (mode === 'argv') { result(JSON.stringify(process.argv.slice(2))); }
`);
chmodSync(bin, 0o755);

const cfg: ClaudeAdapterConfig = { claudeBin: bin, path: '/usr/bin:/bin', home: dir, scratchDir: dir, killGraceMs: 300 };
const req = (env: Record<string, string>, over: Partial<RunRequest> = {}): RunRequest => ({
  sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder', model: 'haiku', workdir: dir, prompt: 'Task t1.', system: 'sys', limits: { maxTurns: 5, timeoutMs: 60000 },
  policy: { allowedTools: ['Read'], disallowedTools: ['Edit'], settingsPath: '/s.json' }, gitIdentity: null, accountConfigDir: '/acct', env, rawLogPath: '/raw.jsonl', ...over,
} as RunRequest);
function deps() {
  const appended: string[] = [];
  const d: AdapterDeps = {
    clock: { now: () => 1800000000000, mono: () => 0 }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
    fs: { appendFile: async (_p: string, data: string) => { appended.push(data); } } as unknown as AdapterDeps['fs'],
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)), every: () => ({ stop: () => undefined }),
  };
  return { d, appended };
}
async function exec(env: Record<string, string>, over: Partial<RunRequest> = {}) {
  const t = deps();
  const events: SessionEvent[] = [];
  const run = new ClaudeRun(cfg, t.d, req(env, over), (e) => events.push(e));
  const finish = await run.finished;
  return { run, finish, events, appended: t.appended };
}
const resultText = (events: SessionEvent[]): string => { const r = events.find((e) => e.type === 'result'); return r && r.type === 'result' ? r.result_text : ''; };

describe('ClaudeRun', () => {
  it('replays the ok fixture: expected events, summary, exit 0, raw capture, pid set', async () => {
    const fixture = new URL('../../fixtures/claude/ok.stream.jsonl', import.meta.url);
    const expected = JSON.parse(readFileSync(new URL('../../fixtures/claude/ok.expected.json', import.meta.url), 'utf8')) as { events: SessionEvent[] };
    const r = await exec({ ORCH_MODE: 'fixture', ORCH_FIXTURE: fixture.pathname });
    expect(r.events).toEqual(expected.events);
    expect(typeof r.run.pid).toBe('number');
    expect(r.finish).toMatchObject({ exit_code: 0, signal: null, spawn_failed: false, cancel_reason: null, raw_truncated: false, oversize_lines: 0, parse_errors: 0 });
    expect(r.finish.summary.tokens.tokens_in).toBe(25734);
    expect(r.finish.summary.final_text).toBe('OK');
    expect(r.appended.join('')).toBe(readFileSync(fixture, 'utf8'));
  });
  it('reports a non-zero exit code, the stderr event and the stderr tail', async () => {
    const r = await exec({ ORCH_MODE: 'stderr' });
    expect(r.finish.exit_code).toBe(3);
    expect(r.events).toContainEqual({ type: 'stderr', text: 'warn line' });
    expect(r.finish.stderr_tail).toBe('warn line\n');
  });
  it('starts the child with stdin ignored (not a pipe)', async () => {
    expect(resultText((await exec({ ORCH_MODE: 'stdin' })).events)).toBe('stdin:other');
  });
  it('passes exactly buildArgv(req) after the executable', async () => {
    const q = req({ ORCH_MODE: 'argv' });
    const r = await exec({ ORCH_MODE: 'argv' });
    expect(JSON.parse(resultText(r.events))).toEqual(buildArgv(q));
  });
  it('gives the child the built environment and the workdir, and inherits nothing from the parent', async () => {
    process.env.ORCH_PARENT_ONLY = '1';
    process.env.GH_TOKEN = 'secret';
    const r = await exec({ ORCH_MODE: 'env' });
    delete process.env.ORCH_PARENT_ONLY;
    delete process.env.GH_TOKEN;
    expect(JSON.parse(resultText(r.events))).toEqual({ cfg: '/acct', leak: 'none', gh: 'none', cwd: dir, term: '0' });
  });
  it('spawn failure: spawn_error with the Node error code, pid null, spawn_failed finish', async () => {
    const t = deps();
    const events: SessionEvent[] = [];
    const run = new ClaudeRun({ ...cfg, claudeBin: join(dir, 'missing-claude') }, t.d, req({}), (e) => events.push(e));
    const finish = await run.finished;
    expect(run.pid).toBeNull();
    expect(finish.spawn_failed).toBe(true);
    expect(finish.exit_code).toBeNull();
    expect(events.length).toBe(1);
    expect(events[0]).toMatchObject({ type: 'spawn_error', code: 'ENOENT' });
  });
  it('an onEvent that throws does not stop the run', async () => {
    const t = deps();
    const run = new ClaudeRun(cfg, t.d, req({ ORCH_MODE: 'stdin' }), () => { throw new Error('boom'); });
    expect((await run.finished).exit_code).toBe(0);
  });
});
