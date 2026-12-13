import type { EffectCtx } from '../effect-types';

/** TX part of `verify_ancestor`: stores the merged sha from the params (null when absent). */
export function recordMergedSha(ec: EffectCtx): void {
  ec.patch.merged_sha = ec.params.merged_sha ?? null;
}
