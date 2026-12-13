import { describe, it, expect } from 'vitest';
import { createFakeFs } from '../../src/testing/fake-fs';
import { createFakeTimers } from '../../src/testing/fake-timers';
import { createFakeProc } from '../../src/testing/fake-proc';

describe('createFakeFs', () => {
  it('writes, appends, reads and reports missing files', async () => {
    const fs = createFakeFs({ '/a/x.txt': 'hi' });
    await fs.appendFile('/a/x.txt', '!');
    await fs.writeFile('/a/y.txt', 'y');
    expect(await fs.readFile('/a/x.txt')).toBe('hi!');
    await expect(fs.readFile('/nope')).rejects.toThrow('ENOENT');
    expect(await fs.exists('/a/y.txt')).toBe(true);
    expect(await fs.exists('/a')).toBe(true);
    expect(await fs.exists('/b')).toBe(false);
  });
  it('lists immediate children sorted, and returns [] for a missing directory', async () => {
    const fs = createFakeFs({ '/p/b.json': '1', '/p/a.json': '2', '/p/sub/c': '3' });
    expect(await fs.readdir('/p')).toEqual(['a.json', 'b.json', 'sub']);
    expect(await fs.readdir('/zzz')).toEqual([]);
  });
  it('rm removes a file or a whole tree, rename moves, stat tells files from directories', async () => {
    const fs = createFakeFs({ '/p/a': 'x', '/p/d/b': 'yy', '/p/d/c': 'z' });
    await fs.rename('/p/a', '/p/a2');
    expect(await fs.exists('/p/a')).toBe(false);
    expect((await fs.stat('/p/a2')).size).toBe(1);
    expect((await fs.stat('/p/d')).isDirectory).toBe(true);
    await fs.rm('/p/d', { recursive: true, force: true });
    expect(await fs.exists('/p/d/b')).toBe(false);
    await expect(fs.stat('/p/d')).rejects.toThrow('ENOENT');
    await fs.mkdir('/q/r', { recursive: true });
    expect(await fs.exists('/q/r')).toBe(true);
  });
});

describe('createFakeFs mtimes', () => {
  it('stat reports mtimes set with the mtimes map, default 0', async () => {
    const fs = createFakeFs({ '/a': 'x' });
    expect((await fs.stat('/a')).mtimeMs).toBe(0);
    fs.mtimes.set('/a', 5000);
    expect((await fs.stat('/a')).mtimeMs).toBe(5000);
    await fs.rm('/a');
    expect(fs.mtimes.has('/a')).toBe(false);
  });
});

describe('createFakeTimers', () => {
  it('fire runs the oldest live timer, clear cancels one', () => {
    const t = createFakeTimers();
    const seen: string[] = [];
    const h1 = t.setTimeout(() => seen.push('a'), 1000);
    t.setTimeout(() => seen.push('b'), 0);
    expect(t.count()).toBe(2);
    h1.clear();
    expect(t.count()).toBe(1);
    expect(t.fire()).toBe(true);
    expect(seen).toEqual(['b']);
    expect(t.fire()).toBe(false);
    expect(t.delays).toEqual([1000, 0]);
  });
});

describe('createFakeProc', () => {
  it('signal 0 throws ESRCH for an unknown pid and passes for a live one (negative pid = group)', () => {
    const p = createFakeProc([4242]);
    expect(() => p.kill(4242, 0)).not.toThrow();
    expect(() => p.kill(-4242, 0)).not.toThrow();
    try { p.kill(99, 0); throw new Error('no throw'); } catch (e) { expect((e as { code?: string }).code).toBe('ESRCH'); }
  });
  it('a stubborn pid survives SIGTERM and dies on SIGKILL', () => {
    const p = createFakeProc([4242]);
    p.stubborn.add(4242);
    p.kill(-4242, 'SIGTERM');
    expect(() => p.kill(4242, 0)).not.toThrow();
    p.kill(-4242, 'SIGKILL');
    expect(() => p.kill(4242, 0)).toThrow();
    expect(p.kills.map((k) => k.signal)).toEqual(['SIGTERM', 'SIGKILL']);
  });
  it('SIGTERM is recorded and removes the pid; sleeps are recorded', async () => {
    const p = createFakeProc([4242]);
    p.kill(-4242, 'SIGTERM');
    expect(p.kills).toEqual([{ pid: -4242, signal: 'SIGTERM' }]);
    expect(() => p.kill(4242, 0)).toThrow();
    await p.sleep(250);
    expect(p.sleeps).toEqual([250]);
  });
});
