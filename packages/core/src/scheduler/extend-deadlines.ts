import type { DeadlineEntry, ExtendInput, ExtendResult } from '../types';

/**
 * Shift running-session deadlines later when the scheduler tick was delayed
 * (for example the machine slept). Pure: never mutates the input.
 */
export function extendDeadlines(input: ExtendInput): ExtendResult {
  const { last_tick_ms, now_ms, threshold_ms, deadlines } = input;
  const gap_ms = last_tick_ms === null ? 0 : Math.max(0, now_ms - last_tick_ms);
  const extended = gap_ms > threshold_ms;
  const out: DeadlineEntry[] = deadlines.map((d) => ({
    session_id: d.session_id,
    deadline_mono: extended ? d.deadline_mono + gap_ms : d.deadline_mono,
  }));
  return { gap_ms, extended, deadlines: out };
}
