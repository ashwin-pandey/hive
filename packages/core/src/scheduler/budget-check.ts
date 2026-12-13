import type { BudgetInput, BudgetResult } from '../types';

/**
 * Counts a run's used sessions (builder and qa, excluding spawn failures) and
 * reports whether budget remains. The caller passes only the run's sessions.
 * Pure: no side effects, no errors thrown.
 */
export function budgetCheck(input: BudgetInput): BudgetResult {
  const used = input.sessions.filter(
    (s) => (s.role === 'builder' || s.role === 'qa') && s.exit_reason !== 'spawn_failed',
  ).length;

  if (input.session_budget === null) {
    return { allowed: true, used, remaining: null };
  }

  return {
    allowed: used < input.session_budget,
    used,
    remaining: Math.max(0, input.session_budget - used),
  };
}
