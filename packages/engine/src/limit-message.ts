import type { RunFinish } from '@orch/core/ports';
import type { EngineCtx } from './engine-state';

/**
 * The `limit_message` input of classifyOutcome (engine-spec 8.2 step 10). Only an error result is
 * parsed; resets_at is null when the parsed text yields no reset time.
 */
export function computeLimitMessage(ctx: EngineCtx, finish: RunFinish): { resets_at: number | null } | null {
  const result = finish.summary.result;
  if (!result || !result.is_error) return null;
  const parsed = ctx.deps.usage.parseLimitMessage(result.result_text);
  if (!parsed) return null;
  return { resets_at: ctx.deps.usage.computeLimitUntil(parsed, ctx.deps.clock.now()) };
}
