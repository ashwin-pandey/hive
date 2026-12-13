import type { EngineCtx } from './engine-state';

/**
 * Starts a background job under `key` unless a job with that key is already in `ctx.state.jobs`.
 * The returned promise never rejects: a throw is logged and written as an `error` event (scope = key).
 * The key is removed and `ctx.kick()` is called when the job settles.
 */
export function startJob(ctx: EngineCtx, key: string, fn: () => Promise<void>): void {
  if (ctx.state.jobs.has(key)) return;
  const p: Promise<void> = (async () => {
    try {
      // fn runs synchronously; a synchronous throw becomes a rejected promise so that the `await` below
      // yields before the catch/finally blocks run, and `jobs.set` below always happens first.
      let work: Promise<void>;
      try {
        work = fn();
      } catch (err) {
        work = Promise.reject(err);
      }
      await work;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      ctx.deps.log.error('job.error', { job: key, error: message });
      ctx.deps.db.tx((t) => {
        t.insertEvent({
          run_id: null,
          task_id: null,
          session_id: null,
          ts: ctx.deps.clock.now(),
          kind: 'error',
          payload: { code: 'job_error', message, scope: key },
        });
      });
    } finally {
      ctx.state.jobs.delete(key);
      ctx.kick();
    }
  })();
  ctx.state.jobs.set(key, p);
}
