import type { EffectCtx } from '../effect-types';
import { computeBudget } from '@orch/core/scheduler/compute-budget';

/** Run approval: sets session_budget from the task count and run budget settings, and stamps approved_at. */
export function setSessionBudget(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) throw new Error('run missing');
  const count = ec.t.listTasks(run.id).length;
  const settings = ec.t.getSettings();
  ec.patch.session_budget = computeBudget(count, settings.run_budget_base, settings.run_budget_per_task);
  ec.patch.approved_at = ec.now;
}
