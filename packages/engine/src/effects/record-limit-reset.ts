import type { EffectCtx } from '../effect-types';

/**
 * Effect `record_limit_reset` (TX): parks the account until the reset, sets the task's wait_until
 * and writes a `limit.hit` event. The account keeps the later of its existing limit_until and the new reset.
 */
export function recordLimitReset(ec: EffectCtx): void {
  const limit = ec.params.limit;
  if (limit === undefined) throw new Error('limit params missing');
  const task = ec.task;
  if (task === null) throw new Error('task missing');

  const account = ec.t.getAccount(limit.account_id);
  ec.t.updateAccount(limit.account_id, {
    limit_until: Math.max(account?.limit_until ?? 0, limit.resets_at),
  });
  ec.patch.wait_until = limit.resets_at;
  ec.t.insertEvent({
    run_id: task.run_id,
    task_id: task.id,
    session_id: ec.params.session_id ?? null,
    ts: ec.now,
    kind: 'limit.hit',
    payload: { account_id: limit.account_id, resets_at: limit.resets_at },
  });
}
