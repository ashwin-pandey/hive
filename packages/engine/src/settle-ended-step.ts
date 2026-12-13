import type { EngineCtx } from './engine-state';
import { processEnded } from './process-ended';

/** Tick step 3: applies the task event of every ended session, in listing order. */
export async function settleEndedStep(ctx: EngineCtx): Promise<void> {
  const ended = ctx.deps.db.read.listSessions({ states: ['ended'] });
  for (const session of ended) {
    await processEnded(ctx, session.id);
  }
}
