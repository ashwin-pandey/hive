import type { FindingInput } from '@orch/core/types';
import type { EffectCtx } from '../effect-types';
import { FAILURE_TAIL_CHARS } from '../engine-constants';

const HEADER = 'QA review failed. Fix these findings:';

function isSet<T>(v: T | null | undefined): v is T {
  return v !== null && v !== undefined;
}

/** One finding line; a line without a file is ignored by the caller. */
function findingLine(f: FindingInput): string {
  if (isSet(f.file) && isSet(f.line)) return `- [${f.severity}] ${f.file}:${f.line} ${f.reason}`;
  if (isSet(f.file)) return `- [${f.severity}] ${f.file} ${f.reason}`;
  return `- [${f.severity}] ${f.reason}`;
}

/** TX effect `attach_findings`: builds `last_failure` from the QA findings, cut to FAILURE_TAIL_CHARS. */
export function attachFindings(ec: EffectCtx): void {
  const findings = ec.params.findings ?? [];
  const lines = [HEADER, ...findings.map(findingLine)];
  ec.patch.last_failure = lines.join('\n').slice(0, FAILURE_TAIL_CHARS);
}
