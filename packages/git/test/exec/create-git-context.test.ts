import { describe, expect, it } from 'vitest';
import type { GitOpsDeps } from '@orch/core/ports';
import { createGitContext } from '../../src/exec/create-git-context';
import { GitError } from '../../src/git-error';
import { makeFakeExec, makeMemFs } from '../helpers/fake-exec';

function deps(over: Partial<GitOpsDeps> = {}): GitOpsDeps {
  return {
    exec: makeFakeExec(), fs: makeMemFs(), clock: { now: () => 5, mono: () => 0 }, home: '/h',
    processEnv: { PATH: '/x', HOME: '/Users/a', GH_TOKEN: 'tok', SSH_AUTH_SOCK: '/s' },
    extraPath: ['/e'], execDir: '/n/bin',
    getRunInfo: async () => ({ repo: 'o/n', base_branch: 'main' }),
    getSettings: async () => ({ git_user_name: 'N', git_user_email: 'e@x' }),
    ...over,
  };
}
const kind = (p: Promise<unknown>) => p.then(() => null, (e) => (e instanceof GitError ? e.kind : 'other'));

describe('createGitContext', () => {
  it('exposes deps and OrchPaths for the home', () => {
    const d = deps();
    const ctx = createGitContext(d);
    expect(ctx.deps).toBe(d);
    expect(ctx.paths.mirrorDir('o/n')).toBe('/h/mirrors/o__n.git');
    expect(ctx.paths.mergeWorktree('r-4kx9m2')).toBe('/h/work/r-4kx9m2/merge');
  });
  it('orchEnv keeps GH_TOKEN and nulls git config; agentEnv drops GH_TOKEN and SSH_AUTH_SOCK', () => {
    const ctx = createGitContext(deps());
    expect(ctx.orchEnv.GH_TOKEN).toBe('tok');
    expect(ctx.orchEnv.GIT_CONFIG_GLOBAL).toBe('/dev/null');
    const a = ctx.agentEnv();
    expect(a.GH_TOKEN).toBeUndefined();
    expect(a.SSH_AUTH_SOCK).toBeUndefined();
    expect(a.PATH.startsWith('/n/bin:/e:')).toBe(true);
    expect(a.CI).toBe('1');
  });
  it('remoteUrl defaults to github https and can be overridden', () => {
    expect(createGitContext(deps()).remoteUrl('o/n')).toBe('https://github.com/o/n.git');
    expect(createGitContext(deps({ remoteUrl: (r) => 'file:///o/' + r })).remoteUrl('o/n')).toBe('file:///o/o/n');
  });
  it('fault is a no-op by default and calls deps.fault when given; sleep uses deps.sleep', async () => {
    const seen: string[] = []; const slept: number[] = [];
    const ctx = createGitContext(deps({ fault: (p) => { seen.push(p); }, sleep: async (ms) => { slept.push(ms); } }));
    ctx.fault('fetch.afterFetch');
    await ctx.sleep(5);
    expect(seen).toEqual(['fetch.afterFetch']);
    expect(slept).toEqual([5]);
    expect(() => createGitContext(deps()).fault('fetch.afterFetch')).not.toThrow();
  });
  it('runInfo returns repo, base_branch and mirror path', async () => {
    const ctx = createGitContext(deps());
    expect(await ctx.runInfo('r-4kx9m2')).toEqual({ repo: 'o/n', base_branch: 'main', mirror: '/h/mirrors/o__n.git' });
  });
  it('runInfo rejects a bad run id before calling getRunInfo, and a bad repo from getRunInfo', async () => {
    let calls = 0;
    const ctx = createGitContext(deps({ getRunInfo: async () => { calls++; return { repo: 'a b', base_branch: 'main' }; } }));
    expect(await kind(ctx.runInfo('bad' as never))).toBe('invalid_input');
    expect(calls).toBe(0);
    expect(await kind(ctx.runInfo('r-4kx9m2'))).toBe('invalid_input');
  });
  it('withMirrorLock serialises the same mirror and withRunLock the same run', async () => {
    const ctx = createGitContext(deps());
    const log: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const a = ctx.withMirrorLock('/m', async () => { log.push('a1'); await gate; log.push('a2'); });
    const b = ctx.withMirrorLock('/m', async () => { log.push('b'); });
    const c = ctx.withRunLock('r-4kx9m2', async () => { log.push('c'); });
    await c;
    expect(log).toEqual(['a1', 'c']);
    release();
    await Promise.all([a, b]);
    expect(log).toEqual(['a1', 'c', 'a2', 'b']);
  });
});
