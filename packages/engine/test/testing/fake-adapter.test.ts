import { describe, it, expect } from 'vitest';
import { createFakeAdapter } from '../../src/testing/fake-adapter';
import { makeFinish, makeSummary } from '../../src/testing/fake-finish';
import type { RunRequest, SessionEvent } from '@orch/core';

const req = { sessionId: 's_00000001', runId: 'r-000001', taskId: 'r-000001.t1', role: 'builder' } as unknown as RunRequest;

describe('makeFinish and makeSummary', () => {
  it('build a clean successful finish with overrides', () => {
    const f = makeFinish({ exit_code: 1 });
    expect(f.exit_code).toBe(1);
    expect(f.signal).toBeNull();
    expect(f.spawn_failed).toBe(false);
    expect(f.cancel_reason).toBeNull();
    expect(f.stderr_tail).toBe('');
    expect(f.summary).toEqual(makeSummary());
    expect(makeSummary().tokens.tokens_in).toBe(0);
    expect(makeSummary({ final_text: 'x' }).final_text).toBe('x');
  });
});

describe('createFakeAdapter', () => {
  it('records requests, gives increasing pids and stays running until finished', async () => {
    const a = createFakeAdapter();
    const r1 = a.run(req, () => undefined);
    const r2 = a.run(req, () => undefined);
    expect(a.requests.length).toBe(2);
    expect(r1.pid).toBe(4000);
    expect(r2.pid).toBe(4001);
    let settled = false;
    void r1.finished.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    a.runs[0]!.finish({ exit_code: 3 });
    expect((await r1.finished).exit_code).toBe(3);
  });
  it('a queued script emits events and resolves immediately', async () => {
    const a = createFakeAdapter();
    const seen: SessionEvent[] = [];
    a.queue.push({ pid: 77, events: [{ type: 'text', text: 'hello' }], finish: { exit_code: 0 } });
    const r = a.run(req, (e) => seen.push(e));
    expect(r.pid).toBe(77);
    expect(seen).toEqual([{ type: 'text', text: 'hello' }]);
    expect((await r.finished).exit_code).toBe(0);
  });
  it('a script with pid null models a spawn failure', async () => {
    const a = createFakeAdapter();
    a.queue.push({ pid: null, finish: { spawn_failed: true, exit_code: null } });
    const r = a.run(req, () => undefined);
    expect(r.pid).toBeNull();
    expect((await r.finished).spawn_failed).toBe(true);
  });
  it('cancel records the reason and settles a pending run with that cancel_reason', async () => {
    const a = createFakeAdapter();
    const r = a.run(req, () => undefined);
    await a.cancel(r, 'timeout');
    expect(a.cancels).toEqual([{ reason: 'timeout', pid: 4000 }]);
    expect((await r.finished).cancel_reason).toBe('timeout');
    await a.cancel(r, 'cancel');
    expect(a.cancels.length).toBe(2);
    expect((await r.finished).cancel_reason).toBe('timeout');
  });
  it('onRun is called synchronously with the request before events are emitted', () => {
    const a = createFakeAdapter();
    const order: string[] = [];
    a.onRun = (r) => { order.push('onRun:' + r.sessionId); };
    a.queue.push({ events: [{ type: 'text', text: 'x' }] });
    a.run(req, () => order.push('event'));
    expect(order).toEqual(['onRun:s_00000001', 'event']);
  });
  it('deadline accessors work and probe succeeds', async () => {
    const a = createFakeAdapter('fake');
    const r = a.run(req, () => undefined);
    r.setDeadlineMono(500);
    expect(r.getDeadlineMono()).toBe(500);
    expect(a.provider).toBe('fake');
    expect((await a.probe({ accountConfigDir: '/x' })).ok).toBe(true);
  });
});
