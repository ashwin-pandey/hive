import { describe, it, expect } from 'vitest';
import { createIdempotencyGate } from '../../src/runs/create-idempotency-gate';
import { createFakeScheduler } from '../helpers/make-deps';
import { ApiError } from '../../src/errors/api-error';

const deferred = <T>() => { let resolve!: (v: T) => void; let reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createIdempotencyGate', () => {
  it('runs fn and returns its value', async () => {
    const gate = createIdempotencyGate(createFakeScheduler().timers);
    expect(await gate.run('k1', async () => 42)).toBe(42);
  });
  it('serializes two calls with the same key: the second starts only after the first finished', async () => {
    const gate = createIdempotencyGate(createFakeScheduler().timers);
    const log: string[] = [];
    const first = deferred<string>();
    const p1 = gate.run('k', async () => { log.push('start1'); const v = await first.promise; log.push('end1'); return v; });
    await tick();
    const p2 = gate.run('k', async () => { log.push('start2'); return 'second'; });
    await tick();
    expect(log).toEqual(['start1']);
    first.resolve('first');
    expect(await p1).toBe('first');
    expect(await p2).toBe('second');
    expect(log).toEqual(['start1', 'end1', 'start2']);
  });
  it('different keys do not wait for each other', async () => {
    const gate = createIdempotencyGate(createFakeScheduler().timers);
    const hold = deferred<void>();
    const p1 = gate.run('a', () => hold.promise);
    await tick();
    expect(await gate.run('b', async () => 'b-done')).toBe('b-done');
    hold.resolve();
    await p1;
  });
  it('throws 409 idempotency_in_progress (retry_after_s 1) when the first call is still running after 10 s', async () => {
    const sched = createFakeScheduler();
    const gate = createIdempotencyGate(sched.timers);
    const hold = deferred<void>();
    const p1 = gate.run('k', () => hold.promise);
    await tick();
    const p2 = gate.run('k', async () => 'never');
    await tick();
    sched.advance(10000);
    const err = await p2.catch((e) => e as ApiError);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('idempotency_in_progress');
    expect(err.extras).toEqual({ retry_after_s: 1 });
    hold.resolve();
    await p1;
  });
  it('a failed first call does not block the second; the key is free afterwards', async () => {
    const gate = createIdempotencyGate(createFakeScheduler().timers);
    const first = deferred<void>();
    const p1 = gate.run('k', () => first.promise).catch((e) => (e as Error).message);
    await tick();
    const p2 = gate.run('k', async () => 'ok');
    first.reject(new Error('boom'));
    expect(await p1).toBe('boom');
    expect(await p2).toBe('ok');
    expect(await gate.run('k', async () => 'again')).toBe('again');
  });
  it('clears its wait timer when the first call finishes in time', async () => {
    const sched = createFakeScheduler();
    const gate = createIdempotencyGate(sched.timers);
    const hold = deferred<void>();
    const p1 = gate.run('k', () => hold.promise);
    await tick();
    const p2 = gate.run('k', async () => 1);
    await tick();
    hold.resolve();
    await p1; await p2;
    expect(sched.pending()).toBe(0);
  });
});
