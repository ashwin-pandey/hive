import type { Caps, GuardFacts } from './ports';

/** Evaluates one named transition guard. `null` means no guard (always true). Pure: no I/O, no clock. */
export function evalGuard(guard: string | null, f: GuardFacts, caps: Caps): boolean {
  if (guard === null) return true;
  switch (guard) {
    case 'deps_satisfied':
      return f.deps_satisfied;
    case 'can_dispatch':
      return f.can_dispatch;
    case 'quality_attempts_left':
      return f.attempt + 1 < caps.quality_attempts;
    case 'infra_attempts_left':
      return f.infra_attempt + 1 < caps.infra_attempts;
    case 'conflict_rounds_left':
      return f.conflict_rounds < caps.conflict_rounds;
    case 'format_retry_available':
      return f.format_retries < caps.format_retries;
    case 'plan_valid':
      return f.plan_valid;
    case 'plan_attempts_left':
      return f.planner_sessions < caps.planner_attempts;
    case 'pause_on_limit_enabled':
      return f.pause_on_limit;
    case 'has_merged_task':
      return f.has_merged_task;
    case 'paused_for_final_check':
      return f.pause_reason === 'final_check_failed';
    case 'fix_rounds_left':
      return f.fix_rounds < caps.fix_rounds;
    case 'reaps_free_left':
      return f.reaped_sessions <= caps.reap_free;
    default:
      throw new Error(`unknown guard: ${guard}`);
  }
}
