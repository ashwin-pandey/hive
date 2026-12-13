import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import type { AdapterDeps, RunRequest, SessionEvent } from '@orch/core/ports';
import { createFakeAdapter } from '../../src/fake/create-fake-adapter';

const dir = new URL('../../fixtures/fake-scenarios/', import.meta.url).pathname.replace(/\/$/, '');
const custom = new Map<string, string>();
const written = new Map<string, string>();
let mono = 1000;
const deps: AdapterDeps = {
  clock: { now: () => 1800000000000, mono: () => mono }, log: { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined },
  fs: {
    readFile: async (p: string) => custom.get(p) ?? readFile(p, 'utf8'), mkdir: async () => undefined, writeFile: async (p: string, d: string) => { written.set(p, d); },
  } as unknown as AdapterDeps['fs'],
  sleep: async (ms) => { mono += ms; }, every: () => ({ stop: () => undefined }),
};
const req = (env: Record<string, string>): RunRequest => ({
  sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder', model: 'haiku', workdir: '/w', prompt: 'p', system: '', limits: { maxTurns: 20, timeoutMs: 60000 },
  policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null, accountConfigDir: '/a', env, rawLogPath: '',
} as RunRequest);
const collect = () => { const events: SessionEvent[] = []; return { events, on: (e: SessionEvent) => { events.push(e); } }; };

describe('createFakeAdapter', () => {
  it('has provider fake and a fixed healthy probe result', async () => {
    const a = createFakeAdapter({ scenariosDir: dir }, deps);
    expect(a.provider).toBe('fake');
    expect(await a.probe({ accountConfigDir: '/x' })).toEqual({ ok: true, version: 'fake-1', model: 'fake-model', rate: null });
  });
  it('defaults to the success scenario and gives pids 1000001, 1000002, ... per adapter', async () => {
    const a = createFakeAdapter({ scenariosDir: dir }, deps);
    const c = collect();
    const r1 = a.run(req({}), c.on);
    const r2 = a.run(req({}), () => undefined);
    expect([r1.pid, r2.pid]).toEqual([1000001, 1000002]);
    const f = await r1.finished;
    await r2.finished;
    expect(f.exit_code).toBe(0);
    expect(c.events.map((e) => e.type)).toEqual(['init', 'text', 'tool_use', 'tool_result', 'rate_limit', 'usage', 'result']);
    expect(written.get('/w/src/hello.ts')).toBe('export const hello = 1;\n');
    expect(createFakeAdapter({ scenariosDir: dir }, deps).run(req({}), () => undefined).pid).toBe(1000001);
  });
  it('ORCH_FAKE_SCENARIO picks the scenario file', async () => {
    const c = collect();
    const f = await createFakeAdapter({ scenariosDir: dir }, deps).run(req({ ORCH_FAKE_SCENARIO: 'crash' }), c.on).finished;
    expect(f).toMatchObject({ exit_code: null, signal: 'SIGSEGV' });
  });
  it('an unknown scenario name gives spawn_error no_scenario', async () => {
    const c = collect();
    const f = await createFakeAdapter({ scenariosDir: dir }, deps).run(req({ ORCH_FAKE_SCENARIO: 'nope' }), c.on).finished;
    expect(f.spawn_failed).toBe(true);
    expect(c.events).toEqual([{ type: 'spawn_error', code: 'no_scenario', message: 'unknown scenario: nope' }]);
  });
  it('a scenario name that is not lowercase letters, digits and underscores gives no_scenario without reading a file', async () => {
    for (const name of ['../success', 'a/b', 'Success', '']) {
      const c = collect();
      await createFakeAdapter({ scenariosDir: dir }, deps).run(req({ ORCH_FAKE_SCENARIO: name }), c.on).finished;
      expect(c.events[0]).toMatchObject({ type: 'spawn_error', code: 'no_scenario' });
    }
  });
  it('a scenario file that does not parse gives spawn_error bad_scenario with the parse message', async () => {
    custom.set(`${dir}/broken.jsonl`, '{"op":"emit"}\n');
    const c = collect();
    const f = await createFakeAdapter({ scenariosDir: dir }, deps).run(req({ ORCH_FAKE_SCENARIO: 'broken' }), c.on).finished;
    expect(f.spawn_failed).toBe(true);
    expect(c.events).toEqual([{ type: 'spawn_error', code: 'bad_scenario', message: 'bad_scenario: line 1: invalid emit step' }]);
  });
  it('cancel stops a sleeping scenario with the given reason', async () => {
    const a = createFakeAdapter({ scenariosDir: dir }, { ...deps, sleep: () => new Promise<void>(() => undefined) });
    const c = collect();
    const run = a.run(req({ ORCH_FAKE_SCENARIO: 'timeout' }), c.on);
    while (!c.events.some((e) => e.type === 'text')) await new Promise((r) => setTimeout(r, 5));
    await a.cancel(run, 'run_cancel');
    expect(await run.finished).toMatchObject({ cancel_reason: 'run_cancel', exit_code: null, signal: 'SIGTERM' });
  });
});
