import type { EffectCtx } from '../effect-types';

/** Session patch: stores the spawned process id (null when the event carries none). */
export function recordPid(ec: EffectCtx): void {
  ec.patch.pid = ec.params.pid ?? null;
}
