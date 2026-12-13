import { describe, expect, it } from 'vitest';
import type { CancelReason, SessionEvent } from '@orch/core/ports';
import { interpretScenario, type InterpretControl } from '../../src/fake/interpret-scenario';
import type { FakeStep } from '../../src/fake/parse-scenario';

function setup(steps: FakeStep[], over: { deadline?: number; sleepAdvance?: boolean } = {}) {
  let mono = 1000;
  let reason: CancelReason | null = null;
  let wake: () => void = () => undefined;
  const cancelled = new Promise<void>((r) => { wake = r; });
  const events: SessionEvent[] = [];
  const files = new Map<string, string>();
  const made: string[] = [];
  const sleeps: number[] = [];
  const c: InterpretControl = {
    steps, ctx: { SESSION_ID: 's_00000001', TASK_ID: 'r-000001.t1', RUN_ID: 'r-000001' }, workdir: '/w',
    deps: {
      clock: { now: () => 0, mono: () => mono },
      fs: { mkdir: async (p: string) => { made.push(p); }, writeFile: async (p: string, d: string) => { files.set(p, d); } } as unknown as InterpretControl['deps']['fs'],
      sleep: async (ms) => { sleeps.push(ms); if (over.sleepAdvance !== false) mono += ms; },
    },
    getDeadlineMono: () => over.deadline ?? 61000, cancelReason: () => reason, requestCancel: (r) => { if (reason === null) { reason = r; wake(); } }, whenCancelled: () => cancelled, emit: (e) => events.push(e),
  };
  return { c, events, files, made, sleeps, reason: () => reason, cancel: (r: CancelReason) => { reason = r; wake(); } };
}
const stderr = (text: string): FakeStep => ({ op: 'emit', event: { type: 'stderr', text } });

describe('interpretScenario', () => {
  it('emits events in order with variables replaced and ends with code 0 when there is no exit step', async () => {
    const t = setup([{ op: 'emit', event: { type: 'text', text: 'Working on ${TASK_ID} in ${RUN_ID} as ${SESSION_ID}' } }, stderr('b')]);
    expect(await interpretScenario(t.c)).toEqual({ exit_code: 0, signal: null });
    expect(t.events).toEqual([{ type: 'text', text: 'Working on r-000001.t1 in r-000001 as s_00000001' }, { type: 'stderr', text: 'b' }]);
  });
  it('write_file creates parent directories under workdir and writes a string raw, an object as 2-space JSON', async () => {
    const t = setup([{ op: 'write_file', path: 'src/a.ts', content: 'x\n' }, { op: 'write_file', path: '.orch/out/result.json', content: { status: 'done' } }]);
    await interpretScenario(t.c);
    expect(t.made).toEqual(['/w/src', '/w/.orch/out']);
    expect(t.files.get('/w/src/a.ts')).toBe('x\n');
    expect(t.files.get('/w/.orch/out/result.json')).toBe('{\n  "status": "done"\n}');
  });
  it('an exit step ends the run with its code and signal and later steps are not run', async () => {
    const t = setup([{ op: 'exit', code: null, signal: 'SIGSEGV' }, stderr('never')]);
    expect(await interpretScenario(t.c)).toEqual({ exit_code: null, signal: 'SIGSEGV' });
    expect(t.events).toEqual([]);
    expect(await interpretScenario(setup([{ op: 'exit', code: 1 }]).c)).toEqual({ exit_code: 1, signal: null });
  });
  it('a sleep calls deps.sleep with the milliseconds', async () => {
    const t = setup([{ op: 'sleep', ms: 500 }, stderr('after')]);
    await interpretScenario(t.c);
    expect(t.sleeps).toEqual([500]);
    expect(t.events.length).toBe(1);
  });
  it('a sleep that passes the deadline requests timeout and stops (the timeout scenario shape)', async () => {
    const t = setup([stderr('before'), { op: 'sleep', ms: 120000 }, stderr('never'), { op: 'exit', code: 0 }]);
    expect(await interpretScenario(t.c)).toEqual({ exit_code: null, signal: 'SIGTERM' });
    expect(t.reason()).toBe('timeout');
    expect(t.events.length).toBe(1);
  });
  it('a sleep that starts at or after the deadline requests timeout without sleeping', async () => {
    const t = setup([{ op: 'sleep', ms: 10 }], { deadline: 1000 });
    expect(await interpretScenario(t.c)).toEqual({ exit_code: null, signal: 'SIGTERM' });
    expect(t.sleeps).toEqual([]);
    expect(t.reason()).toBe('timeout');
  });
  it('stops at the next step boundary when the run was cancelled', async () => {
    const t = setup([stderr('one'), stderr('two')]);
    t.c.emit = (e) => { t.events.push(e); t.cancel('cancel'); };
    expect(await interpretScenario(t.c)).toEqual({ exit_code: null, signal: 'SIGTERM' });
    expect(t.events.length).toBe(1);
    expect(t.reason()).toBe('cancel');
  });
  it('a cancel during a sleep ends the sleep at once', async () => {
    const t = setup([{ op: 'sleep', ms: 99999 }, stderr('never')], { sleepAdvance: false });
    t.c.deps.sleep = () => new Promise<void>(() => undefined);
    const p = interpretScenario(t.c);
    t.cancel('skip');
    expect(await p).toEqual({ exit_code: null, signal: 'SIGTERM' });
    expect(t.events).toEqual([]);
  });
  it('lets a file system error reject the promise', async () => {
    const t = setup([{ op: 'write_file', path: 'a', content: 'x' }]);
    t.c.deps.fs.writeFile = async () => { throw new Error('disk full'); };
    await expect(interpretScenario(t.c)).rejects.toThrow('disk full');
  });
});
