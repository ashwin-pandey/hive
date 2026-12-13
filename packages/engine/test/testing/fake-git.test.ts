import { describe, it, expect } from 'vitest';
import { createFakeGit } from '../../src/testing/fake-git';

describe('createFakeGit', () => {
  it('records every call and returns defaults', async () => {
    const g = createFakeGit();
    expect(await g.ensureBare('acme/app')).toEqual({ mirrorPath: '/mirror.git' });
    expect(await g.fetchBase('acme/app', 'main')).toEqual({ sha: 'a'.repeat(40) });
    expect(await g.resolveRef('r-000001', 'x')).toBe('b'.repeat(40));
    expect(await g.diffNames('r-000001.t1')).toEqual([]);
    expect(await g.finalCommit('r-000001.t1', 'm', false)).toEqual({ sha: 'c'.repeat(40), empty: false });
    expect(await g.checkpointCommit('r-000001.t1')).toEqual({ sha: null });
    expect(await g.mergeTask('r-000001', 'orch/r-000001/t1', ['pnpm', 'test'])).toEqual({ kind: 'merged', sha: 'd'.repeat(40) });
    expect(await g.isAncestor('a', 'b', 'r-000001')).toBe(true);
    expect(await g.findPr('r-000001')).toBeNull();
    expect((await g.createPr('r-000001', 't', 'b')).url).toBe('https://github.com/acme/app/pull/1');
    expect(await g.addWorktree('r-000001.t1', 'orch/r-000001/t1', 'orch/r-000001/run')).toEqual({ path: '/work/wt' });
    expect(g.calls[0]).toEqual({ method: 'ensureBare', args: ['acme/app'] });
    expect(g.callsOf('mergeTask').length).toBe(1);
    expect(g.callsOf('pushRun')).toEqual([]);
  });
  it('results can be a value or a function of the arguments', async () => {
    const g = createFakeGit();
    g.results.mergeTask = { kind: 'conflict', files: ['src/shared.ts'] };
    g.results.diffNames = (taskId: string) => [`${taskId}/a.ts`];
    expect(await g.mergeTask('r-000001', 'b', [])).toEqual({ kind: 'conflict', files: ['src/shared.ts'] });
    expect(await g.diffNames('r-000001.t2')).toEqual(['r-000001.t2/a.ts']);
  });
  it('failures reject the call but the call is still recorded', async () => {
    const g = createFakeGit();
    g.failures.finalCommit = new Error('commit failed');
    await expect(g.finalCommit('r-000001.t1', 'm', false)).rejects.toThrow('commit failed');
    expect(g.callsOf('finalCommit').length).toBe(1);
  });
});
