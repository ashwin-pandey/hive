import { describe, expect, it } from 'vitest';
import { checkRepoAccess } from '../../src/exec/check-repo-access';
import { repoAccessArgv } from '../../src/argv/repo-access-argv';
import { makeHarness } from '../helpers/harness';

describe('checkRepoAccess', () => {
  it('runs ls-remote with the gh credential helper against the repository url', async () => {
    const h = makeHarness();
    await checkRepoAccess(h.ctx, 'acme/app');
    const argv = h.argvs()[0]!;
    expect(argv).toEqual(repoAccessArgv(h.ctx.remoteUrl('acme/app')));
    expect(argv).toContain('credential.helper=!gh auth git-credential');
    expect(argv).toContain('ls-remote');
  });
  it('a repository GitHub does not know becomes repo_not_found', async () => {
    const h = makeHarness({ routes: [{ when: 'ls-remote', reply: { exitCode: 128, stderr: 'remote: Repository not found.\nfatal: repository not found' } }] });
    expect((await checkRepoAccess(h.ctx, 'acme/app').catch((e) => e)).kind).toBe('repo_not_found');
  });
  it('a bad repo name is invalid_input and runs nothing', async () => {
    const h = makeHarness();
    expect((await checkRepoAccess(h.ctx, 'not a repo').catch((e) => e)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
