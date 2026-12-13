import { describe, expect, it } from 'vitest';
import { newSummary } from '../../src/claude/new-summary';
import { tokenSummary } from '../../src/claude/token-summary';

describe('tokenSummary', () => {
  it('uses the usage event: tokens_in is input plus cache creation plus cache read (ok fixture)', () => {
    const s = newSummary();
    s.usage = { type: 'usage', model: 'claude-haiku-5-5', input_tokens: 2, cache_creation_tokens: 7255, cache_read_tokens: 18477, output_tokens: 4, cost_usd: 0.00163797 };
    expect(tokenSummary(s)).toEqual({ tokens_in: 25734, tokens_out: 4, input_tokens: 2, cache_creation_tokens: 7255, cache_read_tokens: 18477, cost_usd: 0.00163797 });
  });
  it('keeps a null cost from the usage event', () => {
    const s = newSummary();
    s.usage = { type: 'usage', model: null, input_tokens: 0, cache_creation_tokens: 0, cache_read_tokens: 0, output_tokens: 0, cost_usd: null };
    expect(tokenSummary(s).cost_usd).toBeNull();
  });
  it('without a usage event sums the last usage of each message id and gives cost null', () => {
    const s = newSummary();
    s.msgUsage.set('m1', { input: 1, cc: 10, cr: 100, out: 5 });
    s.msgUsage.set('m2', { input: 2, cc: 20, cr: 200, out: 7 });
    expect(tokenSummary(s)).toEqual({ tokens_in: 333, tokens_out: 12, input_tokens: 3, cache_creation_tokens: 30, cache_read_tokens: 300, cost_usd: null });
  });
  it('gives all zeros and cost null for an empty accumulator', () => {
    expect(tokenSummary(newSummary())).toEqual({ tokens_in: 0, tokens_out: 0, input_tokens: 0, cache_creation_tokens: 0, cache_read_tokens: 0, cost_usd: null });
  });
  it('prefers the usage event over the message usage fallback', () => {
    const s = newSummary();
    s.msgUsage.set('m1', { input: 9, cc: 9, cr: 9, out: 9 });
    s.usage = { type: 'usage', model: null, input_tokens: 1, cache_creation_tokens: 1, cache_read_tokens: 1, output_tokens: 1, cost_usd: 0 };
    expect(tokenSummary(s).tokens_in).toBe(3);
  });
});
