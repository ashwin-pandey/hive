import type { EffectCtx } from '../effect-types';

/**
 * Effect `clear_wait_reason` (TX). Clears the task's wait reason and wait_until in the patch.
 * Writes one `task.wait_changed` event only when a wait reason was set before.
 * Does nothing when the transition has no task.
 */
export function clearWaitReason(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;

  ec.patch.wait_reason = null;
  ec.patch.wait_until = null;

  if (task.wait_reason !== null) {
    ec.t.insertEvent({
      run_id: task.run_id,
      task_id: task.id,
      session_id: null,
      ts: ec.now,
      kind: 'task.wait_changed',
      payload: { wait_reason: null, wait_until: null },
    });
  }
}
