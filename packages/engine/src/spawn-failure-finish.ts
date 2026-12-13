import type { RunFinish } from '@orch/core/ports';

/** A RunFinish for a process that never started. */
export function makeSpawnFailureFinish(message: string): RunFinish {
  return {
    exit_code: null,
    signal: null,
    spawn_failed: true,
    cancel_reason: null,
    duration_ms: 0,
    stderr_tail: message,
    raw_truncated: false,
    oversize_lines: 0,
    parse_errors: 0,
    summary: {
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
    },
  };
}
