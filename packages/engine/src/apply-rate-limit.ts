// Bare '@orch/core' has no exports entry, so the engine imports core modules by subpath (see engine-state.ts).
import type { RateLimitEvent } from '@orch/core/ports';
import type { AccountId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

/**
 * Stores the latest provider utilization on the account (engine-spec.md section 11.2).
 * One short transaction. Writes `usage.updated` and an info log line only when a utilization or status value changed.
 * Never touches tasks, runs or sessions.
 */
export function applyRateLimit(ctx: EngineCtx, accountId: AccountId, e: RateLimitEvent): void {
  const { db, clock, log } = ctx.deps;
  const changed = db.tx((t) => {
    const acc = t.getAccount(accountId);
    if (!acc) return null;
    const now = clock.now();

    const patch: Partial<typeof acc> = {
      rate_status: e.status,
      rate_updated_at: now,
    };
    if (e.five_hour !== null) {
      patch.five_hour_utilization = e.five_hour.utilization;
      patch.five_hour_resets_at = e.five_hour.resets_at;
    }
    if (e.seven_day !== null) {
      patch.seven_day_utilization = e.seven_day.utilization;
      patch.seven_day_resets_at = e.seven_day.resets_at;
    }

    const differs =
      (patch.five_hour_utilization !== undefined && patch.five_hour_utilization !== acc.five_hour_utilization) ||
      (patch.five_hour_resets_at !== undefined && patch.five_hour_resets_at !== acc.five_hour_resets_at) ||
      (patch.seven_day_utilization !== undefined && patch.seven_day_utilization !== acc.seven_day_utilization) ||
      (patch.seven_day_resets_at !== undefined && patch.seven_day_resets_at !== acc.seven_day_resets_at) ||
      patch.rate_status !== acc.rate_status;

    t.updateAccount(accountId, patch);

    if (!differs) return null;

    const five_hour_utilization = patch.five_hour_utilization ?? acc.five_hour_utilization;
    const seven_day_utilization = patch.seven_day_utilization ?? acc.seven_day_utilization;
    const rate_status = patch.rate_status ?? null;
    t.insertEvent({
      run_id: null,
      task_id: null,
      session_id: null,
      ts: now,
      kind: 'usage.updated',
      payload: { account_id: accountId, five_hour_utilization, seven_day_utilization, rate_status },
    });
    return { five_hour: five_hour_utilization, seven_day: seven_day_utilization, status: rate_status };
  });

  if (changed) {
    log.info('usage.updated', { account: accountId, five_hour: changed.five_hour, seven_day: changed.seven_day, status: changed.status });
  }
}
