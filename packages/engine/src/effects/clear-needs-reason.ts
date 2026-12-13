import type { EffectCtx } from '../effect-types';

export function clearNeedsReason(ec: EffectCtx): void {
  ec.patch.needs_reason = null;
}
