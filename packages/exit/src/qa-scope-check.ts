import { compileGlobs } from '@orch/core/compile-globs';
import { QA_TEST_GLOBS } from '@orch/core/ports';
import type { CheckResultInput } from './check-result-input';
import { formatPathList } from './format-path-list';
import { isReservedPath } from './is-reserved-path';

const isQaTestPath = compileGlobs([...QA_TEST_GLOBS]);

/**
 * QA may only add new test files. An entry is bad when it is not an addition (status !== 'A'),
 * its path is reserved, or its path matches no QA test glob. Pure.
 */
export function qaScopeCheck(entries: Array<{ status: string; path: string }>): CheckResultInput {
  const bad = entries.filter((e) => e.status !== 'A' || isReservedPath(e.path) || !isQaTestPath(e.path));
  if (bad.length === 0) {
    return {
      kind: 'scope',
      check_id: 'qa_scope',
      label: 'QA scope check',
      status: 'pass',
      exit_code: null,
      duration_ms: 0,
      output_tail: `all ${entries.length} added file(s) are test files`,
    };
  }
  return {
    kind: 'scope',
    check_id: 'qa_scope',
    label: 'QA scope check',
    status: 'fail',
    exit_code: null,
    duration_ms: 0,
    output_tail: formatPathList(
      `qa changed files outside new test files: ${bad.length}`,
      bad.map((e) => `${e.status} ${e.path}`),
    ),
  };
}
