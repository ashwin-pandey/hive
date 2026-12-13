import type { CheckResultInput } from '@orch/core/ports';
import { FAILURE_TAIL_CHARS } from './engine-constants';
import { tailChars } from './tail-chars';
import { tailLines } from './tail-lines';

const OUTPUT_TAIL_LINES = 40;

// Failure text of a check run: one block per failing check (fail, error, timeout), in input order.
// Each block is a header line followed by the last 40 lines of its output. Cut to the last FAILURE_TAIL_CHARS.
export function buildChecksFailureText(checks: CheckResultInput[]): string {
  const blocks: string[] = [];
  for (const check of checks) {
    if (check.status === 'pass' || check.status === 'skipped') continue;
    const header = `${check.kind}/${check.check_id}: ${check.status} (exit ${check.exit_code ?? 'none'})`;
    const body = tailLines(check.output_tail, OUTPUT_TAIL_LINES);
    blocks.push(body === '' ? header : `${header}\n${body}`);
  }
  return tailChars(blocks.join('\n'), FAILURE_TAIL_CHARS);
}
