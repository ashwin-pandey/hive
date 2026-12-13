import type { ControlResult } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import type { ApplyResult } from '../effect-types';
import { makeNestedApply } from '../make-nested-apply';
import { EFFECT_REGISTRY } from '../effects/effect-registry';
import { logTransition } from '../log-transition';
import { runPosts } from '../run-posts';
import { CasFailure } from '../cas-failure';

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Stops processes, waits for the run's jobs, cleans up. Never rejects. */
async function cancelInBackground(ctx: EngineCtx, runId: RunId, post: Array<() => Promise<void>>): Promise<void> {
  try {
    await runPosts(ctx, runId, post, `cancel:${runId}`);
    const pending: Array<Promise<void>> = [];
    for (const [key, job] of ctx.state.jobs) {
      if (key === `merge:${runId}` || key === `final:${runId}` || key.startsWith(`checks:${runId}.`)) pending.push(job);
    }
    await Promise.allSettled(pending);
    try {
      await ctx.deps.git.cleanupRun(runId);
    } catch (err) {
      ctx.deps.log.error('job.error', { job: `cleanup:${runId}`, error: messageOf(err) });
    }
  } catch (err) {
    ctx.deps.log.error('job.error', { job: `cancel:${runId}`, error: messageOf(err) });
  } finally {
    ctx.state.cancelling.delete(runId);
    ctx.kick();
  }
}

/**
 * Cancels a whole run in one transaction and returns; processes are stopped, jobs awaited and
 * the run cleaned up in the background. The run branch and any pushed branch are kept.
 */
export async function cancelRun(ctx: EngineCtx, runId: RunId): Promise<ControlResult> {
  const run = ctx.deps.db.read.getRun(runId);
  if (!run) return { ok: false, code: 'not_found', message: `run ${runId} not found` };

  ctx.state.cancelling.add(runId);
  let r: ApplyResult;
  try {
    r = ctx.deps.db.tx((t) => makeNestedApply(t, ctx, EFFECT_REGISTRY).run(runId, 'cancel', { expected_from: run.state }));
  } catch (e) {
    ctx.state.cancelling.delete(runId);
    if (e instanceof CasFailure) return { ok: false, code: 'conflict_state', message: `run ${runId} changed state; cancel refused` };
    throw e;
  }
  if (!r.applied) {
    ctx.state.cancelling.delete(runId);
    return { ok: false, code: 'conflict_state', message: `run is ${run.state}; it cannot be cancelled` };
  }

  logTransition(ctx, 'run', runId, r, 'cancel');
  void cancelInBackground(ctx, runId, r.post);
  return { ok: true };
}
