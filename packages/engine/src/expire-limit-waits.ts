import type { RunState } from '@orch/core/enums';
import type { EpochMs } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

const WAIT_RUN_STATES: RunState[] = ['planning', 'awaiting_approval', 'running', 'paused', 'finishing'];

/**
 * Tick step 2: clears every limit wait whose `wait_until` has passed.
 * One transaction; each cleared task gets one `task.wait_changed` event. Other wait reasons and future waits are untouched.
 */
export function expireLimitWaits(ctx: EngineCtx, now: EpochMs): void {
  ctx.deps.db.tx((t) => {
    for (const run of t.listRuns(WAIT_RUN_STATES)) {
      for (const task of t.listTasks(run.id)) {
        if (task.wait_reason !== 'limit' || task.wait_until === null || task.wait_until > now) continue;
        const cleared = t.updateTask(task.id, task.state, { wait_reason: null, wait_until: null, updated_at: now });
        if (!cleared) continue;
        t.insertEvent({
          run_id: run.id,
          task_id: task.id,
          session_id: null,
          ts: now,
          kind: 'task.wait_changed',
          payload: { wait_reason: null, wait_until: null },
        });
      }
    }
  });
}
