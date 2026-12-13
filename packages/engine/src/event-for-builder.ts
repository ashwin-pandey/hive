import type { AccountId, EpochMs, ResultFile, Session } from '@orch/core/types';
import type { EffectParams } from './effect-types';
import type { SessionEnd } from './session-end-file';
import { formatCause } from './format-cause';
import type { FormatCause } from './format-cause';

export interface BuilderEventInput {
  session: Session;
  end: SessionEnd;
  result: ResultFile | null;
  maxTurns: number;
  now: EpochMs;
  account_id: AccountId;
}

const FIVE_HOURS_MS = 18000000;

/** Task event and parameters for an ended builder session (pure). */
export function eventForBuilder(a: BuilderEventInput): { event: string; params: EffectParams } {
  const { session, end, result, maxTurns, now, account_id } = a;

  switch (session.outcome) {
    case 'done': {
      if (result !== null) {
        if (session.result_status === 'done') {
          return { event: 'build_done', params: { notes: result.notes_for_memory } };
        }
        if (session.result_status === 'blocked') {
          return { event: 'result_blocked', params: { question: [result.summary, ...result.open_questions].join('\n') } };
        }
        if (session.result_status === 'needs_input') {
          return { event: 'result_needs_input', params: { question: [result.summary, ...result.open_questions].join('\n') } };
        }
      }
      // Result file lost (or unknown result_status): treated as incomplete.
      return incomplete(session, end, maxTurns);
    }
    case 'incomplete':
      return incomplete(session, end, maxTurns);
    case 'failed':
      return { event: 'build_failed', params: { failure_text: 'Provider error: ' + (end.result_text ?? '').slice(0, 300) } };
    case 'crashed':
      return {
        event: 'build_crashed',
        params: {
          failure_text: 'Session ended abnormally (' + session.exit_reason + '). stderr: ' + end.stderr_tail.slice(-800),
        },
      };
    case 'permission_blocked':
      return { event: 'build_permission_blocked', params: { denials: end.denials } };
    case 'limit_hit':
      return {
        event: 'build_limit',
        params: { limit: end.limit ?? { resets_at: now + FIVE_HOURS_MS, account_id } },
      };
    default:
      return incomplete(session, end, maxTurns);
  }
}

function incomplete(session: Session, end: SessionEnd, maxTurns: number): { event: string; params: EffectParams } {
  let cause: FormatCause;
  if (end.subtype === 'error_max_turns') {
    cause = { type: 'max_turns', maxTurns };
  } else if (end.file_state === 'invalid') {
    cause = { type: 'invalid', errors: end.file_errors };
  } else {
    cause = { type: 'missing' };
  }
  const text = formatCause('result', cause);
  return { event: 'build_incomplete', params: { format_cause: text, failure_text: text } };
}
