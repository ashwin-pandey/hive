import type { EngineCtx } from './engine-state';
import type { NestedApply } from './effect-types';
import { makeLaterApply } from './make-later-apply';
import { EFFECT_REGISTRY } from './effects/effect-registry';

export function applyLater(ctx: EngineCtx): NestedApply['later'] {
  return makeLaterApply(ctx, EFFECT_REGISTRY);
}
