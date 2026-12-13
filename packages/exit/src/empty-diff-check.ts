import type { ExitContract } from '@orch/core/types';
import type { CheckResultInput } from './check-result-input';

/**
 * Fails an empty diff unless the contract allows it. Pure: no I/O.
 */
export function emptyDiffCheck(contract: ExitContract, changed: string[]): CheckResultInput {
  const base = {
    kind: 'empty_diff',
    check_id: 'empty_diff',
    label: 'Non-empty diff',
    exit_code: null,
    duration_ms: 0,
  } as const;

  if (changed.length === 0) {
    if (contract.allow_empty) {
      return { ...base, status: 'pass', output_tail: 'empty diff allowed' };
    }
    return { ...base, status: 'fail', output_tail: 'no files changed (allow_empty is false)' };
  }

  return { ...base, status: 'pass', output_tail: `${changed.length} file(s) changed` };
}
