import type { Tx } from '@orch/core/ports';
import type { TaskId } from '@orch/core/types';
import type { TaskState } from '@orch/core/enums';
import { runIdOf } from '@orch/core/run-id-of';
import type { EngineCtx } from './engine-state';
import type { ApplyOpts, ApplyResult } from './effect-types';
import { makeNestedApply } from './make-nested-apply';
import { EFFECT_REGISTRY } from './effects/effect-registry';
import { logTransition } from './log-transition';
import { runPosts } from './run-posts';
import { CasFailure } from './cas-failure';

/** Applies one task event and lets `extra` write one more row in the same transaction (only when applied), then runs the posts. */
export async function applyTaskWithEvent(
  ctx: EngineCtx,
  taskId: TaskId,
  event: string,
  o: ApplyOpts<TaskState>,
  extra: (t: Tx) => void,
): Promise<ApplyResult> {
  let result: ApplyResult;
  try {
    result = ctx.deps.db.tx((t) => {
      const r = makeNestedApply(t, ctx, EFFECT_REGISTRY).task(taskId, event, o);
      if (r.applied) extra(t);
      return r;
    });
  } catch (e) {
    if (e instanceof CasFailure) return { applied: false, reason: 'cas' };
    throw e;
  }
  if (result.applied) {
    logTransition(ctx, 'task', taskId, result, event);
    await runPosts(ctx, runIdOf(taskId), result.post, `task:${taskId}`);
  }
  return result;
}
