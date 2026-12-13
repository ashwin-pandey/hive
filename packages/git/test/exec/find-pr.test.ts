import { describe, expect, it } from 'vitest';
import { findPr } from '../../src/exec/find-pr';
import { ghPrListArgv } from '../../src/argv/gh-pr-list-argv';
import { makeHarness, R, RUN } from '../helpers/harness';

const list = (arr: unknown) => ({ when: 'gh pr list', reply: { stdout: JSON.stringify(arr) } });
const u = (n: number) => `https://github.com/o/n/pull/${n}`;

describe('findPr', () => {
  it('returns null for an empty list and runs the G2 argv with cwd home and 120 s', async () => {
    const h = makeHarness({ routes: [list([])] });
    expect(await findPr(h.ctx, RUN)).toBeNull();
    expect(h.argvs()).toEqual([ghPrListArgv('o/n', R)]);
    expect(h.rx.calls[0]!.opts?.cwd).toBe('/h');
    expect(h.rx.calls[0]!.opts?.timeoutMs).toBe(120000);
  });
  it('returns null when every PR is CLOSED', async () => {
    const h = makeHarness({ routes: [list([{ url: u(1), state: 'CLOSED' }, { url: u(2), state: 'CLOSED' }])] });
    expect(await findPr(h.ctx, RUN)).toBeNull();
  });
  it('prefers the first OPEN PR over earlier ones', async () => {
    const h = makeHarness({ routes: [list([{ url: u(1), state: 'CLOSED' }, { url: u(2), state: 'MERGED' }, { url: u(3), state: 'OPEN' }, { url: u(4), state: 'OPEN' }])] });
    expect(await findPr(h.ctx, RUN)).toEqual({ url: u(3) });
  });
  it('falls back to the first MERGED PR when none is open', async () => {
    const h = makeHarness({ routes: [list([{ url: u(1), state: 'CLOSED' }, { url: u(2), state: 'MERGED' }, { url: u(5), state: 'MERGED' }])] });
    expect(await findPr(h.ctx, RUN)).toEqual({ url: u(2) });
  });
  it('invalid JSON throws unknown; a gh failure is classified (auth)', async () => {
    const h = makeHarness({ routes: [{ when: 'gh pr list', reply: { stdout: 'not json' } }] });
    expect((await findPr(h.ctx, RUN).catch((x) => x)).kind).toBe('unknown');
    const h2 = makeHarness({ routes: [{ when: 'gh pr list', reply: { exitCode: 1, stderr: 'To get started with GitHub CLI, please run: gh auth login' } }] });
    expect((await findPr(h2.ctx, RUN).catch((x) => x)).kind).toBe('auth');
  });
});
