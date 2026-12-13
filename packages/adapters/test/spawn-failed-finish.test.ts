import { describe, expect, it } from 'vitest';
import { spawnFailedFinish } from '../src/spawn-failed-finish';

describe('spawnFailedFinish', () => {
  it('builds a RunFinish for a process that never started', () => {
    expect(spawnFailedFinish(12, 'spawn claude ENOENT')).toEqual({
      exit_code: null, signal: null, spawn_failed: true, cancel_reason: null, duration_ms: 12, stderr_tail: 'spawn claude ENOENT', raw_truncated: false, oversize_lines: 0, parse_errors: 0,
      summary: {
        provider_session_id: null, model: null, result: null, usage: null, latest_rate: null, worst_rate_status: null, rejected_resets_at: null, denials: [], final_text: null,
        tokens: { tokens_in: 0, tokens_out: 0, input_tokens: 0, cache_creation_tokens: 0, cache_read_tokens: 0, cost_usd: null },
      },
    });
  });
  it('returns a fresh object each time', () => {
    const a = spawnFailedFinish(0, '');
    const b = spawnFailedFinish(0, '');
    a.summary.denials.push({ tool_name: 'x', tool_use_id: 'y' });
    expect(b.summary.denials).toEqual([]);
  });
});
