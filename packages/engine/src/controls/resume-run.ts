import type { ControlResult } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyLater } from '../apply-later';

/**
 * Resumes a paused run (run event `resume`). The transition sets the destination by pause_reason:
 * budget adds to the budget and goes to running, final_check_failed goes to finishing, user and limit go to running.
 */
export async function resumeRun(ctx: EngineCtx, runId: RunId): Promise<ControlResult> {
  const run = ctx.deps.db.read.getRun(runId);
  if (!run) return { ok: false, code: 'not_found', message: `run ${runId} not found` };
  const result = await applyLater(ctx).run(runId, 'resume', { expected_from: run.state });
  if (!result.applied) return { ok: false, code: 'conflict_state', message: `run is ${run.state}; it cannot be resumed` };
  ctx.kick();
  return { ok: true };
}
