import type { EffectCtx } from '../effect-types';

// Effect `abort_merge`: an in-flight merge cannot be aborted. Its result is
// refused later by compare-and-set, so this effect intentionally does nothing.
export function abortMergeJob(ec: EffectCtx): void {
  void ec;
}
