import type { ExitContract } from '@orch/core/types';
import { compileGlobs } from '@orch/core/compile-globs';
import type { CheckResultInput } from './check-result-input';
import { formatPathList } from './format-path-list';

/**
 * Checks that no protected file was changed. A changed path is a hit when it matches
 * a `contract.protected` glob and is not listed literally in `contract.creates`.
 * Pure: the `changed` array is not modified.
 */
export function protectedCheck(contract: ExitContract, changed: string[]): CheckResultInput {
  const isProtected = compileGlobs(contract.protected);
  const creates = new Set(contract.creates);
  const hits = [...new Set(changed)]
    .filter((path) => isProtected(path) && !creates.has(path))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const base = {
    kind: 'protected' as const,
    check_id: 'protected',
    label: 'Protected files unchanged',
    exit_code: null,
    duration_ms: 0,
  };

  if (hits.length === 0) {
    return { ...base, status: 'pass', output_tail: 'no protected files changed' };
  }
  return {
    ...base,
    status: 'fail',
    output_tail: formatPathList(`protected file(s) changed: ${hits.length}`, hits),
  };
}
