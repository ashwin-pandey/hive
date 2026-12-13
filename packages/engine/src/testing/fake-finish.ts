import type { RunFinish, StreamSummary } from '@orch/core/ports';

/** A StreamSummary with no provider data: every field empty or zero. Overrides are shallow-merged. */
export function makeSummary(over?: Partial<StreamSummary>): StreamSummary {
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
    tokens: { tokens_in: 0, tokens_out: 0, input_tokens: 0, cache_creation_tokens: 0, cache_read_tokens: 0, cost_usd: null },
    ...over,
  };
}

/** A clean successful RunFinish (exit 0). Overrides are shallow-merged. */
export function makeFinish(over?: Partial<RunFinish>): RunFinish {
  return {
    exit_code: 0,
    signal: null,
    spawn_failed: false,
    cancel_reason: null,
    duration_ms: 1000,
    stderr_tail: '',
    raw_truncated: false,
    oversize_lines: 0,
    parse_errors: 0,
    summary: makeSummary(),
    ...over,
  };
}
