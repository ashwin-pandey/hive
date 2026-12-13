import { describe, expect, it } from 'vitest';
import { selectTransition } from '../src/select-transition';
import type { Caps, GuardFacts, Machine } from '../src/ports';

const caps: Caps = { quality_attempts: 3, infra_attempts: 3, conflict_rounds: 2, format_retries: 1, fix_rounds: 2, planner_attempts: 3, reap_free: 5 };
const facts = (over: Partial<GuardFacts> = {}): GuardFacts => ({
  attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, fix_rounds: 0,
  deps_satisfied: false, can_dispatch: false, plan_valid: false, planner_sessions: 0, reaped_sessions: 0,
  pause_on_limit: false, has_merged_task: false, pause_reason: null, ...over,
});
const t = (from: string, event: string, to: string, guard: string | null): Machine['transitions'][number] =>
  ({ from, event, to, guard, effects: [], increments: [] });
const machine: Machine = {
  states: ['a', 'b', 'c', 'd'], initial: ['a'], terminal: ['d'], events: ['go', 'other'],
  transitions: [
    t('a', 'other', 'd', null),
    t('a', 'go', 'b', 'quality_attempts_left'),
    t('a', 'go', 'c', 'infra_attempts_left'),
    t('a', 'go', 'd', null),
  ],
};

describe('selectTransition', () => {
  it('returns the first transition in file order whose guard is true', () => {
    expect(selectTransition(machine, 'a', 'go', facts(), caps)?.to).toBe('b');
  });

  it('skips a false guard and takes the next true one', () => {
    expect(selectTransition(machine, 'a', 'go', facts({ attempt: 2 }), caps)?.to).toBe('c');
  });

  it('falls back to the null-guard entry', () => {
    expect(selectTransition(machine, 'a', 'go', facts({ attempt: 2, infra_attempt: 2 }), caps)?.to).toBe('d');
  });

  it('only considers entries with the same from and event', () => {
    expect(selectTransition(machine, 'a', 'other', facts(), caps)?.to).toBe('d');
  });

  it('returns null when no entry matches from and event', () => {
    expect(selectTransition(machine, 'b', 'go', facts(), caps)).toBeNull();
    expect(selectTransition(machine, 'a', 'nope', facts(), caps)).toBeNull();
  });

  it('returns null when every guard is false and there is no fallback', () => {
    const m: Machine = { ...machine, transitions: [t('a', 'go', 'b', 'can_dispatch')] };
    expect(selectTransition(m, 'a', 'go', facts(), caps)).toBeNull();
  });

  it('throws for an unknown guard name that is reached', () => {
    const m: Machine = { ...machine, transitions: [t('a', 'go', 'b', 'bogus')] };
    expect(() => selectTransition(m, 'a', 'go', facts(), caps)).toThrow('unknown guard: bogus');
  });

  it('returns the transition object itself (effects and increments intact)', () => {
    const m: Machine = { ...machine, transitions: [{ from: 'a', event: 'go', to: 'b', guard: null, effects: ['x'], increments: ['attempt'] }] };
    expect(selectTransition(m, 'a', 'go', facts(), caps)).toEqual({ from: 'a', event: 'go', to: 'b', guard: null, effects: ['x'], increments: ['attempt'] });
  });
});
