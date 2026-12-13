import { describe, it, expect, vi, afterEach } from 'vitest';
import { createNodePorts } from '../../src/node-ports/create-node-ports';

afterEach(() => { vi.useRealTimers(); });

describe('createNodePorts', () => {
  it('returns the real clock, rng, fs, exec, timers and sleep', () => {
    const p = createNodePorts();
    expect(Object.keys(p).sort()).toEqual(['clock', 'exec', 'fs', 'rng', 'sleep', 'timers']);
    expect(typeof p.clock.now()).toBe('number');
    expect(p.rng.nextInt(1)).toBe(0);
    expect(typeof p.timers.setInterval).toBe('function');
  });
  it('exec runs a real program and fs reads a real file', async () => {
    const p = createNodePorts();
    const r = await p.exec.run([process.execPath, '-e', 'process.stdout.write("ok")'], { env: { PATH: process.env.PATH ?? '' } });
    expect(r.stdout).toBe('ok');
    expect(await p.fs.exists(process.execPath)).toBe(true);
  });
  it('sleep(ms) resolves after the delay', async () => {
    vi.useFakeTimers();
    const p = createNodePorts();
    let done = false;
    const s = p.sleep(500).then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(499);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await s;
    expect(done).toBe(true);
  });
});
