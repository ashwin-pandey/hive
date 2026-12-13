import { describe, expect, it } from 'vitest';
import { fetchBase } from '../../src/exec/fetch-base';
import { checkRefFormatArgv } from '../../src/argv/check-ref-format-argv';
import { fetchBaseArgv } from '../../src/argv/fetch-base-argv';
import { resolveBaseArgv } from '../../src/argv/resolve-base-argv';
import { makeHarness, M, SHA_A } from '../helpers/harness';

const resolveOk = { when: 'rev-parse --verify refs/remotes/origin/', reply: { stdout: SHA_A + '\n' } };

describe('fetchBase', () => {
  it('validates, fetches one refspec, resolves, and returns the sha', async () => {
    const h = makeHarness({ routes: [resolveOk] });
    expect(await fetchBase(h.ctx, 'o/n', 'main')).toEqual({ sha: SHA_A });
    expect(h.argvs()).toEqual([checkRefFormatArgv('main'), fetchBaseArgv(M, 'main'), resolveBaseArgv(M, 'main')]);
    expect(h.faults).toEqual(['fetch.afterFetch']);
    expect(h.argvs()[1]!.join(' ')).not.toContain('--prune');
    expect(h.rx.calls[1]!.opts?.timeoutMs).toBe(120000);
  });
  it('a missing remote branch throws ref_missing and does not resolve', async () => {
    const h = makeHarness({ routes: [{ when: ' fetch ', reply: { exitCode: 128, stderr: "fatal: couldn't find remote ref refs/heads/zzz" } }] });
    const e = await fetchBase(h.ctx, 'o/n', 'zzz').catch((x) => x);
    expect(e.kind).toBe('ref_missing');
    expect(h.argvs()).toHaveLength(2);
  });
  it('rejects "a b" and "-x" with invalid_input before running anything', async () => {
    for (const base of ['a b', '-x', '/x', '']) {
      const h = makeHarness();
      const e = await fetchBase(h.ctx, 'o/n', base).catch((x) => x);
      expect(e.kind).toBe('invalid_input');
      expect(h.rx.calls).toHaveLength(0);
    }
  });
  it('rejects an invalid repo', async () => {
    const h = makeHarness();
    expect((await fetchBase(h.ctx, 'nope', 'main').catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
  it('check-ref-format exit 1 (git says the name is bad) gives invalid_input and stops', async () => {
    const h = makeHarness({ routes: [{ when: 'check-ref-format', reply: { exitCode: 1 } }] });
    const e = await fetchBase(h.ctx, 'o/n', 'a..b').catch((x) => x);
    expect(e.kind).toBe('invalid_input');
    expect(h.argvs()).toEqual([checkRefFormatArgv('a..b')]);
  });
  it('a resolve answer that is not a 40-hex sha throws unknown', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --verify refs/remotes/origin/', reply: { stdout: 'zzz\n' } }] });
    expect((await fetchBase(h.ctx, 'o/n', 'main').catch((x) => x)).kind).toBe('unknown');
  });
});
