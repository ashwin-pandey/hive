import type { Tx } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { RunState } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';
import type { ApplyOpts, ApplyResult } from './effect-types';
import { makeNestedApply } from './make-nested-apply';
import { EFFECT_REGISTRY } from './effects/effect-registry';
import { logTransition } from './log-transition';
import { runPosts } from './run-posts';
import { CasFailure } from './cas-failure';

/** Applies one run event and lets `extra` write one more row in the same transaction (only when applied), then runs the posts. */
export async function applyRunWithEvent(
  ctx: EngineCtx,
  runId: RunId,
  event: string,
  o: ApplyOpts<RunState>,
  extra: (t: Tx) => void,
): Promise<ApplyResult> {
  let result: ApplyResult;
  try {
    result = ctx.deps.db.tx((t) => {
      const r = makeNestedApply(t, ctx, EFFECT_REGISTRY).run(runId, event, o);
      if (r.applied) extra(t);
      return r;
    });
  } catch (e) {
    if (e instanceof CasFailure) return { applied: false, reason: 'cas' };
    throw e;
  }
  if (result.applied) {
    logTransition(ctx, 'run', runId, result, event);
    await runPosts(ctx, runId, result.post, `run:${runId}`);
  }
  return result;
}
