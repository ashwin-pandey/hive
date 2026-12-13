import type { StreamSummary } from '@orch/core/ports';
import type { SummaryAccumulator } from './new-summary';
import { tokenSummary } from './token-summary';

/** Turns the accumulator into the public StreamSummary. msgUsage is not part of the result; denials are copied so later accumulator changes do not alter the result. */
export function finalizeSummary(sum: SummaryAccumulator): StreamSummary {
  return {
    provider_session_id: sum.provider_session_id,
    model: sum.model,
    result: sum.result,
    usage: sum.usage,
    latest_rate: sum.latest_rate,
    worst_rate_status: sum.worst_rate_status,
    rejected_resets_at: sum.rejected_resets_at,
    denials: sum.denials.map((d) => ({ ...d })),
    final_text: sum.final_text,
    tokens: tokenSummary(sum),
  };
}
