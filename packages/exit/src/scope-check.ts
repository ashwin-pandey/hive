import type { ExitContract } from '@orch/core/types';
import { compileGlobs } from '@orch/core/compile-globs';
import type { CheckResultInput } from './check-result-input';
import { formatPathList } from './format-path-list';
import { isReservedPath } from './is-reserved-path';

const compareAsc = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Checks that every changed path is allowed by the task contract.
 * A path is a violation when it is reserved, matches no `scope.allow` glob,
 * or matches a `scope.deny` glob (deny beats allow). Pure: no I/O, no clock,
 * the input array is not modified, and the result does not depend on its order.
 */
export function scopeCheck(contract: ExitContract, changed: string[]): CheckResultInput {
  const distinct = [...new Set(changed)];
  const isAllowed = compileGlobs(contract.scope.allow);
  const isDenied = compileGlobs(contract.scope.deny);

  const violations = distinct
    .filter((path) => isReservedPath(path) || !isAllowed(path) || isDenied(path))
    .sort(compareAsc);

  const base = {
    kind: 'scope',
    check_id: 'scope',
    label: 'Scope check',
    exit_code: null,
    duration_ms: 0,
  } as const;

  if (violations.length === 0) {
    const output_tail =
      distinct.length === 0
        ? 'no changed files'
        : `all ${distinct.length} changed file(s) are in scope`;
    return { ...base, status: 'pass', output_tail };
  }

  const lines = violations.map((path) => (isReservedPath(path) ? `${path} (reserved)` : path));
  return {
    ...base,
    status: 'fail',
    output_tail: formatPathList(`out of scope: ${violations.length} file(s)`, lines),
  };
}
