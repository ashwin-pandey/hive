import type { GuardFacts, Tx } from '@orch/core/ports';
import type { Run, Task } from '@orch/core/types';
import type { EffectParams } from './effect-types';

/**
 * Computes the GuardFacts that selectTransition needs, from the rows visible inside `t`.
 * Counters come from the task, run facts from the run; the caller supplies can_dispatch and plan_valid in params.
 */
export function buildGuardFacts(
  t: Tx,
  input: { task: Task | null; run: Run | null; params: EffectParams },
): GuardFacts {
  const { task, run, params } = input;

  const depsSatisfied = (): boolean => {
    if (task === null) return true;
    return t.listTaskDeps(task.run_id)
      .filter((d) => d.task_id === task.id)
      .every((d) => {
        const target = t.getTask(d.depends_on);
        return target !== null && (target.state === 'merged' || target.state === 'skipped');
      });
  };

  const plannerSessions = run === null ? 0 : t.listSessions({ run_id: run.id, role: 'planner' })
    .filter((s) => s.exit_reason !== 'reaped').length;

  const reapedSessions = task === null ? 0 : t.listSessions({ task_id: task.id })
    .filter((s) => s.exit_reason === 'reaped').length;

  const hasMergedTask = run === null ? false : t.listTasks(run.id).some((x) => x.state === 'merged');

  return {
    attempt: task === null ? 0 : task.attempt,
    infra_attempt: task === null ? 0 : task.infra_attempt,
    conflict_rounds: task === null ? 0 : task.conflict_rounds,
    format_retries: task === null ? 0 : task.format_retries,
    fix_rounds: run === null ? 0 : run.fix_rounds,
    deps_satisfied: depsSatisfied(),
    can_dispatch: params.can_dispatch ?? false,
    plan_valid: params.plan_valid ?? false,
    planner_sessions: plannerSessions,
    reaped_sessions: reapedSessions,
    pause_on_limit: t.getSettings().pause_run_on_limit,
    has_merged_task: hasMergedTask,
    pause_reason: run === null ? null : run.pause_reason,
  };
}
