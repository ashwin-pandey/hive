import type { RunId, TaskId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import type { EffectCtx } from '../effect-types';

// Branch names exactly as core defines them (ports.ts section 4): runBranch = `orch/<runId>/run`,
// taskBranch = `orch/<runId>/t<n>`. Kept local because the core module that exports them is not resolvable here.
function runBranch(runId: RunId): string {
  return `orch/${runId}/run`;
}

function taskBranch(taskId: TaskId): string {
  const dot = taskId.indexOf('.');
  return `orch/${taskId.slice(0, dot)}/${taskId.slice(dot + 1)}`;
}

/**
 * Ensures the task worktree exists on the task branch (created from the run branch) and records
 * `branch` and, when it was null, `base_sha`. Git rejections propagate and nothing is written.
 */
export async function ensureTaskWorktree(ctx: EngineCtx, taskId: TaskId): Promise<{ path: string }> {
  const { db, git } = ctx.deps;
  const task = db.read.getTask(taskId);
  const run = task ? db.read.getRun(task.run_id) : null;
  if (!task || !run) throw new Error('missing task');

  const branch = taskBranch(taskId);
  const runRef = runBranch(run.id);
  const baseSha = await git.resolveRef(run.id, runRef);
  const { path } = await git.addWorktree(taskId, branch, runRef);

  db.tx((t) => {
    t.updateTask(task.id, task.state, {
      branch,
      ...(task.base_sha === null ? { base_sha: baseSha } : {}),
    });
  });
  return { path };
}

/** Effect `create_worktree` (POST): queues the worktree creation for the task after commit. */
export function createWorktreeEffect(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;
  ec.post.push(async () => {
    await ensureTaskWorktree(ec.ctx, task.id);
  });
}
