import type { Clock } from '@orch/core/ports';

/**
 * Production Clock backed by the platform clocks.
 * Stateless: every call reads the platform clock.
 */
export function createNodeClock(): Clock {
  return {
    now: () => Date.now(),
    mono: () => performance.now(),
  };
}
