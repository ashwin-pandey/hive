import type { SessionId } from '@orch/core/types';
import type { SessionState } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';
import type { ApplyOpts, ApplyResult, SessionParams } from './effect-types';
import { EFFECT_REGISTRY } from './effects/effect-registry';
import { applySessionIn } from './apply-session-in';
import { makeNestedApply } from './make-nested-apply';
import { logTransition } from './log-transition';
import { CasFailure } from './cas-failure';

/** Applies one session event in its own transaction with the real effect registry; post closures are not run. */
export function applySessionEvent(ctx: EngineCtx, sessionId: SessionId, event: string, o: ApplyOpts<SessionState, SessionParams>): ApplyResult {
  let result: ApplyResult;
  try {
    result = ctx.deps.db.tx((t) =>
      applySessionIn({ t, ctx, reg: EFFECT_REGISTRY, nested: makeNestedApply(t, ctx, EFFECT_REGISTRY) }, sessionId, event, o),
    );
  } catch (err) {
    if (err instanceof CasFailure) return { applied: false, reason: 'cas' };
    throw err;
  }
  logTransition(ctx, 'session', sessionId, result, event, o.params);
  return result;
}
