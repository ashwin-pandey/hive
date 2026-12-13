import type { EventRow } from '../../api/types';
import type { AppState } from '../types';

const MAX_NOTICES = 20;

/** Prepends an `error` event as a notice, keeping the newest 20. */
export function errorEvent(state: AppState, event: EventRow): AppState {
  const text = event.payload.message as string;
  const notices = [{ id: event.id, text, run_id: event.run_id }, ...state.notices].slice(0, MAX_NOTICES);
  return { ...state, notices };
}
