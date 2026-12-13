import type { ParsedLimit, RateLimitInfo } from '@orch/core/ports';
import type { EpochMs } from '@orch/core/types';
import { computeLimitUntil } from './compute-limit-until';

const FALLBACK_LIMIT_MS = 1_800_000;

/**
 * Account limit_until (usage-spec.md section 3). Reference helper; not called by the v1 engine.
 * 1. The latest rejected rate window reset that is strictly after `now` (source 'rate_event').
 * 2. Else the message reset from computeLimitUntil (source 'message').
 * 3. Else now + 30 minutes (source 'fallback').
 * tz: minutes east of UTC, passed to computeLimitUntil; when absent the machine timezone is used.
 */
export function resolveLimitUntil(input: { rate: RateLimitInfo | null; parsed: ParsedLimit | null; now: EpochMs; tz?: number }):
  { limit_until: EpochMs; source: 'rate_event' | 'message' | 'fallback' } {
  const { rate, parsed, now, tz } = input;

  if (rate !== null) {
    const resets: EpochMs[] = [];
    for (const w of [rate.five_hour, rate.seven_day]) {
      if (w !== null && w.status === 'rejected' && w.resets_at !== null && w.resets_at > now) resets.push(w.resets_at);
    }
    if (resets.length > 0) return { limit_until: Math.max(...resets), source: 'rate_event' };
  }

  if (parsed !== null) {
    const fromMessage = computeLimitUntil(parsed, now, tz);
    if (fromMessage !== null) return { limit_until: fromMessage, source: 'message' };
  }

  return { limit_until: now + FALLBACK_LIMIT_MS, source: 'fallback' };
}
