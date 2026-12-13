import type { ControlResult } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { createPullRequest } from '../create-pull-request';

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Opens (or finds) the pull request of a finished run, so the owner can do it later when the
 * automatic attempts failed. Allowed in `done` and `finishing`. A run that already has `pr_url`
 * returns it without any git call. Never rejects.
 */
export async function openPullRequest(ctx: EngineCtx, runId: RunId): Promise<ControlResult & { url?: string }> {
  const run = ctx.deps.db.read.getRun(runId);
  if (!run) return { ok: false, code: 'not_found', message: `run ${runId} not found` };
  if (run.state !== 'done' && run.state !== 'finishing') {
    return { ok: false, code: 'conflict_state', message: `run is ${run.state}; its pull request cannot be opened` };
  }
  if (run.pr_url) return { ok: true, url: run.pr_url };

  try {
    const { url } = await createPullRequest(ctx, run);
    return url ? { ok: true, url } : { ok: true };
  } catch (err) {
    return { ok: false, code: 'git_error', message: messageOf(err) };
  }
}
