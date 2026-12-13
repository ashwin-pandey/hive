import type { MemoryNote, RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';

/** All valid memory notes of the run, in file order. Delegates to MemoryOps.listNotes. */
export async function listMemoryNotes(ctx: EngineCtx, runId: RunId): Promise<MemoryNote[]> {
  return ctx.deps.memory.listNotes(runId);
}
