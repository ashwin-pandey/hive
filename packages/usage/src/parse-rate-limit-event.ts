import type { RateStatus } from '@orch/core/enums';
import type { RateLimitInfo, RateWindow } from '@orch/core/ports';
import { parseRateWindow } from './parse-rate-window';

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Severity rank of a rate status (usage-spec.md section 4, step 4); -1 for anything that is not a valid status. */
function rank(v: unknown): number {
  switch (v) {
    case 'allowed':
      return 0;
    case 'allowed_warning':
      return 1;
    case 'rejected':
      return 2;
    default:
      return -1;
  }
}

function asStatus(v: unknown): RateStatus | null {
  return rank(v) >= 0 ? (v as RateStatus) : null;
}

/**
 * Maps the `rate_limit_event` object that `claude -p` emits to a RateLimitInfo (usage-spec.md section 4).
 * Returns null for any other input. Never throws.
 */
export function parseRateLimitEvent(obj: unknown): RateLimitInfo | null {
  if (!isRecord(obj) || obj['type'] !== 'rate_limit_event') return null;
  const info = obj['rate_limit_info'];
  if (!isRecord(info)) return null;

  const windows: Record<string, unknown> = isRecord(info['unifiedWindows']) ? info['unifiedWindows'] : {};
  let five_hour: RateWindow | null = parseRateWindow(windows['five_hour']);
  let seven_day: RateWindow | null = parseRateWindow(windows['seven_day']);

  if (info['rateLimitType'] === 'five_hour' && five_hour === null) five_hour = parseRateWindow(info);
  if (info['rateLimitType'] === 'seven_day' && seven_day === null) seven_day = parseRateWindow(info);

  let rate_status: RateStatus | null = null;
  for (const candidate of [asStatus(info['status']), five_hour?.status ?? null, seven_day?.status ?? null]) {
    if (candidate !== null && (rate_status === null || rank(candidate) > rank(rate_status))) rate_status = candidate;
  }

  if (five_hour === null && seven_day === null && rate_status === null) return null;
  return { five_hour, seven_day, rate_status };
}
