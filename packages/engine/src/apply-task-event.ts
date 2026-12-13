import type { TaskId } from '@orch/core/types';
import type { TaskState } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';
import type { ApplyOpts, ApplyResult } from './effect-types';
import { applyTaskIn } from './apply-task-in';
import { makeNestedApply } from './make-nested-apply';
import { EFFECT_REGISTRY } from './effects/effect-registry';
import { logTransition } from './log-transition';
import { CasFailure } from './cas-failure';

/** Applies one task event in its own transaction. The caller awaits the returned `post` closures (see runPosts). */
export function applyTaskEvent(ctx: EngineCtx, taskId: TaskId, event: string, o: ApplyOpts<TaskState>): ApplyResult {
  let result: ApplyResult;
  try {
    result = ctx.deps.db.tx((t) =>
      applyTaskIn({ t, ctx, reg: EFFECT_REGISTRY, nested: makeNestedApply(t, ctx, EFFECT_REGISTRY) }, taskId, event, o),
    );
  } catch (e) {
    if (e instanceof CasFailure) return { applied: false, reason: 'cas' };
    throw e;
  }
  if (result.applied) logTransition(ctx, 'task', taskId, result, event);
  return result;
}
