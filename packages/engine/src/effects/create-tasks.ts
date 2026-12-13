import type { Task, TaskDep, TaskId } from '@orch/core/types';
import type { TaskState } from '@orch/core/enums';
import { computeBudget } from '@orch/core/scheduler/compute-budget';
import type { EffectCtx } from '../effect-types';

/** TX effect `create_tasks`: turns the latest plan into task rows, dependency rows and a plan.approved event. */
export function createTasks(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) throw new Error('no run');
  const plan = ec.t.getLatestPlan(run.id);
  if (!plan) throw new Error('no plan');

  const now = ec.now;
  const rows: Task[] = [];
  const deps: TaskDep[] = [];
  for (const pt of plan.body.tasks) {
    const taskId = `${run.id}.t${pt.n}` as TaskId;
    const state: TaskState = pt.deps.length === 0 ? 'ready' : 'blocked';
    rows.push({
      id: taskId,
      run_id: run.id,
      n: pt.n,
      title: pt.title,
      phase: pt.phase,
      description: pt.description,
      contract_json: JSON.stringify(pt.contract),
      state,
      wait_reason: null,
      wait_until: null,
      needs_reason: null,
      attempt: 0,
      infra_attempt: 0,
      conflict_rounds: 0,
      format_retries: 0,
      last_failure: null,
      guidance: null,
      branch: null,
      base_sha: null,
      merged_sha: null,
      created_at: now,
      updated_at: now,
    });
    for (const dep of pt.deps) {
      deps.push({ task_id: taskId, depends_on: `${run.id}.t${dep}` as TaskId });
    }
  }
  ec.t.insertTasks(rows);
  ec.t.insertTaskDeps(deps);

  const settings = ec.t.getSettings();
  const taskCount = plan.body.tasks.length;
  ec.t.insertEvent({
    run_id: run.id,
    task_id: null,
    session_id: null,
    ts: now,
    kind: 'plan.approved',
    payload: {
      plan_id: plan.id,
      version: plan.version,
      task_count: taskCount,
      session_budget: computeBudget(taskCount, settings.run_budget_base, settings.run_budget_per_task),
    },
  });
}
