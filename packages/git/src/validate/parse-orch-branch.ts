import type { RunId } from '@orch/core/types';
import { GitError } from '../git-error';

const ORCH_BRANCH = /^orch\/(r-[0-9a-hjkmnp-tv-z]{6})\/(run|t([1-9][0-9]*))$/;

export function parseOrchBranch(
  branch: string,
): { runId: RunId; kind: 'run' } | { runId: RunId; kind: 'task'; n: number } {
  const m = typeof branch === 'string' ? ORCH_BRANCH.exec(branch) : null;
  if (!m) throw new GitError('invalid_input', `not an orchestrator branch: ${String(branch)}`);
  const runId = m[1] as RunId;
  if (m[2] === 'run') return { runId, kind: 'run' };
  return { runId, kind: 'task', n: Number(m[3]) };
}
