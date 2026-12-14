import type { Account, Profile, Session } from '../api/types';

export interface CapacityRow {
  account: Account;
  open: number;
  cap: number;
  windowLabel: string;
  windowUsed: number | null;
  resetsAt: string | null;
}

/** Sessions that currently hold a slot. */
export function isOpenSession(s: Session): boolean {
  return s.state === 'starting' || s.state === 'running';
}

/** Per-account open sessions, session cap and the busiest usage window. */
export function capacityRows(accounts: Account[], profiles: Profile[], sessions: Session[]): CapacityRow[] {
  const profileAccount = new Map(profiles.map((p) => [p.id, p.account_id]));
  return accounts.map((account) => {
    const mine = profiles.filter((p) => p.account_id === account.id && p.state === 'active');
    const cap = mine.reduce((sum, p) => sum + p.max_parallel, 0);
    const open = sessions.filter((s) => isOpenSession(s) && profileAccount.get(s.profile_id) === account.id).length;
    const five = account.five_hour_utilization;
    const seven = account.seven_day_utilization;
    if (five === null && seven === null) {
      return { account, open, cap, windowLabel: '', windowUsed: null, resetsAt: null };
    }
    const useSeven = seven !== null && (five === null || seven > five);
    return {
      account,
      open,
      cap,
      windowLabel: useSeven ? 'Weekly' : '5-hour window',
      windowUsed: (useSeven ? seven : five) ?? null,
      resetsAt: useSeven ? account.seven_day_resets_at : account.five_hour_resets_at,
    };
  });
}

/** Colour for a utilization bar (0..1). */
export function windowColor(v: number): string {
  if (v >= 0.9) return '#D9522B';
  if (v > 0.55) return '#F2A500';
  return '#2A66F2';
}
