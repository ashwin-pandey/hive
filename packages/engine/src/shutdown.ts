import type { EngineCtx } from './engine-state';
import { SHUTDOWN_WAIT_MS } from './engine-constants';
import { releaseLock } from './release-lock';

export async function shutdown(ctx: EngineCtx, reason: string): Promise<void> {
  const { state, deps } = ctx;
  state.shuttingDown = true;
  const lives = [...state.live.values()];
  const liveCount = lives.length;

  await Promise.allSettled(lives.map((live) => live.adapter.cancel(live.run, 'shutdown')));

  for (const live of lives) {
    const lines = live.buffer.splice(0);
    if (lines.length === 0) continue;
    try {
      const file = deps.paths.sessionLog(live.runId, live.id);
      const slash = file.lastIndexOf('/');
      if (slash > 0) await deps.fs.mkdir(file.slice(0, slash), { recursive: true });
      await deps.fs.appendFile(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
    } catch (e) {
      deps.log.error('job.error', { job: 'shutdown.flush', session_id: live.id, error: e instanceof Error ? e.message : String(e) });
    }
  }

  await Promise.race([Promise.allSettled([...state.jobs.values()]), state.proc.sleep(SHUTDOWN_WAIT_MS)]);

  await releaseLock(ctx);
  deps.log.info('engine.stop', { reason, live_sessions: liveCount });
}
