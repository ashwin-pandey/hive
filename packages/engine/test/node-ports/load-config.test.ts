import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Config, Fs } from '@orch/core/ports';
import { loadConfig } from '../../src/node-ports/load-config';

const defaults = JSON.parse(readFileSync(new URL('../../../core/src/config.defaults.json', import.meta.url), 'utf8')) as Config;
function memFs(files: Record<string, string>): Fs {
  return {
    readFile: async (p: string) => { if (!(p in files)) throw new Error('ENOENT'); return files[p] as string; },
    exists: async (p: string) => p in files,
  } as unknown as Fs;
}
const base = { homeDir: '/Users/a', defaults };

describe('loadConfig', () => {
  it('no env and no file: the defaults with "~" expanded to homeDir', async () => {
    const c = await loadConfig({ ...base, fs: memFs({}), env: {} });
    expect(c).toEqual({ ...defaults, home: '/Users/a/.orch' });
  });
  it('ORCH_HOME overrides home and its config.json is read', async () => {
    const fs = memFs({ '/data/orch/config.json': JSON.stringify({ server: { port: 9000 }, scheduler: { global_max_parallel: 2 }, merge: { fast_test: ['pnpm', 'test'] } }) });
    const c = await loadConfig({ ...base, fs, env: { ORCH_HOME: '/data/orch' } });
    expect(c.home).toBe('/data/orch');
    expect(c.server).toEqual({ port: 9000, bind: '127.0.0.1' });
    expect(c.scheduler.global_max_parallel).toBe(2);
    expect(c.scheduler.tick_interval_ms).toBe(1000);
    expect(c.merge.fast_test).toEqual(['pnpm', 'test']);
  });
  it('an unknown key throws an error naming its path', async () => {
    const fs = memFs({ '/Users/a/.orch/config.json': JSON.stringify({ server: { prot: 1 } }) });
    await expect(loadConfig({ ...base, fs, env: {} })).rejects.toThrow('config.server.prot: unknown key');
  });
  it('a wrong type throws an error naming its path; null is allowed where the default is null', async () => {
    const bad = memFs({ '/Users/a/.orch/config.json': JSON.stringify({ server: { port: '8787' } }) });
    await expect(loadConfig({ ...base, fs: bad, env: {} })).rejects.toThrow('config.server.port: expected number');
    const ok = memFs({ '/Users/a/.orch/config.json': JSON.stringify({ accounts: { default_max_sessions_per_5h: 10 } }) });
    expect((await loadConfig({ ...base, fs: ok, env: {} })).accounts.default_max_sessions_per_5h).toBe(10);
  });
  it('invalid JSON throws "config.json is not valid JSON"', async () => {
    const fs = memFs({ '/Users/a/.orch/config.json': '{oops' });
    await expect(loadConfig({ ...base, fs, env: {} })).rejects.toThrow('config.json is not valid JSON');
  });
});
