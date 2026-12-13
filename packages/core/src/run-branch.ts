import type { RunId } from './types';

/** The only place a run branch name is built: `orch/<runId>/run`. */
export function runBranch(runId: RunId): string {
  return `orch/${runId}/run`;
}
