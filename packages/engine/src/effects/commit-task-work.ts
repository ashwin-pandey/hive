import type { EffectCtx } from '../effect-types';

/**
 * Marker for `orchestrator_commit`. The checks job makes the commit before running the checks,
 * so this transition effect does no work: no patch, no POST closure, no event, no git call.
 */
export function commitTaskWork(_ec: EffectCtx): void {
  // Intentionally empty: the checks job performs the commit.
}
