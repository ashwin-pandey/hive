import type { OrchPaths } from './ports';
import { runIdOf } from './run-id-of';

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** Builds every absolute path the orchestrator uses under `home`. Pure string work; touches no file system. */
export function makeOrchPaths(home: string): OrchPaths {
  // Strip trailing slashes; a home that is just "/" stays "/".
  const H = home.replace(/\/+$/, '') || (home.startsWith('/') ? '/' : '');
  const root = H.endsWith('/') ? H : `${H}/`;
  const at = (rel: string): string => `${root}${rel}`;

  return {
    home: H,
    mirrorDir(repo: string): string {
      if (!REPO_PATTERN.test(repo) || repo.split('/').some((part) => part === '.' || part === '..')) {
        throw new Error(`invalid repo: ${repo}`);
      }
      const [owner, name] = repo.split('/');
      return at(`mirrors/${owner}__${name}.git`);
    },
    runWorkDir: (runId) => at(`work/${runId}`),
    mergeWorktree: (runId) => at(`work/${runId}/merge`),
    taskWorktree: (taskId) => at(`work/${runIdOf(taskId)}/${taskId}`),
    planWorktree: (runId) => at(`work/${runId}/plan`),
    runDir: (runId) => at(`runs/${runId}`),
    memoryFile: (runId) => at(`runs/${runId}/memory.md`),
    journalFile: (runId) => at(`runs/${runId}/merge-journal.json`),
    policyDir: (runId) => at(`runs/${runId}/policy`),
    settingsFile: (runId, taskId) => at(`runs/${runId}/policy/${taskId}.settings.json`),
    planDir: (runId) => at(`runs/${runId}/plan`),
    resultFile: (runId, n, attempt) => at(`runs/${runId}/results/t${n}-a${attempt}.json`),
    logDir: (runId) => at(`logs/${runId}`),
    sessionLog: (runId, sessionId) => at(`logs/${runId}/${sessionId}.jsonl`),
    sessionRaw: (runId, sessionId) => at(`logs/${runId}/${sessionId}.raw.jsonl`),
    accountConfigDir: (accountId) => at(`accounts/${accountId}/claude`),
    orchestratorLog: () => at('logs/orchestrator.log'),
    lockFile: () => at('service.lock'),
    universalFile: () => at('universal.md'),
  };
}
