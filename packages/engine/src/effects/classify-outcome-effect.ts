import type { EffectCtx } from '../effect-types';

export function classifyOutcomeEffect(ec: EffectCtx): void {
  const c = ec.params.classification;
  if (c === undefined) throw new Error('classification missing');
  ec.patch.outcome = c.outcome;
  ec.patch.exit_reason = c.exit_reason;
  ec.patch.result_status = c.result_status;
  ec.patch.verdict = c.verdict;
  ec.patch.ended_at = ec.now;
  ec.patch.pid = null;
  const summary = ec.params.finish?.summary;
  if (summary) {
    ec.patch.tokens_in = summary.tokens.tokens_in;
    ec.patch.tokens_out = summary.tokens.tokens_out;
    ec.patch.model_used = summary.model;
    ec.patch.provider_session_id = summary.provider_session_id;
  }
}
