import type { EffectCtx } from '../effect-types';

/** Session patch: records the exit reason carried by the effect suffix. */
export function setExitReason(ec: EffectCtx): void {
  ec.patch.exit_reason = ec.suffix;
}
