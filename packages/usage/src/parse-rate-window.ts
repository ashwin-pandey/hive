import type { RateStatus } from '@orch/core/enums';
import type { RateWindow } from '@orch/core/ports';

const RATE_STATUSES: readonly RateStatus[] = ['allowed', 'allowed_warning', 'rejected'];

function isRateStatus(v: unknown): v is RateStatus {
  return typeof v === 'string' && (RATE_STATUSES as readonly string[]).includes(v);
}

/**
 * Parses one raw rate window object (usage-spec.md section 4, step 2).
 * Returns null when the input is not an object, is an array, or has a non-finite utilization.
 */
export function parseRateWindow(w: unknown): RateWindow | null {
  if (w === null || typeof w !== 'object' || Array.isArray(w)) return null;
  const rec = w as Record<string, unknown>;

  const rawUtilization = rec['utilization'];
  if (typeof rawUtilization !== 'number' || !Number.isFinite(rawUtilization)) return null;
  const utilization = Math.min(1, Math.max(0, rawUtilization));

  // resetsAt is epoch seconds in the real stream; values >= 1e11 are already milliseconds.
  const resetsAt = rec['resetsAt'];
  let resets_at: number | null = null;
  if (typeof resetsAt === 'number' && Number.isFinite(resetsAt) && resetsAt > 0) {
    resets_at = Math.round(resetsAt >= 1e11 ? resetsAt : resetsAt * 1000);
  }

  const rawStatus = rec['status'];
  const status: RateStatus | null = isRateStatus(rawStatus) ? rawStatus : null;

  return { utilization, resets_at, status };
}
