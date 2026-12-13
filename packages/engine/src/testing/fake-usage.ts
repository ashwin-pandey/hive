import type { UsageOps, ParsedLimit, RateLimitInfo, SessionWindowRow } from '@orch/core/ports';
import type { AccountId, EpochMs } from '@orch/core/types';

/** Recording fake of UsageOps. Each method uses `overrides[method]` when set, else its default. */
export interface FakeUsage extends UsageOps {
  overrides: Partial<UsageOps>;
}

export function createFakeUsage(): FakeUsage {
  const overrides: Partial<UsageOps> = {};
  return {
    overrides,
    parseLimitMessage(text: string): ParsedLimit | null {
      if (overrides.parseLimitMessage) return overrides.parseLimitMessage(text);
      return null;
    },
    computeLimitUntil(parsed: ParsedLimit, now: EpochMs, tzOffsetMinutes?: number): EpochMs | null {
      if (overrides.computeLimitUntil) return overrides.computeLimitUntil(parsed, now, tzOffsetMinutes);
      return null;
    },
    parseRateLimitEvent(obj: unknown): RateLimitInfo | null {
      if (overrides.parseRateLimitEvent) return overrides.parseRateLimitEvent(obj);
      return null;
    },
    sessionsInWindow(sessions: SessionWindowRow[], accountId: AccountId, now: EpochMs, windowMs: number): number {
      if (overrides.sessionsInWindow) return overrides.sessionsInWindow(sessions, accountId, now, windowMs);
      return sessions.filter(
        (s) => s.account_id === accountId && s.started_at > now - windowMs && s.exit_reason !== 'spawn_failed',
      ).length;
    },
    resolveLimitUntil(input: {
      rate: RateLimitInfo | null;
      parsed: ParsedLimit | null;
      now: EpochMs;
      tz?: number;
    }): { limit_until: EpochMs; source: 'rate_event' | 'message' | 'fallback' } {
      if (overrides.resolveLimitUntil) return overrides.resolveLimitUntil(input);
      return { limit_until: input.now + 18000000, source: 'fallback' };
    },
  };
}
