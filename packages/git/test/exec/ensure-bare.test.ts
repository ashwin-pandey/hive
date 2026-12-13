import { describe, expect, it } from 'vitest';
import { ensureBare } from '../../src/exec/ensure-bare';
import { bareProbeArgv } from '../../src/argv/bare-probe-argv';
import { bareInitArgv } from '../../src/argv/bare-init-argv';
import { remoteGetUrlArgv } from '../../src/argv/remote-get-url-argv';
import { remoteAddArgv } from '../../src/argv/remote-add-argv';
import { remoteSetUrlArgv } from '../../src/argv/remote-set-url-argv';
import { unsetFetchRefspecArgv } from '../../src/argv/unset-fetch-refspec-argv';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { GitError } from '../../src/git-error';
import { makeHarness, M, URL } from '../helpers/harness';
import type { Route } from '../helpers/route-exec';

const EXCL = M + '/info/exclude';
const notRepo: Route = { when: 'rev-parse --is-bare-repository', reply: { exitCode: 128, stderr: 'fatal: not a git repository' } };
const noRemote: Route = { when: 'remote get-url origin', reply: { exitCode: 2, stderr: 'error: No such remote' } };
const noKey: Route = { when: 'config --unset-all', reply: { exitCode: 5 } };
const goodRepo: Route = { when: 'rev-parse --is-bare-repository', reply: { stdout: 'true\n' } };
const sameUrl: Route = { when: 'remote get-url origin', reply: { stdout: URL + '\n' } };

describe('ensureBare', () => {
  it('creates a missing mirror: probe, init, remote add, unset refspec, exclude file, prune', async () => {
    const h = makeHarness({ routes: [notRepo, noRemote, noKey] });
    expect(await ensureBare(h.ctx, 'o/n')).toEqual({ mirrorPath: M });
    expect(h.argvs()).toEqual([bareProbeArgv(M), bareInitArgv(M), remoteGetUrlArgv(M), remoteAddArgv(M, URL), unsetFetchRefspecArgv(M), worktreePruneArgv(M)]);
    expect(h.fs.mkdirs).toContain('/h/mirrors');
    expect(h.fs.state.get(EXCL)?.data).toBe('.orch/\n.claude/\n');
    expect(h.fs.state.has(EXCL + '.tmp')).toBe(false);
    expect(h.faults).toEqual(['ensureBare.afterInit', 'ensureBare.afterRemote']);
  });
  it('a healthy mirror is left alone: no init, no remote change, no file write', async () => {
    const data = '# c\n.orch/\n.claude/\n';
    const h = makeHarness({ routes: [goodRepo, sameUrl, noKey], files: { [EXCL]: { data } } });
    await ensureBare(h.ctx, 'o/n');
    expect(h.argvs()).toEqual([bareProbeArgv(M), remoteGetUrlArgv(M), unsetFetchRefspecArgv(M), worktreePruneArgv(M)]);
    expect(h.fs.state.get(EXCL)?.data).toBe(data);
    expect(h.fs.removed).toEqual([]);
    expect(h.faults).toEqual(['ensureBare.afterRemote']);
  });
  it('a different remote url is retargeted with set-url', async () => {
    const h = makeHarness({ routes: [goodRepo, { when: 'remote get-url origin', reply: { stdout: 'https://old.example/x.git\n' } }, noKey], files: { [EXCL]: { data: '.orch/\n.claude/\n' } } });
    await ensureBare(h.ctx, 'o/n');
    expect(h.argvs()[1]).toEqual(remoteGetUrlArgv(M));
    expect(h.argvs()[2]).toEqual(remoteSetUrlArgv(M, URL));
  });
  it('a directory that fails the probe is removed, then re-created', async () => {
    const h = makeHarness({ routes: [notRepo, noRemote, noKey], files: { [M]: {} } });
    await ensureBare(h.ctx, 'o/n');
    expect(h.fs.removed).toEqual([M]);
    expect(h.argvs().slice(0, 2)).toEqual([bareProbeArgv(M), bareInitArgv(M)]);
  });
  it('probe output other than "true" also counts as not a repo', async () => {
    const h = makeHarness({ routes: [{ when: 'rev-parse --is-bare-repository', reply: { stdout: 'false\n' } }, noRemote, noKey] });
    await ensureBare(h.ctx, 'o/n');
    expect(h.argvs()[1]).toEqual(bareInitArgv(M));
  });
  it('adds only the missing exclude lines and keeps the rest of the file', async () => {
    const h = makeHarness({ routes: [goodRepo, sameUrl, noKey], files: { [EXCL]: { data: '# keep\n.orch/' } } });
    await ensureBare(h.ctx, 'o/n');
    expect(h.fs.state.get(EXCL)?.data).toBe('# keep\n.orch/\n.claude/\n');
  });
  it('a crash after init leaves the call rejected and the next call works', async () => {
    const h = makeHarness({ routes: [notRepo, noRemote, noKey], crashAt: 'ensureBare.afterInit' });
    await expect(ensureBare(h.ctx, 'o/n')).rejects.toThrow('CRASH:ensureBare.afterInit');
    expect(h.argvs()).toEqual([bareProbeArgv(M), bareInitArgv(M)]);
    await expect(ensureBare(h.ctx, 'o/n')).resolves.toEqual({ mirrorPath: M });
  });
  it('an invalid repo throws invalid_input and runs nothing', async () => {
    const h = makeHarness();
    const e = await ensureBare(h.ctx, 'a b').catch((x) => x);
    expect(e).toBeInstanceOf(GitError);
    expect(e.kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
