import type { EngineCtx } from './engine-state';
import { startJob } from './start-job';
import { runChecksJob } from './run-checks-job';
import { runMergeJob } from './run-merge-job';
import { runFinalCheckJob } from './run-final-check-job';

/** Tick step 7: starts the background jobs that the current run and task states require. Skips cancelling runs. */
export function jobsStep(ctx: EngineCtx): void {
  const { db, clock } = ctx.deps;

  // (a) checks jobs for tasks in `checking` of running, paused and finishing runs.
  const activeRuns = db.read.listRuns(['running', 'paused', 'finishing']).filter((r) => !ctx.state.cancelling.has(r.id));
  for (const run of activeRuns) {
    for (const task of db.read.listTasks(run.id)) {
      if (task.state !== 'checking') continue;
      startJob(ctx, 'checks:' + task.id, () => runChecksJob(ctx, task.id));
    }
  }

  // (b) merge jobs for running runs with a merging task, unless the run's merge key is on hold.
  for (const run of db.read.listRuns(['running'])) {
    if (ctx.state.cancelling.has(run.id)) continue;
    const hasMerging = db.read.listTasks(run.id).some((t) => t.state === 'merging');
    if (!hasMerging) continue;
    if ((ctx.state.mergeHold.get(run.id) ?? 0) > clock.mono()) continue;
    startJob(ctx, 'merge:' + run.id, () => runMergeJob(ctx, run.id));
  }

  // (c) final-check jobs for finishing runs.
  for (const run of db.read.listRuns(['finishing'])) {
    if (ctx.state.cancelling.has(run.id)) continue;
    startJob(ctx, 'final:' + run.id, () => runFinalCheckJob(ctx, run.id));
  }
}
