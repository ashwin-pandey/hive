import type { Exec, ExecResult, ExecOptions } from '@orch/core/ports';

/** Recording fake of Exec. Handlers registered with `on` supply results; the first matching handler wins. */
export interface FakeExec extends Exec {
  calls: Array<{ argv: readonly string[]; opts: ExecOptions | undefined }>;
  on(match: (argv: readonly string[]) => boolean, result: Partial<ExecResult>): void;
}

const DEFAULT_RESULT: ExecResult = {
  exitCode: 0,
  signal: null,
  stdout: '',
  stderr: '',
  timedOut: false,
  truncated: false,
  durationMs: 1,
};

export function createFakeExec(): FakeExec {
  const calls: FakeExec['calls'] = [];
  const handlers: Array<{ match: (argv: readonly string[]) => boolean; result: Partial<ExecResult> }> = [];
  return {
    calls,
    on(match: (argv: readonly string[]) => boolean, result: Partial<ExecResult>): void {
      handlers.push({ match, result });
    },
    async run(argv: readonly string[], opts?: ExecOptions): Promise<ExecResult> {
      calls.push({ argv, opts });
      const handler = handlers.find((h) => h.match(argv));
      return { ...DEFAULT_RESULT, ...(handler ? handler.result : {}) };
    },
  };
}
