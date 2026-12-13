import type { UsageOps } from '@orch/core/ports';
import { computeLimitUntil } from './compute-limit-until';
import { parseLimitMessage } from './parse-limit-message';
import { parseRateLimitEvent } from './parse-rate-limit-event';
import { resolveLimitUntil } from './resolve-limit-until';
import { sessionsInWindow } from './sessions-in-window';

// usage-spec.md section 0. Bundles the five usage functions into the UsageOps port.
// Each call returns a new plain object; the functions are the same references (no wrappers).
export function createUsageOps(): UsageOps {
  return {
    parseLimitMessage,
    computeLimitUntil,
    parseRateLimitEvent,
    sessionsInWindow,
    resolveLimitUntil,
  };
}
