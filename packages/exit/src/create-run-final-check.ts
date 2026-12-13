import type { ExitOpsDeps } from '@orch/core/ports';
import type { Argv } from '@orch/core/types';
import { buildAgentEnv } from '@orch/core/build-agent-env';
import type { CheckResultInput } from './check-result-input';
import { runCheckCommand } from './run-check-command';

/** Returns a function that runs the full test suite in the merge worktree. Never rejects. */
export function createRunFinalCheck(
  deps: ExitOpsDeps,
): (cwd: string, argv: Argv, timeoutS: number) => Promise<CheckResultInput> {
  return async (cwd, argv, timeoutS) => {
    const env = buildAgentEnv({
      processEnv: deps.processEnv,
      execDir: deps.execDir,
      extraPath: deps.extraPath,
    });
    const maxOutputBytes = deps.maxOutputBytes ?? 1048576;
    return runCheckCommand(
      { exec: deps.exec, env, maxOutputBytes },
      {
        kind: 'final',
        check_id: 'final',
        label: 'Full test suite',
        argv,
        expect: { exit: 0 },
        cwd,
        timeoutS,
      },
    );
  };
}
