import type { MergeResult } from '@orch/core/ports';
import { combineOutput } from '@orch/core/combine-output';
import { tailOutput } from '@orch/core/tail-output';
import type { RunId } from '@orch/core/types';
import { cleanUntrackedArgv } from '../argv/clean-untracked-argv';
import { isAncestorArgv } from '../argv/is-ancestor-argv';
import { mergeAbortArgv } from '../argv/merge-abort-argv';
import { mergeNoFfArgv } from '../argv/merge-no-ff-argv';
import { resetHardArgv } from '../argv/reset-hard-argv';
import { revParseHeadArgv } from '../argv/rev-parse-head-argv';
import { unmergedAfterMergeArgv } from '../argv/unmerged-after-merge-argv';
import { GitError } from '../git-error';
import { deleteMergeJournal } from './delete-merge-journal';
import type { GitContext } from './git-context';
import { prepareMergeWorktree } from './prepare-merge-worktree';
import { recoverMergeJournal } from './recover-merge-journal';
import { runGit } from './run-git';
import { verifyRef } from './verify-ref';
import { writeMergeJournal } from './write-merge-journal';

export async function mergeTask(
  ctx: GitContext,
  runId: RunId,
  taskBranch: string,
  fastTest: string[],
): Promise<MergeResult> {
  const prefix = `orch/${runId}/t`;
  if (!taskBranch.startsWith(prefix) || !/^[1-9][0-9]*$/.test(taskBranch.slice(prefix.length))) {
    throw new GitError('invalid_input', 'task branch does not belong to this run: ' + taskBranch);
  }
  if (!Array.isArray(fastTest) || fastTest.length === 0 || !fastTest.every((a) => typeof a === 'string')) {
    throw new GitError('invalid_input', 'fastTest must be a non-empty array of strings');
  }

  return ctx.withRunLock(runId, async (): Promise<MergeResult> => {
    const TB = taskBranch;
    const { mirror: M } = await ctx.runInfo(runId);
    const MW = ctx.paths.mergeWorktree(runId);
    const timeoutMs = ctx.deps.fastTestTimeoutMs ?? 600000;

    await verifyRef(ctx, M, 'refs/heads/' + TB);
    await prepareMergeWorktree(ctx, runId);
    await recoverMergeJournal(ctx, runId);

    const pre = (await runGit(ctx, revParseHeadArgv(MW))).stdout.trim();
    const anc = await runGit(ctx, isAncestorArgv(M, TB, pre), { okExit: [1] });
    if (anc.exitCode === 0) return { kind: 'merged', sha: pre };

    await writeMergeJournal(ctx, runId, {
      v: 1,
      phase: 'merging',
      task_branch: TB,
      pre,
      started_at: ctx.deps.clock.now(),
    });
    ctx.fault('merge.afterJournal');

    const s = await ctx.deps.getSettings();
    const identity = { name: s.git_user_name, email: s.git_user_email };
    const m = await runGit(ctx, mergeNoFfArgv(MW, identity, TB), { okExit: 'any' });
    ctx.fault('merge.afterMerge');

    if (m.exitCode !== 0) {
      const u = await runGit(ctx, unmergedAfterMergeArgv(MW));
      const files = u.stdout.split('\0').filter((f) => f !== '').sort();
      await runGit(ctx, mergeAbortArgv(MW), { okExit: 'any' });
      if (files.length > 0) {
        const head = (await runGit(ctx, revParseHeadArgv(MW))).stdout.trim();
        if (head !== pre) await runGit(ctx, resetHardArgv(MW, pre));
        await runGit(ctx, cleanUntrackedArgv(MW));
        await deleteMergeJournal(ctx, runId);
        return { kind: 'conflict', files };
      }
      await runGit(ctx, resetHardArgv(MW, pre));
      await runGit(ctx, cleanUntrackedArgv(MW));
      await deleteMergeJournal(ctx, runId);
      throw new GitError('merge_failed', 'git merge failed for ' + TB, { stderrTail: m.stderr });
    }

    let r;
    try {
      r = await ctx.deps.exec.run(fastTest, {
        cwd: MW,
        env: ctx.agentEnv(),
        timeoutMs,
        maxOutputBytes: 1048576,
      });
    } catch (e) {
      await runGit(ctx, resetHardArgv(MW, pre));
      await runGit(ctx, cleanUntrackedArgv(MW));
      await deleteMergeJournal(ctx, runId);
      throw new GitError('fast_test_spawn_failed', 'cannot run fast test: ' + (e instanceof Error ? e.message : String(e)));
    }
    ctx.fault('merge.afterTest');

    if (!(r.exitCode === 0 && !r.timedOut)) {
      await runGit(ctx, resetHardArgv(MW, pre));
      ctx.fault('merge.afterReset');
      await runGit(ctx, cleanUntrackedArgv(MW));
      await deleteMergeJournal(ctx, runId);
      return {
        kind: 'red',
        output: tailOutput(
          combineOutput(r.stdout, r.stderr, r.timedOut ? ['[timed out after ' + timeoutMs / 1000 + 's]'] : []),
        ),
      };
    }

    await runGit(ctx, cleanUntrackedArgv(MW));
    const sha = (await runGit(ctx, revParseHeadArgv(MW))).stdout.trim();
    await writeMergeJournal(ctx, runId, {
      v: 1,
      phase: 'done',
      task_branch: TB,
      pre,
      sha,
      finished_at: ctx.deps.clock.now(),
    });
    ctx.fault('merge.afterDoneJournal');
    return { kind: 'merged', sha };
  });
}
