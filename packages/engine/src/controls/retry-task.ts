import type { ControlResult } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyTaskWithEvent } from '../apply-task-with-event';

/**
 * Retries a `needs_you` task: resets its counters, clears its reasons and moves it to `ready`.
 * Non-blank guidance is stored in the same transaction (consumed by the next builder prompt).
 * The worktree and branch are kept.
 */
export async function retryTask(ctx: EngineCtx, taskId: TaskId, guidance: string | null): Promise<ControlResult> {
  const task = ctx.deps.db.read.getTask(taskId);
  if (task === null) return { ok: false, code: 'not_found', message: 'task not found: ' + taskId };

  const storeGuidance = guidance !== null && guidance.trim() !== '';
  const r = await applyTaskWithEvent(ctx, taskId, 'retry', { expected_from: task.state }, (t) => {
    if (storeGuidance) t.updateTask(taskId, 'ready', { guidance });
  });
  if (!r.applied) {
    return { ok: false, code: 'conflict_state', message: 'task cannot be retried in state ' + task.state };
  }
  ctx.kick();
  return { ok: true };
}
