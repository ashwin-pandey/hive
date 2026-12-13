import { applyEvent } from './apply-event';
import { applySnapshot } from './apply-snapshot';
import { initialState } from './initial-state';
import { pushRing } from './push-ring';
import type { Action, AppState } from './types';

export function reduce(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'reset':
      return initialState();
    case 'conn':
      return { ...state, conn: action.conn };
    case 'snapshot':
      return applySnapshot(state, action);
    case 'pending_done': {
      const key = action.key;
      const idx = state.pending.findIndex(
        (p) => p.kind === key.kind && ('id' in p ? p.id : undefined) === ('id' in key ? key.id : undefined),
      );
      if (idx < 0) return state;
      return { ...state, pending: state.pending.filter((_, i) => i !== idx) };
    }
    case 'event': {
      const { event } = action;
      if (event.id <= state.lastEventId) return state;
      const s: AppState = { ...state, ring: pushRing(state.ring, event, 1000), lastEventId: event.id };
      return applyEvent(s, event);
    }
  }
}
