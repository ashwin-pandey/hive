import { applyLater } from './apply-later';
import type { EngineCtx } from './engine-state';

const TERMINAL_TASK_STATES: ReadonlySet<string> = new Set(['merged', 'skipped', 'cancelled']);

/**
 * Tick step 9: completes each running run (not cancelling) whose tasks are all terminal and that has
 * no live or starting/running session and no merge, final-check or checks job still in flight.
 */
export async function completionStep(ctx: EngineCtx): Promise<void> {
  const { read } = ctx.deps.db;
  const { state } = ctx;
  for (const run of read.listRuns(['running'])) {
    if (state.cancelling.has(run.id)) continue;

    const tasks = read.listTasks(run.id);
    if (tasks.length === 0) continue;
    if (!tasks.every((t) => TERMINAL_TASK_STATES.has(t.state))) continue;

    if (read.listSessions({ run_id: run.id, states: ['starting', 'running'] }).length > 0) continue;
    if (Array.from(state.live.values()).some((l) => l.runId === run.id)) continue;

    const jobKeys = [`merge:${run.id}`, `final:${run.id}`, ...tasks.map((t) => `checks:${t.id}`)];
    if (jobKeys.some((k) => state.jobs.has(k))) continue;

    await applyLater(ctx).run(run.id, 'all_tasks_terminal', { expected_from: 'running' });
  }
}
