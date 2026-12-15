import type { ControlResult } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyTaskWithEvent } from '../apply-task-with-event';
import { widenScopeFromFailure } from '../widen-scope-from-failure';

/**
 * Retries a `needs_you` task: resets its counters, clears its reasons and moves it to `ready`.
 * Non-blank guidance is stored in the same transaction (consumed by the next builder prompt).
 * The worktree and branch are kept.
 */
export async function retryTask(ctx: EngineCtx, taskId: TaskId, guidance: string | null): Promise<ControlResult> {
  const task = ctx.deps.db.read.getTask(taskId);
  if (task === null) return { ok: false, code: 'not_found', message: 'task not found: ' + taskId };

  const storeGuidance = guidance !== null && guidance.trim() !== '';
  // After a permission block the old failure text ("Permission denied for: Bash") goes into the next prompt as the previous failure.
  // The person has usually changed the permissions since, and a small model then believes Bash is still denied and never tries it.
  const staleDenial = task.needs_reason === 'permission_blocked';
  // A task stuck on tests it may not edit (the builder said so, or the merge kept failing): let it edit the test files named in the failure.
  if (task.needs_reason === 'blocked' || task.needs_reason === 'attempts_exhausted') {
    const run = ctx.deps.db.read.getRun(task.run_id);
    if (run !== null) await widenScopeFromFailure(ctx, run, task, (task.last_failure ?? '') + '\n' + (guidance ?? ''));
  }
  const r = await applyTaskWithEvent(ctx, taskId, 'retry', { expected_from: task.state }, (t) => {
    if (storeGuidance || staleDenial) t.updateTask(taskId, 'ready', { ...(storeGuidance ? { guidance } : {}), ...(staleDenial ? { last_failure: null } : {}) });
  });
  if (!r.applied) {
    return { ok: false, code: 'conflict_state', message: 'task cannot be retried in state ' + task.state };
  }
  ctx.kick();
  return { ok: true };
}
