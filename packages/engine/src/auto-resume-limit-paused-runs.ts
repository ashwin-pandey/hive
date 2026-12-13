import type { EpochMs } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { applyLater } from './apply-later';

/**
 * Tick step 2 (after expireLimitWaits): resumes every run paused for `limit` that has no task still waiting for a limit.
 * Runs paused for another reason are never touched. `_now` is unused: expiry happens in expireLimitWaits.
 */
export async function autoResumeLimitPausedRuns(ctx: EngineCtx, _now: EpochMs): Promise<void> {
  const { db } = ctx.deps;
  const runs = db.read.listRuns(['paused']).filter((run) => run.pause_reason === 'limit');
  for (const run of runs) {
    const stillWaiting = db.read.listTasks(run.id).some((task) => task.wait_reason === 'limit');
    if (stillWaiting) continue;
    await applyLater(ctx).run(run.id, 'resume', { expected_from: 'paused' });
  }
}
