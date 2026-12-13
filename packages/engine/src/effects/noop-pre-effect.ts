import type { EffectCtx } from '../effect-types';

/**
 * Marker for `create_run_branch` and `open_pull_request`. Both are PRE work done before the
 * transaction (by the approval control or the final-check job), so this effect does nothing.
 */
export function noopPreEffect(_ec: EffectCtx): void {
  // Intentionally empty: the PRE work already ran before the transaction.
}
