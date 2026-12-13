import { describe, expect, it } from 'vitest';
import { createKeyedMutex } from '../src/keyed-mutex';

function deferred<T = void>() {
  let resolve!: (v: T) => void; let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createKeyedMutex', () => {
  it('returns the value of fn', async () => {
    const lock = createKeyedMutex();
    expect(await lock('k', async () => 42)).toBe(42);
  });
  it('runs two calls with the same key one after the other', async () => {
    const lock = createKeyedMutex();
    const log: string[] = [];
    const gate = deferred();
    const a = lock('k', async () => { log.push('a-start'); await gate.promise; log.push('a-end'); });
    const b = lock('k', async () => { log.push('b-start'); });
    await tick(); await tick();
    expect(log).toEqual(['a-start']);
    gate.resolve();
    await Promise.all([a, b]);
    expect(log).toEqual(['a-start', 'a-end', 'b-start']);
  });
  it('lets different keys run at the same time', async () => {
    const lock = createKeyedMutex();
    const log: string[] = [];
    const gate = deferred();
    const a = lock('x', async () => { log.push('x-start'); await gate.promise; });
    const b = lock('y', async () => { log.push('y-start'); });
    await tick();
    expect(log).toEqual(['x-start', 'y-start']);
    gate.resolve();
    await Promise.all([a, b]);
  });
  it('a rejection reaches its caller and does not block the next call', async () => {
    const lock = createKeyedMutex();
    const first = lock('k', async () => { throw new Error('boom'); });
    const second = lock('k', async () => 'ok');
    await expect(first).rejects.toThrow('boom');
    await expect(second).resolves.toBe('ok');
  });
  it('keeps FIFO order for three waiting calls', async () => {
    const lock = createKeyedMutex();
    const log: number[] = [];
    const ps = [1, 2, 3].map((n) => lock('k', async () => { await tick(); log.push(n); }));
    await Promise.all(ps);
    expect(log).toEqual([1, 2, 3]);
  });
});
