import type { RateStatus } from '@orch/core/enums';
import type { RateLimitEvent, RateWindow } from '@orch/core/ports';
import { normalizeRateStatus } from './normalize-rate-status';
import { normalizeRateWindow } from './normalize-rate-window';
import { rateStatusRank } from './rate-status-rank';

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object';
}

/**
 * Converts the `rate_limit_info` object of a Claude `rate_limit_event` line into a RateLimitEvent.
 * `status` is the worst of the overall status (default 'allowed') and the two window statuses.
 * `overageStatus` is never read. `resetsAt` is epoch seconds and becomes epoch milliseconds (rounded).
 * Never throws: a non-object input behaves like `{}`.
 */
export function normalizeRateLimit(info: unknown): RateLimitEvent {
  const i: Record<string, unknown> = isObject(info) ? info : {};
  const uw: Record<string, unknown> = isObject(i.unifiedWindows) ? i.unifiedWindows : {};

  const five_hour: RateWindow | null = normalizeRateWindow(uw.five_hour);
  const seven_day: RateWindow | null = normalizeRateWindow(uw.seven_day);

  let status: RateStatus = normalizeRateStatus(i.status) ?? 'allowed';
  for (const w of [five_hour, seven_day]) {
    const s = w?.status;
    if (s && rateStatusRank(s) > rateStatusRank(status)) {
      status = s;
    }
  }

  const rawType = i.rateLimitType;
  const rate_limit_type: string | null = typeof rawType === 'string' ? rawType : null;

  const rawResets = i.resetsAt;
  const resets_at: number | null =
    typeof rawResets === 'number' && Number.isFinite(rawResets) ? Math.round(rawResets * 1000) : null;

  return { type: 'rate_limit', status, rate_limit_type, resets_at, five_hour, seven_day };
}
