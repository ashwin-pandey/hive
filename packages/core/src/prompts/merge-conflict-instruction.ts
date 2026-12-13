import type { RunId } from '../types';

export function mergeConflictInstruction(runId: RunId): string {
  return `The run branch moved on and your last merge conflicted. Before any other step, run exactly \`git merge orch/${runId}/run\` in this worktree. If it reports conflicts, open each conflicted file and resolve it so that both the run branch changes and this task's changes are kept and no conflict markers remain. Do not run git add or git commit; the orchestrator completes the merge. Then continue the task as described.`;
}
