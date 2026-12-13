import type { EngineCtx } from './engine-state';
import { dispatchPlannerSession } from './dispatch-planner-session';

/** Tick step 4: starts planner work for planning runs while slots remain. Returns the unused slots. */
export async function planningStep(ctx: EngineCtx, slots: number): Promise<number> {
  let remaining = slots;
  const runs = ctx.deps.db.read.listRuns(['planning']);
  for (const run of runs) {
    if (remaining <= 0) break;
    if (await dispatchPlannerSession(ctx, run)) remaining--;
  }
  return remaining;
}
