import type { EventRow, Settings } from '../../api/types';
import type { AppState } from '../types';

/** setting.changed: sets one settings key to the absolute value in the payload. */
export function settingChanged(state: AppState, event: EventRow): AppState {
  if (state.settings === null) return state;
  const key = event.payload.key as keyof Settings & string;
  const value = event.payload.value;
  if (Object.is(state.settings[key], value)) return state;
  const settings = { ...state.settings, [key]: value } as Settings;
  return { ...state, settings };
}
