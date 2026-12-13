import { describe, expect, it } from 'vitest';
import { budgetCheck } from '../../src/scheduler/budget-check';
import type { BudgetInput } from '../../src/types';

type Row = BudgetInput['sessions'][number];
const s = (role: Row['role'], exit_reason: Row['exit_reason'] = null): Row => ({ role, exit_reason });

describe('budgetCheck', () => {
  it('counts builder and qa sessions, not planner or spawn_failed', () => {
    const sessions = [s('builder'), s('qa'), s('planner'), s('builder', 'spawn_failed')];
    expect(budgetCheck({ session_budget: 25, sessions })).toEqual({ allowed: true, used: 2, remaining: 23 });
  });

  it('disallows when used exceeds the budget and clamps remaining at 0', () => {
    expect(budgetCheck({ session_budget: 2, sessions: [s('builder'), s('qa'), s('builder')] })).toEqual({ allowed: false, used: 3, remaining: 0 });
  });

  it('allows everything when the budget is null', () => {
    expect(budgetCheck({ session_budget: null, sessions: [s('builder')] })).toEqual({ allowed: true, used: 1, remaining: null });
  });

  it('disallows when used equals the budget', () => {
    expect(budgetCheck({ session_budget: 1, sessions: [s('qa', 'exited')] })).toEqual({ allowed: false, used: 1, remaining: 0 });
  });

  it('disallows a zero budget even when nothing is used', () => {
    expect(budgetCheck({ session_budget: 0, sessions: [] })).toEqual({ allowed: false, used: 0, remaining: 0 });
  });
});
