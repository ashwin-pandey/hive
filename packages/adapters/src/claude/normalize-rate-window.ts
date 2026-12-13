import type { RateWindow } from '@orch/core/ports';
import { normalizeRateStatus } from './normalize-rate-status';

/**
 * Converts one provider window object (`five_hour` or `seven_day`) of a rate_limit_event into a RateWindow.
 * The provider sends `resetsAt` in epoch seconds; the result is epoch milliseconds (rounded).
 * Non-finite numbers give null. Returns null when `w` is absent or not an object. Never throws.
 */
export function normalizeRateWindow(w: unknown): RateWindow | null {
  if (w === null || typeof w !== 'object') {
    return null;
  }
  const o = w as Record<string, unknown>;
  const utilization = typeof o.utilization === 'number' && Number.isFinite(o.utilization) ? o.utilization : null;
  const resets_at = typeof o.resetsAt === 'number' && Number.isFinite(o.resetsAt) ? Math.round(o.resetsAt * 1000) : null;
  return { utilization, resets_at, status: normalizeRateStatus(o.status) };
}
