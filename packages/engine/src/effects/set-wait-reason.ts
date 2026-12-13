import type { EffectCtx } from '../effect-types';

/**
 * Effect `set_wait_reason:<reason>` (TX). Sets the task's wait reason to the effect suffix.
 * wait_until is the limit reset time for `limit` (when params.limit is given), else null.
 * Always writes one `task.wait_changed` event with the patched values.
 * Does nothing when the transition has no task.
 */
export function setWaitReason(ec: EffectCtx): void {
  const task = ec.task;
  if (!task) return;

  const waitReason = ec.suffix;
  const waitUntil = waitReason === 'limit' && ec.params.limit ? ec.params.limit.resets_at : null;

  ec.patch.wait_reason = waitReason;
  ec.patch.wait_until = waitUntil;

  ec.t.insertEvent({
    run_id: task.run_id,
    task_id: task.id,
    session_id: null,
    ts: ec.now,
    kind: 'task.wait_changed',
    payload: { wait_reason: waitReason, wait_until: waitUntil },
  });
}
