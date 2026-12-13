import type { ProfileId, QaVerdict } from '@orch/core/types';

export interface QaClassification {
  outcome: 'pass' | 'fail';
  reasons: string[];
}

/**
 * Pure QA gate. Rules apply in order; the first that applies decides.
 * 1. Independence: the QA profile must differ from the builder profile.
 * 2. A `fail` verdict adds a `verdict_fail` reason.
 * 3. Every `high` finding adds a `high_finding` reason, in array order.
 * 4. Any reason makes the outcome `fail`. Medium, low and info findings never add a reason.
 */
export function classifyQa(verdict: QaVerdict, builderProfileId: ProfileId, qaProfileId: ProfileId): QaClassification {
  if (qaProfileId === builderProfileId) {
    return { outcome: 'fail', reasons: [`qa_not_independent: qa profile ${qaProfileId} equals builder profile`] };
  }

  const reasons: string[] = [];
  if (verdict.verdict === 'fail') {
    reasons.push(`verdict_fail: ${verdict.summary.slice(0, 300)}`);
  }
  for (const finding of verdict.findings) {
    if (finding.severity !== 'high') continue;
    const where = (finding.file ?? '-') + (finding.line !== null ? `:${finding.line}` : '');
    reasons.push(`high_finding: ${where} ${finding.reason.slice(0, 300)}`);
  }

  if (reasons.length > 0) return { outcome: 'fail', reasons };
  return { outcome: 'pass', reasons: [] };
}
