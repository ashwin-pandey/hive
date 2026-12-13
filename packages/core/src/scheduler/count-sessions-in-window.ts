import type { WindowCountInput } from '../types';

/**
 * Counts sessions of the given profiles that started inside the window (now - window_ms, now].
 * A start exactly `window_ms` ago is not counted. Sessions with exit_reason 'spawn_failed' are not counted.
 * Running sessions (exit_reason null) and future starts are counted. Pure: no clock, input is not mutated.
 */
export function countSessionsInWindow(input: WindowCountInput): number {
  const { sessions, profile_ids, now, window_ms } = input;
  const cutoff = now - window_ms;
  const profiles = new Set<string>(profile_ids);
  let count = 0;
  for (const session of sessions) {
    if (!profiles.has(session.profile_id)) continue;
    if (session.exit_reason === 'spawn_failed') continue;
    if (!(session.started_at > cutoff)) continue;
    count += 1;
  }
  return count;
}
