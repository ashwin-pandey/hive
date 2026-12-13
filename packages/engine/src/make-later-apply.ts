import { runIdOf } from '@orch/core/run-id-of';
import type { RunId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import type { ApplyResult, NestedApply } from './effect-types';
import type { EffectRegistry } from './run-effects';
import { applyTaskIn, type ApplyInArgs } from './apply-task-in';
import { applyRunIn } from './apply-run-in';
import { applySessionIn } from './apply-session-in';
import { CasFailure } from './cas-failure';
import { logTransition } from './log-transition';
import { runPosts } from './run-posts';
import { makeNestedApply } from './make-nested-apply';

export function makeLaterApply(ctx: EngineCtx, reg: EffectRegistry): NestedApply['later'] {
  async function go(
    kind: 'task' | 'run' | 'session',
    id: string,
    event: string,
    params: Parameters<typeof logTransition>[5],
    apply: (a: ApplyInArgs) => ApplyResult,
    runIdFor: () => RunId | null,
  ): Promise<ApplyResult> {
    let result: ApplyResult;
    try {
      result = ctx.deps.db.tx((t2) => apply({ t: t2, ctx, reg, nested: makeNestedApply(t2, ctx, reg) }));
    } catch (err) {
      if (err instanceof CasFailure) return { applied: false, reason: 'cas' };
      throw err;
    }
    logTransition(ctx, kind, id, result, event, params);
    if (result.applied) await runPosts(ctx, runIdFor(), result.post, `${kind}:${id}`);
    return result;
  }

  return {
    task: (id, event, o) =>
      go('task', id, event, o.params, (a) => applyTaskIn(a, id, event, o), () => runIdOf(id)),
    run: (id, event, o) =>
      go('run', id, event, o.params, (a) => applyRunIn(a, id, event, o), () => id),
    session: (id, event, o) =>
      go('session', id, event, o.params, (a) => applySessionIn(a, id, event, o), () =>
        ctx.deps.db.read.getSession(id)?.run_id ?? null),
  };
}
