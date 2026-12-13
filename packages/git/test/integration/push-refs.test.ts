import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { CrashSignal, RUN, RUN_BRANCH, makeRealGit, taskBranch, taskId, type RealGit } from '../helpers/real-git';

let h: RealGit;
beforeEach(async () => { h = await makeRealGit(); await h.prepare(); });
afterEach(() => { h.cleanup(); });

const OK = ['sh', '-c', 'exit 0'];
async function mergedTask(n: number): Promise<string> {
  const p = await h.addTask(n);
  writeFileSync(join(p, `t${n}.txt`), `${n}\n`);
  await h.ops.finalCommit(taskId(n), `task ${n}`, false);
  const r = await h.ops.mergeTask(RUN, taskBranch(n), OK);
  if (r.kind !== 'merged') throw new Error('merge failed in test setup');
  return r.sha;
}
const originHas = (branch: string): Promise<boolean> => h.origin.sha(branch).then(() => true, () => false);

describe('isAncestor (item 30)', () => {
  it('false before the merge, true after; two bare shas without runId is invalid_input', async () => {
    const p = await h.addTask(1);
    writeFileSync(join(p, 't1.txt'), '1\n');
    const { sha } = await h.ops.finalCommit(taskId(1), 'task 1', false);
    expect(await h.ops.isAncestor(sha, RUN_BRANCH)).toBe(false);
    await h.ops.mergeTask(RUN, taskBranch(1), OK);
    expect(await h.ops.isAncestor(sha, RUN_BRANCH)).toBe(true);
    await expect(h.ops.isAncestor(sha, sha)).rejects.toMatchObject({ kind: 'invalid_input' });
    expect(await h.ops.isAncestor(sha, sha, RUN)).toBe(true);
  });
});

describe('pushRun (item 31)', () => {
  it('pushes the exact refspec argv, is a no-op the second time, and a diverged remote is push_rejected (not retryable)', async () => {
    const sha = await mergedTask(1);
    h.calls.length = 0;
    await h.ops.pushRun(RUN);
    const R = RUN_BRANCH;
    const expected = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0', '-C', h.mirror, '-c', 'credential.helper=',
      '-c', 'credential.helper=!gh auth git-credential', 'push', '--no-verify', 'origin', `refs/heads/${R}:refs/heads/${R}`];
    expect(h.calls.filter((c) => c.includes('push'))).toEqual([expected]);
    expect(await h.origin.sha(R)).toBe(sha);
    await h.ops.pushRun(RUN);
    expect(await h.origin.sha(R)).toBe(sha);
    await h.git(['push', '--force', 'origin', `HEAD:refs/heads/${R}`], join(h.base, 'origin-work'));
    expect(await h.origin.sha(R)).not.toBe(sha);
    await expect(h.ops.pushRun(RUN)).rejects.toMatchObject({ kind: 'push_rejected', retryable: false });
  });

  it('crash after the push, then re-run succeeds', async () => {
    const sha = await mergedTask(1);
    h.crashAt('push.afterPush');
    await expect(h.ops.pushRun(RUN)).rejects.toBeInstanceOf(CrashSignal);
    expect(await h.origin.sha(RUN_BRANCH)).toBe(sha);
    h.restart();
    await h.ops.pushRun(RUN);
    expect(await h.origin.sha(RUN_BRANCH)).toBe(sha);
  });
});

describe('deleteRemoteBranch (item 32)', () => {
  it('removes the branch, deleting twice succeeds', async () => {
    await mergedTask(1);
    await h.ops.pushRun(RUN);
    expect(await originHas(RUN_BRANCH)).toBe(true);
    await h.ops.deleteRemoteBranch(RUN_BRANCH);
    expect(await originHas(RUN_BRANCH)).toBe(false);
    await h.ops.deleteRemoteBranch(RUN_BRANCH);
  });

  it('main and a path-traversal name are invalid_input and nothing is run', async () => {
    const before = h.calls.length;
    await expect(h.ops.deleteRemoteBranch('main')).rejects.toMatchObject({ kind: 'invalid_input' });
    await expect(h.ops.deleteRemoteBranch('orch/r-aaaaaa/../main')).rejects.toMatchObject({ kind: 'invalid_input' });
    expect(h.calls.length).toBe(before);
    expect(await originHas('main')).toBe(true);
  });
});
