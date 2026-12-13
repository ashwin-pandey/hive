import type { EngineCtx } from './engine-state';

/**
 * Free session slots: global_max_parallel minus the sessions (all runs) in `starting` or `running`.
 * May be negative; not clamped (engine-spec.md section 6, step 4).
 */
export function freeSlots(ctx: EngineCtx): number {
  const { db } = ctx.deps;
  const max = db.read.getSettings().global_max_parallel;
  const busy = db.read
    .listSessionsForScheduling()
    .filter((s) => s.state === 'starting' || s.state === 'running').length;
  return max - busy;
}
