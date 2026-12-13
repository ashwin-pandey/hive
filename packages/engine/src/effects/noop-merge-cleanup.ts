import type { EffectCtx } from '../effect-types';

// Effect `reset_to_pre`: the git merge function already reset the branch,
// so this effect intentionally does nothing.
export function noopMergeCleanup(ec: EffectCtx): void {
  void ec;
}
