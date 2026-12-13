import type { EpochMs } from '@orch/core/types';
import { budgetCheck } from '@orch/core/scheduler/budget-check';
import type { EngineCtx } from './engine-state';
import { applyRunWithEvent } from './apply-run-with-event';

/**
 * Tick step 8: pauses each running run whose session budget is used up while work still waits
 * (a ready task, or a qa task without a live session). The budget.exhausted event is written in the
 * same transaction as the run event.
 */
export async function budgetStep(ctx: EngineCtx, now: EpochMs): Promise<void> {
  const { read } = ctx.deps.db;
  for (const run of read.listRuns(['running'])) {
    const sessions = read
      .listSessions({ run_id: run.id })
      .filter((s) => s.role === 'builder' || s.role === 'qa');
    const b = budgetCheck({ session_budget: run.session_budget, sessions });
    if (b.allowed) continue;

    const tasks = read.listTasks(run.id);
    const hasReady = tasks.some((t) => t.state === 'ready');
    const hasQaWaiting = tasks.some(
      (t) => t.state === 'qa' && !Array.from(ctx.state.live.values()).some((l) => l.taskId === t.id),
    );
    if (!hasReady && !hasQaWaiting) continue;

    const r = await applyRunWithEvent(ctx, run.id, 'budget_exhausted', { expected_from: 'running' }, (t) => {
      t.insertEvent({
        run_id: run.id,
        task_id: null,
        session_id: null,
        ts: now,
        kind: 'budget.exhausted',
        payload: { session_budget: run.session_budget, used: b.used },
      });
    });
    if (r.applied) {
      ctx.deps.log.warn('budget.exhausted', { run: run.id, used: b.used, budget: run.session_budget });
    }
  }
}
