import type { StreamSummary } from '@orch/core/ports';
import type { EpochMs } from '@orch/core/types';
import { FIVE_HOURS_MS } from './constants';

/**
 * The reset time (epoch ms) of a limit hit. First known value wins:
 * limit message, rejected window reset, latest five_hour reset, then now + five hours.
 * Never throws; 0 is a valid value.
 */
export function resolveLimitResetsAt(input: {
  summary: Pick<StreamSummary, 'rejected_resets_at' | 'latest_rate'>;
  limitMessage: { resets_at: EpochMs | null } | null;
  now: EpochMs;
}): EpochMs {
  return (
    input.limitMessage?.resets_at ??
    input.summary.rejected_resets_at ??
    input.summary.latest_rate?.five_hour?.resets_at ??
    input.now + FIVE_HOURS_MS
  );
}
