import type { Account, EpochMs, ProfileId, Session } from '../types';
import { countSessionsInWindow } from './count-sessions-in-window';

export interface ParkInput {
  account: Account;
  profile_ids: ProfileId[];   // every profile of this account, any state
  sessions: Array<Pick<Session, 'profile_id' | 'started_at' | 'exit_reason'>>;
  park_threshold: number;     // for example 0.9
  window_ms: number;          // for example 18000000
  now: EpochMs;
}
export type ParkResult = { parked: false } | { parked: true; until: EpochMs | null };

/**
 * Decides whether an account must be skipped now and, if so, until when (null = unknown).
 * Pure: no clock. Each holding condition contributes an "until"; the result is the maximum,
 * or null when any holding condition has an unknown until.
 */
export function accountParkedUntil(input: ParkInput): ParkResult {
  const { account, profile_ids, sessions, park_threshold, window_ms, now } = input;
  const holds: Array<EpochMs | null> = [];

  // 1. Limit reported by the provider.
  if (account.limit_until !== null && account.limit_until > now) {
    holds.push(account.limit_until);
  }

  // 2. Five-hour utilization at or above the threshold; a snapshot whose window already reset is stale.
  if (
    account.five_hour_utilization !== null &&
    account.five_hour_utilization >= park_threshold &&
    (account.five_hour_resets_at === null || account.five_hour_resets_at > now)
  ) {
    holds.push(account.five_hour_resets_at);
  }

  // 3. Rejected rate status, until the earlier known reset.
  if (account.rate_status === 'rejected') {
    const resets = [account.five_hour_resets_at, account.seven_day_resets_at].filter(
      (t): t is EpochMs => t !== null,
    );
    const e = resets.length === 0 ? null : Math.min(...resets);
    if (e === null || e > now) {
      holds.push(e);
    }
  }

  // 4. Manual cap on sessions per five hours.
  if (account.max_sessions_per_5h !== null) {
    const cap = account.max_sessions_per_5h;
    const count = countSessionsInWindow({ sessions, profile_ids, now, window_ms });
    if (count >= cap) {
      const cutoff = now - window_ms;
      const profiles = new Set<string>(profile_ids);
      const counted = sessions
        .filter(
          (s) => profiles.has(s.profile_id) && s.exit_reason !== 'spawn_failed' && s.started_at > cutoff,
        )
        .map((s) => s.started_at)
        .sort((a, b) => a - b);
      const index = count - cap;
      holds.push(index >= 0 && index < counted.length ? counted[index] + window_ms : null);
    }
  }

  // 5. No holding condition: not parked.
  if (holds.length === 0) {
    return { parked: false };
  }
  // Otherwise the latest until, or unknown if any holding condition is unknown.
  if (holds.some((u) => u === null)) {
    return { parked: true, until: null };
  }
  return { parked: true, until: Math.max(...(holds as EpochMs[])) };
}
