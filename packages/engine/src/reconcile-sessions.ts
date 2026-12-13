import type { RunState, Role, TaskState } from '@orch/core/enums';
import type { EngineCtx } from './engine-state';
import { isAliveAndOurs, reapSession } from './reap-session';

/** The R-number of the reconcile table, for logging. */
export function reconcileNumber(i: { role: Role; taskState: TaskState | null; runState: RunState; alive: boolean }): number {
  if (i.runState === 'done' || i.runState === 'failed' || i.runState === 'cancelled') return 19;
  if (i.role === 'planner') return 16;
  if (i.role === 'builder' && i.taskState === 'building') return i.alive ? 1 : 2;
  if (i.role === 'qa' && i.taskState === 'qa') return 8;
  return 15;
}

/** Startup reconcile step 1: reap every session still starting or running. */
export async function reconcileSessions(ctx: EngineCtx): Promise<void> {
  const { db, log } = ctx.deps;
  for (const s of db.read.listSessions({ states: ['starting', 'running'] })) {
    const task = s.task_id === null ? null : db.read.getTask(s.task_id);
    const run = db.read.getRun(s.run_id);
    const alive = s.pid !== null && (await isAliveAndOurs(ctx, s.pid));
    log.info('reconcile.step', {
      n: reconcileNumber({ role: s.role, taskState: task?.state ?? null, runState: run!.state, alive }),
      task: task?.id ?? null,
      session: s.id,
      action: 'reap',
    });
    await reapSession(ctx, s);
  }
}
