import type { RunId } from '@orch/core/types';
import type { RunState } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';
import type { ApplyOpts, ApplyResult } from './effect-types';
import { applyRunIn } from './apply-run-in';
import { makeNestedApply } from './make-nested-apply';
import { EFFECT_REGISTRY } from './effects/effect-registry';
import { CasFailure } from './cas-failure';
import { logTransition } from './log-transition';

/** Applies one run event in its own transaction with the real effect registry. `post` closures are returned, not run. */
export function applyRunEvent(ctx: EngineCtx, runId: RunId, event: string, o: ApplyOpts<RunState>): ApplyResult {
  let result: ApplyResult;
  try {
    result = ctx.deps.db.tx((t) =>
      applyRunIn({ t, ctx, reg: EFFECT_REGISTRY, nested: makeNestedApply(t, ctx, EFFECT_REGISTRY) }, runId, event, o),
    );
  } catch (err) {
    if (err instanceof CasFailure) return { applied: false, reason: 'cas' };
    throw err;
  }
  logTransition(ctx, 'run', runId, result, event);
  return result;
}
