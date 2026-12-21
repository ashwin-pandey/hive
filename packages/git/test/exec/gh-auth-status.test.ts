import { describe, expect, it } from 'vitest';
import { ghAuthStatus } from '../../src/exec/gh-auth-status';
import { ghAuthStatusArgv } from '../../src/argv/gh-auth-status-argv';
import { makeHarness } from '../helpers/harness';

describe('ghAuthStatus', () => {
  it('exit 0 is ok and the message comes from stdout when stderr is empty', async () => {
    const h = makeHarness({ routes: [{ when: 'gh auth status', reply: { stdout: 'Logged in to github.com' } }] });
    expect(await ghAuthStatus(h.ctx)).toEqual({ ok: true, message: 'Logged in to github.com' });
    expect(h.argvs()).toEqual([ghAuthStatusArgv()]);
  });
  it('a non-zero exit is not ok, never throws, and prefers stderr', async () => {
    const h = makeHarness({ routes: [{ when: 'gh auth status', reply: { exitCode: 1, stdout: 'x', stderr: 'You are not logged in to any GitHub hosts' } }] });
    expect(await ghAuthStatus(h.ctx)).toEqual({ ok: false, message: 'You are not logged in to any GitHub hosts' });
    expect(h.rx.calls).toHaveLength(1);
  });
  it('cuts the message to 1000 characters', async () => {
    const h = makeHarness({ routes: [{ when: 'gh auth status', reply: { exitCode: 1, stderr: 'e'.repeat(1500) } }] });
    expect((await ghAuthStatus(h.ctx)).message).toBe('e'.repeat(1000));
  });
  it('a missing gh binary gives ok:false with the spawn error text', async () => {
    const h = makeHarness({ routes: [{ when: 'gh auth status', reply: new Error('spawn gh ENOENT') }] });
    const r = await ghAuthStatus(h.ctx);
    expect(r.ok).toBe(false);
    expect(r.message).toContain('ENOENT');
  });
});
