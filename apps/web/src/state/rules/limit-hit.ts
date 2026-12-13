import type { Account, EventRow } from '../../api/types';
import { msToIso } from '../../lib/ms-to-iso';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

function sameAccount(a: Account, b: Account): boolean {
  const keys = Object.keys(a) as Array<keyof Account>;
  return keys.every((key) => a[key] === b[key]);
}

export function limitHit(state: AppState, event: EventRow): AppState {
  const payload = event.payload as { account_id: string; resets_at: number };
  const current = state.accounts[payload.account_id];
  if (!current) return enqueue(state, { kind: 'accounts' });
  const next: Account = {
    ...current,
    limit_until: msToIso(payload.resets_at),
    rate_status: 'rejected',
    rate_updated_at: event.ts,
  };
  if (sameAccount(current, next)) return state;
  return { ...state, accounts: { ...state.accounts, [payload.account_id]: next } };
}
