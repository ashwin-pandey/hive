import type { EpochMs, Task } from '@orch/core/types';
import type { TaskWaitReason } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';

/**
 * Records why a task cannot be dispatched (engine-spec.md section 6).
 * Writes only when (wait_reason, wait_until) changed, and only for tasks in `ready` or `qa`.
 * Returns true when a row was changed.
 */
export function setWait(ctx: EngineCtx, task: Task, reason: TaskWaitReason, until: EpochMs | null): boolean {
  const { db, clock, log } = ctx.deps;
  const changed = db.tx((t) => {
    const stored = t.getTask(task.id);
    if (!stored) return false;
    if (stored.state !== 'ready' && stored.state !== 'qa') return false;
    if (stored.wait_reason === reason && stored.wait_until === until) return false;

    const now = clock.now();
    const applied = t.updateTask(stored.id, stored.state, { wait_reason: reason, wait_until: until, updated_at: now });
    if (!applied) return false;

    t.insertEvent({
      run_id: stored.run_id,
      task_id: stored.id,
      session_id: null,
      ts: now,
      kind: 'task.wait_changed',
      payload: { wait_reason: reason, wait_until: until },
    });
    return true;
  });
  if (!changed) return false;

  log.info('task.wait', { task: task.id, reason, until });
  return true;
}
