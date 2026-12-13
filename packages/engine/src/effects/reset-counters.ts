import type { EffectCtx } from '../effect-types';

/** Effect `reset_counters`: zeroes the task's attempt and retry counters. */
export function resetCounters(ec: EffectCtx): void {
  ec.patch.attempt = 0;
  ec.patch.infra_attempt = 0;
  ec.patch.conflict_rounds = 0;
  ec.patch.format_retries = 0;
}
