import type { Denial, RateLimitEvent, ResultEvent, UsageEvent } from '@orch/core/ports';
import type { RateStatus } from '@orch/core/enums';
import type { EpochMs } from '@orch/core/types';

export interface MessageUsage { input: number; cc: number; cr: number; out: number }

export interface SummaryAccumulator {
  provider_session_id: string | null;
  model: string | null;
  result: ResultEvent | null;
  usage: UsageEvent | null;
  latest_rate: RateLimitEvent | null;
  worst_rate_status: RateStatus | null;
  rejected_resets_at: EpochMs | null;
  denials: Denial[];
  final_text: string | null;
  msgUsage: Map<string, MessageUsage>;   // last token usage per assistant message id (fallback when no result line arrives)
}

export function newSummary(): SummaryAccumulator {
  return {
    provider_session_id: null,
    model: null,
    result: null,
    usage: null,
    latest_rate: null,
    worst_rate_status: null,
    rejected_resets_at: null,
    denials: [],
    final_text: null,
    msgUsage: new Map<string, MessageUsage>(),
  };
}
