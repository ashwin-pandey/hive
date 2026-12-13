import type { NeedsYouReason } from '@orch/core/enums';
import type { EffectCtx } from '../effect-types';
import { needsMessage } from '../needs-message';

/** TX effect `set_needs_reason:<reason>`: stores the reason and its one-line message on the task. */
export function setNeedsReason(ec: EffectCtx): void {
  if (!ec.task) return;
  const reason = ec.suffix as NeedsYouReason;
  const sessionId = ec.params.session_id;
  const exitReason = sessionId ? (ec.t.getSession(sessionId)?.exit_reason ?? null) : null;
  ec.patch.needs_reason = reason;
  ec.patch.last_failure = needsMessage(reason, {
    previous_failure: ec.params.failure_text ?? ec.task.last_failure,
    exit_reason: exitReason,
    question: ec.params.question ?? null,
    denials: (ec.params.denials ?? []).map((d) => d.tool_name),
  });
}
