import type { Account, EventRow, RateStatus } from '../../api/types';
import { enqueue } from '../enqueue';
import type { AppState } from '../types';

function sameAccount(a: Account, b: Account): boolean {
  const keys = Object.keys(a) as Array<keyof Account>;
  return keys.every((key) => a[key] === b[key]);
}

export function usageUpdated(state: AppState, event: EventRow): AppState {
  const payload = event.payload as {
    account_id: string;
    five_hour_utilization: number | null;
    seven_day_utilization: number | null;
    rate_status: RateStatus | null;
  };
  const current = state.accounts[payload.account_id];
  if (!current) return enqueue(state, { kind: 'accounts' });

  let limitUntil = current.limit_until;
  if (
    payload.rate_status !== 'rejected' &&
    limitUntil !== null &&
    Date.parse(limitUntil) <= Date.parse(event.ts)
  ) {
    limitUntil = null;
  }

  const next: Account = {
    ...current,
    five_hour_utilization: payload.five_hour_utilization,
    seven_day_utilization: payload.seven_day_utilization,
    rate_status: payload.rate_status,
    rate_updated_at: event.ts,
    limit_until: limitUntil,
  };
  if (sameAccount(current, next)) return state;
  return { ...state, accounts: { ...state.accounts, [payload.account_id]: next } };
}
