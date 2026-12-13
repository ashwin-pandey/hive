import type { ControlResult } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyRunWithEvent } from '../apply-run-with-event';

/** Planner marker files that hold the rejected plan; kind-* files are kept. */
const PLAN_MARKER_FILES = ['candidate.json', 'review.json', 'revised.flag'];

/**
 * Rejects the awaiting plan: removes the plan marker files, fires run `reject_plan` (awaiting_approval -> planning)
 * and, when guidance has a non-blank character, stores it in the same transaction. Blank or null guidance keeps run.guidance.
 */
export async function rejectPlan(ctx: EngineCtx, runId: RunId, guidance: string | null): Promise<ControlResult> {
  const run = ctx.deps.db.read.getRun(runId);
  if (!run) return { ok: false, code: 'not_found', message: `run ${runId} not found` };
  if (run.state !== 'awaiting_approval') {
    return { ok: false, code: 'conflict_state', message: `run is ${run.state}, not awaiting_approval` };
  }

  const dir = ctx.deps.paths.planDir(runId);
  for (const f of PLAN_MARKER_FILES) await ctx.deps.fs.rm(`${dir}/${f}`, { force: true });

  const stored = guidance !== null && guidance.trim() !== '' ? guidance : null;
  const result = await applyRunWithEvent(ctx, runId, 'reject_plan', { expected_from: 'awaiting_approval' }, (t) => {
    if (stored !== null) t.updateRun(runId, 'planning', { guidance: stored });
  });
  if (!result.applied) return { ok: false, code: 'conflict_state', message: `run ${runId} changed state; reject refused` };
  ctx.kick();
  return { ok: true };
}
