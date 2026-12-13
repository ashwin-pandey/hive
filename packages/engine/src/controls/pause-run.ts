import type { ControlResult } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyLater } from '../apply-later';

/**
 * Pauses a running run (run event `pause`, pause_reason user). Live sessions are not killed:
 * they finish and their outcomes are processed normally.
 */
export async function pauseRun(ctx: EngineCtx, runId: RunId): Promise<ControlResult> {
  const run = ctx.deps.db.read.getRun(runId);
  if (!run) return { ok: false, code: 'not_found', message: `run ${runId} not found` };
  const result = await applyLater(ctx).run(runId, 'pause', { expected_from: run.state });
  if (!result.applied) return { ok: false, code: 'conflict_state', message: `run is ${run.state}; it cannot be paused` };
  return { ok: true };
}
