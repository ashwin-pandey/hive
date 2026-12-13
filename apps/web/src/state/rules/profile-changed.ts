import type { EventRow } from '../../api/types';
import type { AppState } from '../types';
import { enqueue } from '../enqueue';

/** profile.changed: deleted removes the profile; otherwise queues a profiles refetch for its account. */
export function profileChanged(state: AppState, event: EventRow): AppState {
  const profileId = event.payload.profile_id as string;
  const accountId = event.payload.account_id as string;
  const change = event.payload.change as 'created' | 'updated' | 'deleted';
  if (change !== 'deleted') {
    return enqueue(state, { kind: 'profiles', id: accountId });
  }
  const profiles = Object.fromEntries(Object.entries(state.profiles).filter(([id]) => id !== profileId));
  if (Object.keys(profiles).length === Object.keys(state.profiles).length) return state;
  return { ...state, profiles };
}
