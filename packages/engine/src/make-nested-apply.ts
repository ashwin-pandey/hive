import type { Tx } from '@orch/core/ports';
import type { EngineCtx } from './engine-state';
import type { NestedApply } from './effect-types';
import type { EffectRegistry } from './run-effects';
import { applyTaskIn } from './apply-task-in';
import { applyRunIn } from './apply-run-in';
import { applySessionIn } from './apply-session-in';
import { makeLaterApply } from './make-later-apply';

export function makeNestedApply(t: Tx, ctx: EngineCtx, reg: EffectRegistry): NestedApply {
  const n: NestedApply = {
    task: (id, event, o) => applyTaskIn({ t, ctx, reg, nested: n }, id, event, o),
    run: (id, event, o) => applyRunIn({ t, ctx, reg, nested: n }, id, event, o),
    session: (id, event, o) => applySessionIn({ t, ctx, reg, nested: n }, id, event, o),
    later: makeLaterApply(ctx, reg),
  };
  return n;
}
