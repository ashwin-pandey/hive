import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { openPullRequest } from '../../src/controls/open-pull-request';

describe('openPullRequest', () => {
  it('a done run without pr_url gets a PR opened and the url returned', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'done', pr_url: null }); seedTask(env.db, { n: 1, state: 'merged' });
    expect(await openPullRequest(env.ctx, 'r-000001')).toEqual({ ok: true, url: 'https://github.com/acme/app/pull/1' });
    expect(env.db.tables.runs.get('r-000001')!.pr_url).toBe('https://github.com/acme/app/pull/1');
  });
  it('an existing pr_url is returned without any git call', async () => {
    const env = createTestEnv();
    seedRun(env.db, { state: 'done', pr_url: 'https://github.com/acme/app/pull/5' });
    expect(await openPullRequest(env.ctx, 'r-000001')).toEqual({ ok: true, url: 'https://github.com/acme/app/pull/5' });
    expect(env.git.calls.length).toBe(0);
  });
  it('conflict_state for a running run, not_found for an unknown run, git_error when git fails', async () => {
    const a = createTestEnv(); seedRun(a.db);
    expect(await openPullRequest(a.ctx, 'r-000001')).toMatchObject({ ok: false, code: 'conflict_state' });
    expect(await openPullRequest(a.ctx, 'r-000009')).toMatchObject({ ok: false, code: 'not_found' });
    const b = createTestEnv(); seedRun(b.db, { state: 'done' });
    b.git.failures.pushRun = new Error('auth failed');
    expect(await openPullRequest(b.ctx, 'r-000001')).toMatchObject({ ok: false, code: 'git_error', message: 'auth failed' });
  });
});
