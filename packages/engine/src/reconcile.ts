import type { EngineCtx } from './engine-state';
import { acquireLock } from './acquire-lock';
import { reconcileSessions } from './reconcile-sessions';
import { settleEndedStep } from './settle-ended-step';
import { reconcileTasks } from './reconcile-tasks';
import { housekeeping } from './housekeeping';

export interface ReconcileOpts {
  pid: number;
  serviceName: string;
  version: string;
}

export async function reconcile(
  ctx: EngineCtx,
  opts: ReconcileOpts,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { log, config } = ctx.deps;
  const l = await acquireLock(ctx, opts.pid, opts.serviceName);
  if (!l.ok) return { ok: false, message: l.message };

  const steps: Array<[string, (c: EngineCtx) => Promise<void>]> = [
    ['sessions', reconcileSessions],
    ['ended', settleEndedStep],
    ['tasks', reconcileTasks],
    ['housekeeping', housekeeping],
  ];
  for (const [name, fn] of steps) {
    try {
      await fn(ctx);
    } catch (e) {
      log.error('job.error', { job: `reconcile:${name}`, error: e instanceof Error ? e.message : String(e) });
    }
  }

  ctx.state.lastTickMs = null;
  log.info('engine.start', { home: config.home, tick_ms: config.scheduler.tick_interval_ms, version: opts.version });
  return { ok: true };
}
