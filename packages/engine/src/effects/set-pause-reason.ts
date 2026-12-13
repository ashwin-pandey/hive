import type { EffectCtx } from '../effect-types';

/** Effect `set_pause_reason:<reason>`: stores the suffix after `:` as the run's pause_reason. */
export function setPauseReason(ec: EffectCtx): void {
  ec.patch.pause_reason = ec.suffix;
}
