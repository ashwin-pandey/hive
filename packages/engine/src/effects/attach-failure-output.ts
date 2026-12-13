import type { EffectCtx } from '../effect-types';
import { FAILURE_TAIL_CHARS } from '../engine-constants';
import { tailChars } from '../tail-chars';

export function attachFailureOutput(ec: EffectCtx): void {
  ec.patch.last_failure = tailChars(ec.params.failure_text ?? '', FAILURE_TAIL_CHARS);
}
