import type { EffectCtx } from '../effect-types';

/**
 * Effect `bump_budget_if_budget_pause` (run machine): when the run is paused for `budget`,
 * extends session_budget by config.budget.resume_extension. Otherwise the patch is left unchanged.
 */
export function bumpBudget(ec: EffectCtx): void {
  if (!ec.run || ec.run.pause_reason !== 'budget') return;
  ec.patch.session_budget = (ec.run.session_budget ?? 0) + ec.ctx.deps.config.budget.resume_extension;
}
