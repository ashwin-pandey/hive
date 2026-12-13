import { buildAgentEnv } from '@orch/core/build-agent-env';
import type { ExitOpsDeps } from '@orch/core/ports';
import type { ExitContract, TaskId } from '@orch/core/types';
import type { CheckResultInput } from './check-result-input';
import { runCheckCommand } from './run-check-command';

/** Returns a function that runs every contract check sequentially and returns one row per check. */
export function createRunContract(
  deps: ExitOpsDeps,
): (taskId: TaskId, contract: ExitContract) => Promise<CheckResultInput[]> {
  return async (taskId, contract) => {
    const env = buildAgentEnv({
      processEnv: deps.processEnv,
      execDir: deps.execDir,
      extraPath: deps.extraPath,
    });
    const cwd = deps.worktreePath(taskId);
    const maxOutputBytes = deps.maxOutputBytes ?? 1048576;
    const rows: CheckResultInput[] = [];
    for (const c of contract.checks) {
      const timeoutS = (c as { timeout_s?: number }).timeout_s ?? deps.defaultTimeoutS ?? 300;
      rows.push(
        await runCheckCommand(
          { exec: deps.exec, env, maxOutputBytes },
          {
            kind: 'contract',
            check_id: c.id,
            label: c.label,
            argv: c.argv,
            expect: c.expect,
            cwd,
            timeoutS,
          },
        ),
      );
    }
    return rows;
  };
}
