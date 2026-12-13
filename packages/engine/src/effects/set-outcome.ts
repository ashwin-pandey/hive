import type { EffectCtx } from '../effect-types';

/**
 * Session patch: records the outcome (the effect suffix), the end time, and, when the
 * event carries a RunFinish, the token totals, model and provider session id.
 */
export function setOutcome(ec: EffectCtx): void {
  ec.patch.outcome = ec.suffix;
  ec.patch.ended_at = ec.now;
  const finish = ec.params.finish;
  if (finish) {
    ec.patch.tokens_in = finish.summary.tokens.tokens_in;
    ec.patch.tokens_out = finish.summary.tokens.tokens_out;
    ec.patch.model_used = finish.summary.model;
    ec.patch.provider_session_id = finish.summary.provider_session_id;
  }
}
