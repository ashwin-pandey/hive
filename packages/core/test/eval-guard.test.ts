import { describe, expect, it } from 'vitest';
import { evalGuard } from '../src/eval-guard';
import type { Caps, GuardFacts } from '../src/ports';

const caps: Caps = { quality_attempts: 3, infra_attempts: 3, conflict_rounds: 2, format_retries: 1, fix_rounds: 2, planner_attempts: 3, reap_free: 5 };
const facts = (over: Partial<GuardFacts> = {}): GuardFacts => ({
  attempt: 0, infra_attempt: 0, conflict_rounds: 0, format_retries: 0, fix_rounds: 0,
  deps_satisfied: false, can_dispatch: false, plan_valid: false, planner_sessions: 0, reaped_sessions: 0,
  pause_on_limit: false, has_merged_task: false, pause_reason: null, ...over,
});

describe('evalGuard', () => {
  it('null guard is always true', () => {
    expect(evalGuard(null, facts(), caps)).toBe(true);
  });

  it('boolean guards copy their fact', () => {
    expect(evalGuard('deps_satisfied', facts({ deps_satisfied: true }), caps)).toBe(true);
    expect(evalGuard('deps_satisfied', facts(), caps)).toBe(false);
    expect(evalGuard('can_dispatch', facts({ can_dispatch: true }), caps)).toBe(true);
    expect(evalGuard('can_dispatch', facts(), caps)).toBe(false);
    expect(evalGuard('plan_valid', facts({ plan_valid: true }), caps)).toBe(true);
    expect(evalGuard('pause_on_limit_enabled', facts({ pause_on_limit: true }), caps)).toBe(true);
    expect(evalGuard('pause_on_limit_enabled', facts(), caps)).toBe(false);
    expect(evalGuard('has_merged_task', facts({ has_merged_task: true }), caps)).toBe(true);
    expect(evalGuard('has_merged_task', facts(), caps)).toBe(false);
  });

  it('quality_attempts_left is attempt + 1 < cap', () => {
    expect(evalGuard('quality_attempts_left', facts({ attempt: 1 }), caps)).toBe(true);
    expect(evalGuard('quality_attempts_left', facts({ attempt: 2 }), caps)).toBe(false);
  });

  it('infra_attempts_left is infra_attempt + 1 < cap', () => {
    expect(evalGuard('infra_attempts_left', facts({ infra_attempt: 1 }), caps)).toBe(true);
    expect(evalGuard('infra_attempts_left', facts({ infra_attempt: 2 }), caps)).toBe(false);
  });

  it('conflict_rounds_left is conflict_rounds < cap', () => {
    expect(evalGuard('conflict_rounds_left', facts({ conflict_rounds: 1 }), caps)).toBe(true);
    expect(evalGuard('conflict_rounds_left', facts({ conflict_rounds: 2 }), caps)).toBe(false);
  });

  it('format_retry_available is format_retries < cap', () => {
    expect(evalGuard('format_retry_available', facts({ format_retries: 0 }), caps)).toBe(true);
    expect(evalGuard('format_retry_available', facts({ format_retries: 1 }), caps)).toBe(false);
  });

  it('plan_attempts_left is planner_sessions < cap', () => {
    expect(evalGuard('plan_attempts_left', facts({ planner_sessions: 2 }), caps)).toBe(true);
    expect(evalGuard('plan_attempts_left', facts({ planner_sessions: 3 }), caps)).toBe(false);
  });

  it('fix_rounds_left is fix_rounds < cap', () => {
    expect(evalGuard('fix_rounds_left', facts({ fix_rounds: 1 }), caps)).toBe(true);
    expect(evalGuard('fix_rounds_left', facts({ fix_rounds: 2 }), caps)).toBe(false);
  });

  it('reaps_free_left is reaped_sessions <= reap_free', () => {
    expect(evalGuard('reaps_free_left', facts({ reaped_sessions: 5 }), caps)).toBe(true);
    expect(evalGuard('reaps_free_left', facts({ reaped_sessions: 6 }), caps)).toBe(false);
  });

  it('paused_for_final_check is pause_reason === final_check_failed', () => {
    expect(evalGuard('paused_for_final_check', facts({ pause_reason: 'final_check_failed' }), caps)).toBe(true);
    expect(evalGuard('paused_for_final_check', facts({ pause_reason: 'budget' }), caps)).toBe(false);
    expect(evalGuard('paused_for_final_check', facts(), caps)).toBe(false);
  });

  it('throws for an unknown guard name', () => {
    expect(() => evalGuard('no_such_guard', facts(), caps)).toThrow('unknown guard: no_such_guard');
  });
});
