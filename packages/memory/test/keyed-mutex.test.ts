import { describe, expect, it } from 'vitest';
import { createKeyedMutex } from '../src/keyed-mutex';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('createKeyedMutex', () => {
  it('returns the value of the function', async () => {
    const mutex = createKeyedMutex();
    expect(await mutex.runExclusive('k', async () => 42)).toBe(42);
  });

  it('runs two calls with the same key one after the other, in call order', async () => {
    const mutex = createKeyedMutex();
    const log: string[] = [];
    const gate = deferred();
    const first = mutex.runExclusive('k', async () => { log.push('a:start'); await gate.promise; log.push('a:end'); });
    const second = mutex.runExclusive('k', async () => { log.push('b:start'); log.push('b:end'); });
    await flush();
    expect(log).toEqual(['a:start']);
    gate.resolve();
    await Promise.all([first, second]);
    expect(log).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
  });

  it('lets calls with different keys run at the same time', async () => {
    const mutex = createKeyedMutex();
    const log: string[] = [];
    const gate = deferred();
    const a = mutex.runExclusive('one', async () => { log.push('one:start'); await gate.promise; });
    const b = mutex.runExclusive('two', async () => { log.push('two:start'); });
    await flush();
    expect(log).toEqual(['one:start', 'two:start']);
    gate.resolve();
    await Promise.all([a, b]);
  });

  it('rejects the failing call with its own error and still runs the next call', async () => {
    const mutex = createKeyedMutex();
    const failing = mutex.runExclusive('k', async () => { throw new Error('boom'); });
    const next = mutex.runExclusive('k', async () => 'ok');
    await expect(failing).rejects.toThrow('boom');
    expect(await next).toBe('ok');
  });

  it('serializes 20 queued calls on one key without overlap', async () => {
    const mutex = createKeyedMutex();
    let running = 0;
    let maxRunning = 0;
    const order: number[] = [];
    const calls = Array.from({ length: 20 }, (_, i) => mutex.runExclusive('k', async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await flush();
      order.push(i);
      running--;
    }));
    await Promise.all(calls);
    expect(maxRunning).toBe(1);
    expect(order).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('can be used again for the same key after all calls finished', async () => {
    const mutex = createKeyedMutex();
    await mutex.runExclusive('k', async () => 1);
    await flush();
    expect(await mutex.runExclusive('k', async () => 2)).toBe(2);
  });
});
