import type { ClassifyInput, ClassifyResult } from '@orch/core/ports';
import { resolveLimitResetsAt } from './resolve-limit-resets-at';

/**
 * Session outcome from the process facts (adapter-spec.md). Pure: `now` is an input, nothing is read from the clock.
 * Rules are evaluated in order; the first match decides. Port of reference/claude-reference.mjs classifyOutcome.
 */
export function classifyOutcome(input: ClassifyInput): ClassifyResult {
  const none = { result_status: null, verdict: null, limit: null } as const;
  if (input.spawn_failed) return { ...none, outcome: 'crashed', exit_reason: 'spawn_failed', rule: 'R0a' };
  switch (input.cancel_reason) {
    case 'timeout': return { ...none, outcome: 'crashed', exit_reason: 'timeout', rule: 'R0b' };
    case 'cancel': return { ...none, outcome: 'crashed', exit_reason: 'killed_cancel', rule: 'R0c' };
    case 'skip': return { ...none, outcome: 'crashed', exit_reason: 'killed_skip', rule: 'R0c' };
    case 'run_cancel': return { ...none, outcome: 'crashed', exit_reason: 'killed_run_cancel', rule: 'R0c' };
    case 'shutdown':
    case 'reap': return { ...none, outcome: 'crashed', exit_reason: 'reaped', rule: 'R0d' };
    default: break;
  }

  const s = input.summary;
  const r = s.result;
  const f = input.file;
  const fileValid = f.state === 'valid';
  const exit_reason = input.signal !== null ? 'signal' : 'exited';
  const msg = r !== null && r.is_error ? input.limit_message : null;

  // R1: limit hit
  if (s.worst_rate_status === 'rejected' || msg !== null) {
    const resets_at = resolveLimitResetsAt({ summary: s, limitMessage: msg, now: input.now });
    return { ...none, outcome: 'limit_hit', exit_reason, limit: { resets_at }, rule: 'R1' };
  }

  // R2: permission blocked, unless a done file exists
  const doneFile = fileValid && (input.role === 'qa' ? f.verdict !== null : input.role === 'planner' ? true : f.result_status === 'done');
  if (s.denials.length > 0 && !doneFile) return { ...none, outcome: 'permission_blocked', exit_reason, rule: 'R2' };

  // R3: crash
  if (!fileValid && (input.signal !== null || (input.exit_code !== 0 && r === null))) {
    return { ...none, outcome: 'crashed', exit_reason, rule: 'R3' };
  }

  // R4: max turns
  if (r !== null && r.subtype === 'error_max_turns') return { ...none, outcome: 'incomplete', exit_reason, rule: 'R4' };

  // R5: provider error
  if (r !== null && r.is_error === true) return { ...none, outcome: 'failed', exit_reason, rule: 'R5' };

  // R6: no valid file
  if (!fileValid) return { ...none, outcome: 'incomplete', exit_reason, rule: 'R6' };

  // R7: done
  return {
    outcome: 'done',
    exit_reason,
    result_status: input.role === 'builder' ? f.result_status : null,
    verdict: input.role === 'qa' ? f.verdict : null,
    limit: null,
    rule: 'R7',
  };
}
