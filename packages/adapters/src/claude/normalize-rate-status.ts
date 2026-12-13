import type { RateStatus } from '@orch/core/enums';

/**
 * Maps the `status` value of a Claude rate-limit line to a RateStatus.
 * Non-strings give null; any other string gives 'allowed_warning'.
 * Comparison uses === only, so inherited names such as 'constructor' are not special.
 */
export function normalizeRateStatus(value: unknown): RateStatus | null {
  if (typeof value !== 'string') {
    return null;
  }
  if (value === 'allowed') {
    return 'allowed';
  }
  if (value === 'allowed_warning') {
    return 'allowed_warning';
  }
  if (value === 'rejected') {
    return 'rejected';
  }
  return 'allowed_warning';
}
