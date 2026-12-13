import type { EpochMs, ReadyOutput } from '@orch/core/types';
import { readyTasks } from '@orch/core/scheduler/ready-tasks';
import type { EngineCtx } from './engine-state';
import { readyInput } from './ready-input';
import { applyLater } from './apply-later';

/**
 * Tick step 5: promotes every blocked task whose dependencies are met (one `deps_met` event each).
 * Dispatch is not done here; the returned output is the scheduler's result, unchanged.
 */
export async function promoteStep(ctx: EngineCtx, now: EpochMs): Promise<ReadyOutput> {
  const r = readyTasks(readyInput(ctx, now));
  const later = applyLater(ctx);
  for (const id of r.promote) {
    await later.task(id, 'deps_met', { expected_from: 'blocked' });
  }
  return r;
}
