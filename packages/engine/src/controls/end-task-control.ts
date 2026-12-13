import type { ControlResult } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyLater } from '../apply-later';

export async function endTaskControl(
  ctx: EngineCtx,
  taskId: TaskId,
  event: 'cancel' | 'skip',
): Promise<ControlResult> {
  const task = ctx.deps.db.read.getTask(taskId);
  if (!task) return { ok: false, code: 'not_found', message: `task ${taskId} not found` };
  const r = await applyLater(ctx).task(taskId, event, { expected_from: task.state });
  if (!r.applied) {
    return { ok: false, code: 'conflict_state', message: `cannot ${event} task ${taskId} in state ${task.state}` };
  }
  ctx.kick();
  return { ok: true };
}
