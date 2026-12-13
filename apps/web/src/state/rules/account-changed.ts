import type { EventRow } from '../../api/types';
import type { AppState } from '../types';
import { enqueue } from '../enqueue';

/** account.changed: deleted removes the account and its profiles; otherwise queues refetches. */
export function accountChanged(state: AppState, event: EventRow): AppState {
  const accountId = event.payload.account_id as string;
  const change = event.payload.change as 'created' | 'updated' | 'deleted';
  if (change !== 'deleted') {
    return enqueue(state, { kind: 'accounts' }, { kind: 'profiles', id: accountId });
  }
  const accounts = Object.fromEntries(Object.entries(state.accounts).filter(([id]) => id !== accountId));
  const profiles = Object.fromEntries(Object.entries(state.profiles).filter(([, p]) => p.account_id !== accountId));
  const accountsChanged = Object.keys(accounts).length !== Object.keys(state.accounts).length;
  const profilesChanged = Object.keys(profiles).length !== Object.keys(state.profiles).length;
  if (!accountsChanged && !profilesChanged) return state;
  return { ...state, accounts, profiles };
}
