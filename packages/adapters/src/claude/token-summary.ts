import type { TokenSummary } from '@orch/core/ports';
import type { SummaryAccumulator } from './new-summary';

/** Token counts and cost of a session. The top-level usage event is the only source of cost; msgUsage is the fallback when no usage event arrived. */
export function tokenSummary(sum: SummaryAccumulator): TokenSummary {
  if (sum.usage !== null) {
    const u = sum.usage;
    return {
      tokens_in: u.input_tokens + u.cache_creation_tokens + u.cache_read_tokens,
      tokens_out: u.output_tokens,
      input_tokens: u.input_tokens,
      cache_creation_tokens: u.cache_creation_tokens,
      cache_read_tokens: u.cache_read_tokens,
      cost_usd: u.cost_usd,
    };
  }
  let input = 0;
  let cacheCreation = 0;
  let cacheRead = 0;
  let output = 0;
  for (const m of sum.msgUsage.values()) {
    input += m.input;
    cacheCreation += m.cc;
    cacheRead += m.cr;
    output += m.out;
  }
  return {
    tokens_in: input + cacheCreation + cacheRead,
    tokens_out: output,
    input_tokens: input,
    cache_creation_tokens: cacheCreation,
    cache_read_tokens: cacheRead,
    cost_usd: null,
  };
}
