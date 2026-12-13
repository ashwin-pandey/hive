import { describe, expect, it } from 'vitest';
import { pushRun } from '../../src/exec/push-run';
import { deleteRemoteBranch } from '../../src/exec/delete-remote-branch';
import { pushRunArgv } from '../../src/argv/push-run-argv';
import { deleteRemoteBranchArgv } from '../../src/argv/delete-remote-branch-argv';
import { makeHarness, M, R, RUN, TB } from '../helpers/harness';

describe('pushRun', () => {
  it('pushes the run branch with the P1 argv, 120 s timeout, then fires the fault', async () => {
    const h = makeHarness();
    await pushRun(h.ctx, RUN);
    expect(h.argvs()).toEqual([pushRunArgv(M, R)]);
    expect(h.rx.calls[0]!.opts?.timeoutMs).toBe(120000);
    expect(h.faults).toEqual(['push.afterPush']);
  });
  it('a rejected push throws push_rejected without retrying', async () => {
    const h = makeHarness({ routes: [{ when: ' push ', reply: { exitCode: 1, stderr: ' ! [rejected]  x -> x (non-fast-forward)' } }] });
    const e = await pushRun(h.ctx, RUN).catch((x) => x);
    expect(e.kind).toBe('push_rejected');
    expect(e.retryable).toBe(false);
    expect(h.rx.calls).toHaveLength(1);
  });
  it('a network error is retried with the backoff delays and then thrown retryable', async () => {
    const h = makeHarness({ routes: [{ when: ' push ', reply: { exitCode: 128, stderr: 'Could not resolve host: github.com' } }] });
    const e = await pushRun(h.ctx, RUN).catch((x) => x);
    expect(e.kind).toBe('network');
    expect(e.retryable).toBe(true);
    expect(h.sleeps).toEqual([2000, 8000, 30000]);
  });
  it('a crash after the push rejects and a rerun succeeds', async () => {
    const h = makeHarness({ crashAt: 'push.afterPush' });
    await expect(pushRun(h.ctx, RUN)).rejects.toThrow('CRASH:push.afterPush');
    await expect(pushRun(h.ctx, RUN)).resolves.toBeUndefined();
  });
});

describe('deleteRemoteBranch', () => {
  it('deletes a valid orchestrator branch with the P2 argv', async () => {
    const h = makeHarness();
    await deleteRemoteBranch(h.ctx, TB);
    expect(h.argvs()).toEqual([deleteRemoteBranchArgv(M, TB)]);
  });
  it('treats "remote ref does not exist" as success', async () => {
    const h = makeHarness({ routes: [{ when: ' push ', reply: { exitCode: 1, stderr: "error: unable to delete 'orch/r-4kx9m2/t3': remote ref does not exist" } }] });
    await expect(deleteRemoteBranch(h.ctx, TB)).resolves.toBeUndefined();
  });
  it('rethrows any other failure', async () => {
    const h = makeHarness({ routes: [{ when: ' push ', reply: { exitCode: 128, stderr: 'remote: Repository not found.' } }] });
    expect((await deleteRemoteBranch(h.ctx, TB).catch((x) => x)).kind).toBe('repo_not_found');
  });
  it('rejects main and path tricks with invalid_input and runs nothing', async () => {
    const h = makeHarness();
    for (const b of ['main', 'orch/r-aaaaaa/../main', '-x', '']) expect((await deleteRemoteBranch(h.ctx, b).catch((x) => x)).kind).toBe('invalid_input');
    expect(h.rx.calls).toHaveLength(0);
  });
});
