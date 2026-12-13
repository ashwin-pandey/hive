import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, RunRequest, SessionEvent } from '@orch/core/ports';
import { FakeRun } from '../../src/fake/fake-run';
import { parseScenario, type FakeStep } from '../../src/fake/parse-scenario';

const scenario = (name: string): FakeStep[] => parseScenario(readFileSync(new URL(`../../fixtures/fake-scenarios/${name}.jsonl`, import.meta.url), 'utf8'));
const req = (timeoutMs = 60000): RunRequest => ({
  sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder', model: 'haiku', workdir: '/w', prompt: 'p', system: '', limits: { maxTurns: 20, timeoutMs },
  policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null, accountConfigDir: '/a', env: {}, rawLogPath: '',
} as RunRequest);

function setup(load: () => Promise<FakeStep[]>, opts: { timeoutMs?: number; sleep?: AdapterDeps['sleep']; onEvent?: (e: SessionEvent) => void; failWrite?: boolean } = {}) {
  let mono = 1000;
  let tick: () => void = () => undefined;
  const events: SessionEvent[] = [];
  const files = new Map<string, string>();
  const deps: AdapterDeps = {
    clock: { now: () => 1800000000000, mono: () => mono }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
    fs: { mkdir: async () => undefined, writeFile: async (p: string, d: string) => { if (opts.failWrite) throw new Error('disk full'); files.set(p, d); } } as unknown as AdapterDeps['fs'],
    sleep: opts.sleep ?? (async (ms) => { mono += ms; }), every: (_ms, fn) => { tick = fn; return { stop: () => undefined }; },
  };
  const run = new FakeRun({ pid: 1000001, req: req(opts.timeoutMs), deps, onEvent: (e) => { events.push(e); opts.onEvent?.(e); }, loadSteps: load });
  return { run, events, files, setMono: (v: number) => { mono = v; }, tick: () => tick() };
}

describe('FakeRun', () => {
  it('runs the success scenario: events in order, files written, summary and tokens', async () => {
    const t = setup(async () => scenario('success'));
    expect(t.run.pid).toBe(1000001);
    const f = await t.run.finished;
    expect(t.events.map((e) => e.type)).toEqual(['init', 'text', 'tool_use', 'tool_result', 'rate_limit', 'usage', 'result']);
    expect(t.events[0]).toMatchObject({ provider_session_id: 'fake-s_00000001' });
    expect(t.events[1]).toEqual({ type: 'text', text: 'Starting work on r-000001.t1.' });
    expect([...t.files.keys()]).toEqual(['/w/src/hello.ts', '/w/.orch/out/result.json']);
    expect(JSON.parse(t.files.get('/w/.orch/out/result.json') as string)).toMatchObject({ status: 'done', files_changed: ['src/hello.ts'] });
    expect(f).toMatchObject({ exit_code: 0, signal: null, spawn_failed: false, cancel_reason: null, stderr_tail: '', raw_truncated: false, oversize_lines: 0, parse_errors: 0 });
    expect(f.summary.provider_session_id).toBe('fake-s_00000001');
    expect(f.summary.final_text).toBe('DONE');
    expect(f.summary.tokens).toEqual({ tokens_in: 1000, tokens_out: 50, input_tokens: 100, cache_creation_tokens: 0, cache_read_tokens: 900, cost_usd: 0.001 });
  });
  it('events arrive only after run construction returns (asynchronously)', async () => {
    const t = setup(async () => scenario('success'));
    expect(t.events).toEqual([]);
    await t.run.finished;
    expect(t.events.length).toBeGreaterThan(0);
  });
  it('crash scenario: exit_code null, signal SIGSEGV, stderr_tail holds the stderr event text', async () => {
    const f = await setup(async () => scenario('crash')).run.finished;
    expect(f).toMatchObject({ exit_code: null, signal: 'SIGSEGV', cancel_reason: null, stderr_tail: 'Segmentation fault: 11' });
    expect(f.summary.final_text).toBe('About to crash.');
  });
  it('limit scenario: rejected status, rejected_resets_at, error result, exit 1', async () => {
    const f = await setup(async () => scenario('limit_hit_reset')).run.finished;
    expect(f.exit_code).toBe(1);
    expect(f.summary.worst_rate_status).toBe('rejected');
    expect(f.summary.rejected_resets_at).toBe(1800003600000);
    expect(f.summary.result?.is_error).toBe(true);
    expect(f.summary.final_text).toBe('You have hit your usage limit.');
  });
  it('timeout scenario with the fake clock: cancel_reason timeout, exit_code null, SIGTERM, later steps skipped', async () => {
    const t = setup(async () => scenario('timeout'));
    const f = await t.run.finished;
    expect(f).toMatchObject({ exit_code: null, signal: 'SIGTERM', cancel_reason: 'timeout' });
    expect(t.events.map((e) => e.type)).toEqual(['init', 'text']);
    expect(f.summary.result).toBeNull();
  });
  it('setDeadlineMono moves the deadline and getDeadlineMono reads it (deadline starts at mono + timeout)', async () => {
    const t = setup(async () => scenario('timeout'));
    expect(t.run.getDeadlineMono()).toBe(61000);
    t.run.setDeadlineMono(500000);
    expect(t.run.getDeadlineMono()).toBe(500000);
    const f = await t.run.finished;
    expect(f).toMatchObject({ exit_code: 0, cancel_reason: null });
  });
  it('the deadline poll cancels a long sleep with timeout', async () => {
    const t = setup(async () => scenario('timeout'), { sleep: () => new Promise<void>(() => undefined) });
    await new Promise((r) => setTimeout(r, 20));
    t.setMono(61000);
    t.tick();
    expect(await t.run.finished).toMatchObject({ cancel_reason: 'timeout', exit_code: null, signal: 'SIGTERM' });
  });
  it('cancel during a sleep: the given reason wins, a second cancel changes nothing, promises resolve', async () => {
    const t = setup(async () => scenario('timeout'), { sleep: () => new Promise<void>(() => undefined) });
    await new Promise((r) => setTimeout(r, 20));
    const a = t.run.cancel('skip');
    const b = t.run.cancel('cancel');
    await Promise.all([a, b]);
    expect(await t.run.finished).toMatchObject({ cancel_reason: 'skip', exit_code: null, signal: 'SIGTERM' });
  });
  it('cancel after the run has finished resolves and keeps cancel_reason null', async () => {
    const t = setup(async () => scenario('success'));
    await t.run.finished;
    await t.run.cancel('cancel');
    expect((await t.run.finished).cancel_reason).toBeNull();
  });
  it('a loadSteps rejection with a code becomes spawn_error and a spawn_failed finish', async () => {
    const t = setup(async () => { throw Object.assign(new Error('unknown scenario: nope'), { code: 'no_scenario' }); });
    const f = await t.run.finished;
    expect(t.events).toEqual([{ type: 'spawn_error', code: 'no_scenario', message: 'unknown scenario: nope' }]);
    expect(f).toMatchObject({ spawn_failed: true, exit_code: null, signal: null });
  });
  it('a file system error ends the run with a stderr event and exit_code 1', async () => {
    const t = setup(async () => scenario('success'), { failWrite: true });
    const f = await t.run.finished;
    expect(f.exit_code).toBe(1);
    expect(f.stderr_tail).toBe('fake adapter error: disk full');
    expect(t.events.at(-1)).toEqual({ type: 'stderr', text: 'fake adapter error: disk full' });
  });
  it('an onEvent that throws does not stop the run', async () => {
    const t = setup(async () => scenario('success'), { onEvent: () => { throw new Error('boom'); } });
    expect((await t.run.finished).exit_code).toBe(0);
  });
});
