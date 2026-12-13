import type { EventRow } from '../../api/types';
import type { AppState } from '../types';

/** Records the most recent `tick.gap` marker. */
export function tickGap(state: AppState, event: EventRow): AppState {
  return { ...state, lastTickGap: { gap_ms: event.payload.gap_ms as number, ts: event.ts } };
}
