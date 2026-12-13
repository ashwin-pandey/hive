import { describe, expect, it } from 'vitest';
import { finalizeSummary } from '../../src/claude/finalize-summary';
import { newSummary } from '../../src/claude/new-summary';

describe('finalizeSummary', () => {
  it('turns an empty accumulator into a StreamSummary with zero tokens', () => {
    expect(finalizeSummary(newSummary())).toEqual({
      provider_session_id: null, model: null, result: null, usage: null, latest_rate: null, worst_rate_status: null, rejected_resets_at: null, denials: [], final_text: null,
      tokens: { tokens_in: 0, tokens_out: 0, input_tokens: 0, cache_creation_tokens: 0, cache_read_tokens: 0, cost_usd: null },
    });
  });
  it('copies the fields and computes tokens from the usage event', () => {
    const s = newSummary();
    s.provider_session_id = 'p1';
    s.model = 'm';
    s.final_text = 'OK';
    s.worst_rate_status = 'rejected';
    s.rejected_resets_at = 7;
    s.denials.push({ tool_name: 'Bash', tool_use_id: 't1' });
    s.usage = { type: 'usage', model: 'm', input_tokens: 1, cache_creation_tokens: 2, cache_read_tokens: 3, output_tokens: 4, cost_usd: 0.25 };
    const out = finalizeSummary(s);
    expect(out.provider_session_id).toBe('p1');
    expect(out.final_text).toBe('OK');
    expect(out.worst_rate_status).toBe('rejected');
    expect(out.rejected_resets_at).toBe(7);
    expect(out.denials).toEqual([{ tool_name: 'Bash', tool_use_id: 't1' }]);
    expect(out.tokens).toEqual({ tokens_in: 6, tokens_out: 4, input_tokens: 1, cache_creation_tokens: 2, cache_read_tokens: 3, cost_usd: 0.25 });
  });
  it('has no accumulator-only keys and later accumulator changes do not alter the result', () => {
    const s = newSummary();
    const out = finalizeSummary(s);
    expect(Object.keys(out).sort()).toEqual(['denials', 'final_text', 'latest_rate', 'model', 'provider_session_id', 'rejected_resets_at', 'result', 'tokens', 'usage', 'worst_rate_status']);
    s.denials.push({ tool_name: 'Bash', tool_use_id: 'late' });
    expect(out.denials).toEqual([]);
  });
});
