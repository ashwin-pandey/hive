import type { ReadyInput, ReadyInputTask, EpochMs } from '@orch/core/types';
import type { EngineCtx } from './engine-state';

/**
 * Builds the scheduler input for tick step 5: the tasks and dependencies of every running run,
 * the live (starting or running) sessions, and `now`. Runs are ordered by created_at, tasks by n.
 */
export function readyInput(ctx: EngineCtx, now: EpochMs): ReadyInput {
  const { read } = ctx.deps.db;
  const tasks: ReadyInputTask[] = [];
  const deps: ReadyInput['deps'] = [];

  for (const run of read.listRuns(['running'])) {
    for (const task of read.listTasks(run.id)) {
      tasks.push({
        id: task.id,
        run_id: run.id,
        run_state: run.state,
        run_created_at: run.created_at,
        n: task.n,
        state: task.state,
        wait_until: task.wait_until,
      });
    }
    deps.push(...read.listTaskDeps(run.id));
  }

  const sessions = read
    .listSessions({ states: ['starting', 'running'] })
    .map((s) => ({ task_id: s.task_id, state: s.state }));

  return { tasks, deps, sessions, now };
}
