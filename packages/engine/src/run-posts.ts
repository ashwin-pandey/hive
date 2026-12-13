import type { RunId } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Awaits POST closures one after another. A closure that throws or rejects is logged and written as an
 * `error` event (code `post_effect`); the remaining closures still run. Never rejects.
 */
export async function runPosts(
  ctx: EngineCtx,
  runId: RunId | null,
  posts: Array<() => Promise<void>>,
  scope: string,
): Promise<void> {
  for (const post of posts) {
    try {
      await post();
    } catch (err) {
      const message = messageOf(err);
      ctx.deps.log.error('job.error', { job: scope, error: message });
      try {
        ctx.deps.db.tx((t) => {
          t.insertEvent({
            run_id: runId,
            task_id: null,
            session_id: null,
            ts: ctx.deps.clock.now(),
            kind: 'error',
            payload: { code: 'post_effect', message, scope },
          });
        });
      } catch (writeErr) {
        ctx.deps.log.error('job.error', { job: scope, error: messageOf(writeErr) });
      }
    }
  }
}
