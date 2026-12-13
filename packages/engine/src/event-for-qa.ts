import type { AccountId, EpochMs, FindingInput, QaVerdict, Session } from '@orch/core/types';
import type { EffectParams } from './effect-types';
import type { SessionEnd } from './session-end-file';
import { formatCause } from './format-cause';
import type { FormatCause } from './format-cause';

export interface QaEventInput {
  session: Session;
  end: SessionEnd;
  verdict: QaVerdict | null;
  classified: { outcome: 'pass' | 'fail'; reasons: string[] } | null;
  gate: { ok: boolean; path: string | null };
  maxTurns: number;
  now: EpochMs;
  account_id: AccountId;
}

const LIMIT_FALLBACK_MS = 18000000;

/** Cause of a rejected verdict file, chosen the same way as for the builder. */
function verdictCause(a: QaEventInput): FormatCause {
  if (a.end.subtype === 'error_max_turns') return { type: 'max_turns', maxTurns: a.maxTurns };
  if (a.end.file_state === 'invalid') return { type: 'invalid', errors: a.end.file_errors };
  return { type: 'missing' };
}

/** Maps the outcome of an ended QA session to the task event and its parameters (pure). */
export function eventForQa(a: QaEventInput): { event: string; params: EffectParams } {
  const { session, verdict, classified, gate, end } = a;

  if (session.outcome === 'done' && verdict !== null && classified !== null) {
    if (!gate.ok) {
      const finding: FindingInput = {
        severity: 'high',
        file: gate.path,
        line: null,
        reason: 'QA changed a file outside the allowed test globs',
      };
      return { event: 'qa_fail', params: { findings: [finding], verdict_summary: verdict.summary } };
    }
    if (classified.outcome === 'pass') {
      return { event: 'qa_pass', params: { findings: verdict.findings, verdict_summary: verdict.summary } };
    }
    return { event: 'qa_fail', params: { findings: verdict.findings, verdict_summary: verdict.summary } };
  }

  switch (session.outcome) {
    case 'failed':
      return { event: 'qa_failed', params: {} };
    case 'crashed':
      return { event: 'qa_crashed', params: {} };
    case 'limit_hit':
      return {
        event: 'qa_limit',
        params: { limit: a.end.limit ?? { resets_at: a.now + LIMIT_FALLBACK_MS, account_id: a.account_id } },
      };
    case 'permission_blocked':
      return { event: 'qa_permission_blocked', params: { denials: a.end.denials } };
    default: {
      // incomplete, and done without a verdict or without a classification
      const text = formatCause('verdict', verdictCause(a));
      return { event: 'qa_incomplete', params: { format_cause: text, failure_text: text } };
    }
  }
}
