import type { ExecResult } from '@orch/core/ports';
import type { CheckExpect } from '@orch/core/types';
import type { CheckStatus } from '@orch/core/enums';

export interface ClassifyInput { expect: CheckExpect; timeoutS: number; maxOutputBytes: number; result: ExecResult }

const CUT = 100;

/** Maps a process result and a check's expectation to a check status plus marker lines. Pure. */
export function classifyExecResult(input: ClassifyInput): { status: CheckStatus; markers: string[] } {
  const { expect, timeoutS, maxOutputBytes, result } = input;
  let status: CheckStatus | null = null;
  const markers: string[] = [];

  if (result.timedOut) {
    status = 'timeout';
    markers.push(`[timed out after ${timeoutS}s]`);
  } else if (result.exitCode === null) {
    status = 'error';
    markers.push(`[killed by signal ${String(result.signal)}]`);
  } else {
    const want = expect.exit ?? 0;
    if (result.exitCode !== want) {
      status ??= 'fail';
      markers.push(`[expected exit ${want}, got ${result.exitCode}]`);
    }

    if (expect.stdout_contains !== undefined && !result.stdout.includes(expect.stdout_contains)) {
      status ??= 'fail';
      markers.push(`[stdout does not contain "${expect.stdout_contains.slice(0, CUT)}"]`);
    }

    if (expect.stdout_regex !== undefined) {
      const pattern = expect.stdout_regex;
      let re: RegExp | null = null;
      try {
        re = new RegExp(pattern, 'm');
      } catch (e) {
        status ??= 'error';
        markers.push(`[invalid stdout_regex: ${e instanceof Error ? e.message : String(e)}]`);
      }
      if (re !== null && !re.test(result.stdout)) {
        status ??= 'fail';
        markers.push(`[stdout does not match /${pattern.slice(0, CUT)}/]`);
      }
    }
  }

  if (result.truncated) {
    markers.push(`[output truncated at ${maxOutputBytes} bytes]`);
  }

  return { status: status ?? 'pass', markers };
}
