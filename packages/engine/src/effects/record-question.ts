import type { EffectCtx } from '../effect-types';
import { FAILURE_TAIL_CHARS } from '../engine-constants';

/** Sets last_failure to the builder question, cut to FAILURE_TAIL_CHARS characters. */
export function recordQuestion(ec: EffectCtx): void {
  ec.patch.last_failure = (ec.params.question ?? '').slice(0, FAILURE_TAIL_CHARS);
}
