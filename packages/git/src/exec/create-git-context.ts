import { buildAgentEnv } from '@orch/core/build-agent-env';
import { buildOrchEnv } from '@orch/core/build-orch-env';
import { isValidId } from '@orch/core/ids/is-valid-id';
import { makeOrchPaths } from '@orch/core/make-orch-paths';
import type { GitOpsDeps } from '@orch/core/ports';
import type { RunId } from '@orch/core/types';
import { GitError } from '../git-error';
import { createKeyedMutex } from '../keyed-mutex';
import { validateRepo } from '../validate/validate-repo';
import type { GitContext } from './git-context';

/** Builds the shared context every git operation receives. Mirror and run locks are separate namespaces. */
export function createGitContext(deps: GitOpsDeps): GitContext {
  const paths = makeOrchPaths(deps.home);
  const orchEnv = buildOrchEnv({ processEnv: deps.processEnv });
  const mirrorMutex = createKeyedMutex();
  const runMutex = createKeyedMutex();

  return {
    deps,
    paths,
    orchEnv,
    agentEnv: () =>
      buildAgentEnv({ processEnv: deps.processEnv, execDir: deps.execDir, extraPath: deps.extraPath }),
    withMirrorLock: <T>(mirror: string, fn: () => Promise<T>): Promise<T> => mirrorMutex(mirror, fn),
    withRunLock: <T>(runId: string, fn: () => Promise<T>): Promise<T> => runMutex(runId, fn),
    sleep: (ms: number): Promise<void> =>
      deps.sleep ? deps.sleep(ms) : new Promise<void>((resolve) => setTimeout(resolve, ms)),
    fault: (point) => {
      deps.fault?.(point);
    },
    remoteUrl: (repo: string): string =>
      deps.remoteUrl ? deps.remoteUrl(repo) : 'https://github.com/' + repo + '.git',
    runInfo: async (runId: RunId) => {
      if (!isValidId('run', runId)) {
        throw new GitError('invalid_input', `invalid run id: ${String(runId)}`);
      }
      const info = await deps.getRunInfo(runId);
      validateRepo(info.repo);
      return { repo: info.repo, base_branch: info.base_branch, mirror: paths.mirrorDir(info.repo) };
    },
  };
}
