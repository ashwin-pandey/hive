import type { Exec, ExecResult } from '@orch/core/ports';
import type { Argv, CheckExpect } from '@orch/core/types';
import type { CheckKind } from '@orch/core/enums';
import { combineOutput } from '@orch/core/combine-output';
import { tailOutput } from '@orch/core/tail-output';
import type { CheckResultInput } from './check-result-input';
import { classifyExecResult } from './classify-exec-result';

export interface CheckSpec { kind: CheckKind; check_id: string; label: string; argv: Argv; expect: CheckExpect; cwd: string; timeoutS: number }
export interface RunCheckDeps { exec: Exec; env: Record<string, string>; maxOutputBytes: number }

/** Runs one check command through the injected Exec and builds its result row. Never rejects. */
export async function runCheckCommand(deps: RunCheckDeps, spec: CheckSpec): Promise<CheckResultInput> {
  let result: ExecResult;
  try {
    result = await deps.exec.run(spec.argv, {
      cwd: spec.cwd,
      env: deps.env,
      timeoutMs: spec.timeoutS * 1000,
      maxOutputBytes: deps.maxOutputBytes,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      kind: spec.kind,
      check_id: spec.check_id,
      label: spec.label,
      status: 'error',
      exit_code: null,
      duration_ms: 0,
      output_tail: tailOutput(combineOutput('', '', [`[spawn failed: ${message}]`])),
    };
  }

  const { status, markers } = classifyExecResult({
    expect: spec.expect,
    timeoutS: spec.timeoutS,
    maxOutputBytes: deps.maxOutputBytes,
    result,
  });
  return {
    kind: spec.kind,
    check_id: spec.check_id,
    label: spec.label,
    status,
    exit_code: result.exitCode,
    duration_ms: result.durationMs,
    output_tail: tailOutput(combineOutput(result.stdout, result.stderr, markers)),
  };
}
