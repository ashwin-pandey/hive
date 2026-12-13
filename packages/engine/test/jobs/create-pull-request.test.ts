import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask } from '../../src/testing/seed';
import { createPullRequest } from '../../src/create-pull-request';

function setup(runOver: object = {}) {
  const env = createTestEnv();
  const run = seedRun(env.db, { state: 'finishing', goal: 'Add items API', ticket: 'ITT-123', ...runOver });
  seedTask(env.db, { n: 1, state: 'merged', title: 'Core' });
  return { env, run };
}
const names = (env: ReturnType<typeof createTestEnv>) => env.git.calls.map((c) => c.method);
describe('createPullRequest', () => {
  it('no PR yet: findPr, pushRun, createPr; stores pr_url as soon as known; logs pr.created', async () => {
    const { env, run } = setup();
    const r = await createPullRequest(env.ctx, run);
    expect(r).toEqual({ url: 'https://github.com/acme/app/pull/1' });
    expect(names(env)).toEqual(['findPr', 'pushRun', 'createPr']);
    const [runId, title, body] = env.git.callsOf('createPr')[0]!.args as string[];
    expect(runId).toBe('r-000001');
    expect(title).toContain('Add items API');
    expect(body).toContain('Core');
    expect(env.db.tables.runs.get('r-000001')!.pr_url).toBe('https://github.com/acme/app/pull/1');
    expect(env.log.find('pr.created')[0]!.fields).toMatchObject({ run: 'r-000001', url: 'https://github.com/acme/app/pull/1' });
  });
  it('scenario 14: a PR already exists: it is found first, stored, the branch is pushed, no second PR is created', async () => {
    const { env, run } = setup();
    env.git.results.findPr = { url: 'https://github.com/acme/app/pull/7' };
    expect(await createPullRequest(env.ctx, run)).toEqual({ url: 'https://github.com/acme/app/pull/7' });
    expect(names(env)).toEqual(['findPr', 'pushRun']);
    expect(env.db.tables.runs.get('r-000001')!.pr_url).toBe('https://github.com/acme/app/pull/7');
    expect(env.log.find('pr.found').length).toBe(1);
  });
  it('an "already exists" failure of createPr is answered by one more findPr', async () => {
    const { env, run } = setup();
    let calls = 0;
    env.git.results.findPr = () => (++calls === 1 ? null : { url: 'https://github.com/acme/app/pull/9' });
    env.git.failures.createPr = new Error('a pull request for branch already exists');
    expect(await createPullRequest(env.ctx, run)).toEqual({ url: 'https://github.com/acme/app/pull/9' });
    expect(names(env)).toEqual(['findPr', 'pushRun', 'createPr', 'findPr']);
    expect(env.db.tables.runs.get('r-000001')!.pr_url).toBe('https://github.com/acme/app/pull/9');
  });
  it('any other failure rejects and leaves pr_url null', async () => {
    const { env, run } = setup();
    env.git.failures.createPr = new Error('network unreachable');
    await expect(createPullRequest(env.ctx, run)).rejects.toThrow('network unreachable');
    expect(env.db.tables.runs.get('r-000001')!.pr_url).toBeNull();
    const b = setup();
    b.env.git.failures.pushRun = new Error('push rejected');
    await expect(createPullRequest(b.env.ctx, b.run)).rejects.toThrow('push rejected');
    expect(b.env.git.callsOf('createPr').length).toBe(0);
  });
});
