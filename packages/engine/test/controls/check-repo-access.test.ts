import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { checkRepoAccess } from '../../src/controls/check-repo-access';

describe('checkRepoAccess', () => {
  it('ok when the repository can be read', async () => {
    const env = createTestEnv();
    expect(await checkRepoAccess(env.ctx, 'acme/app')).toEqual({ ok: true });
    expect(env.git.callsOf('checkRepoAccess')[0]!.args).toEqual(['acme/app']);
  });
  it('says in plain words why a repository cannot be read', async () => {
    const env = createTestEnv();
    env.git.failures.checkRepoAccess = Object.assign(new Error('Repository not found'), { kind: 'repo_not_found' });
    const r = await checkRepoAccess(env.ctx, 'acme/app');
    expect(r).toMatchObject({ ok: false, kind: 'repo_not_found' });
    expect((r as { message: string }).message).toContain('active gh account');
  });
  it('an unknown failure still gives a readable message', async () => {
    const env = createTestEnv();
    env.git.failures.checkRepoAccess = new Error('boom');
    expect(await checkRepoAccess(env.ctx, 'acme/app')).toMatchObject({ ok: false, kind: 'unknown', message: expect.stringContaining('boom') });
  });
});
