import type { EffectCtx } from '../effect-types';

export function clearPauseReason(ec: EffectCtx): void {
  ec.patch.pause_reason = null;
}
