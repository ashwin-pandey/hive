import type { RateStatus } from '@orch/core/enums';

const RATE_STATUS_RANK: Record<RateStatus, number> = {
  allowed: 0,
  allowed_warning: 1,
  rejected: 2,
};

/**
 * Returns how bad a rate status is. Larger means worse, so callers compare
 * ranks with `>`.
 */
export function rateStatusRank(status: RateStatus): number {
  return RATE_STATUS_RANK[status];
}
