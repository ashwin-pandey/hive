import type { EffectCtx } from '../effect-types';

export function setFinishedAt(ec: EffectCtx): void {
  ec.patch.finished_at = ec.now;
}
