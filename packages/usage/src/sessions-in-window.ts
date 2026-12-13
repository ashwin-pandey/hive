import type { SessionWindowRow } from '@orch/core/ports';
import type { AccountId, EpochMs } from '@orch/core/types';

/**
 * Counts the sessions of `accountId` that started strictly after `now - windowMs`.
 * Spawn-failed sessions are ignored; running sessions (exit_reason null) are counted.
 * Pure: `sessions` is not modified.
 */
export function sessionsInWindow(sessions: SessionWindowRow[], accountId: AccountId, now: EpochMs, windowMs: number): number {
  const since = now - windowMs;
  let count = 0;
  for (const s of sessions) {
    if (s.account_id === accountId && s.exit_reason !== 'spawn_failed' && s.started_at > since) {
      count += 1;
    }
  }
  return count;
}
