import { describe, expect, it } from 'vitest';
import { mergeConflictInstruction } from '../../src/prompts/merge-conflict-instruction';

const expected = (runId: string): string =>
  'The run branch moved on and your last merge conflicted. Before any other step, run exactly `git merge orch/' + runId +
  '/run` in this worktree. If it reports conflicts, open each conflicted file and resolve it so that both the run branch changes and this task\'s changes are kept and no conflict markers remain. Do not run git add or git commit; the orchestrator completes the merge. Then continue the task as described.';

describe('mergeConflictInstruction', () => {
  it('returns the exact text for a run id', () => {
    expect(mergeConflictInstruction('r-4kx9m2')).toBe(expected('r-4kx9m2'));
  });

  it('puts the run id only inside the git merge command', () => {
    const s = mergeConflictInstruction('r-abcdef');
    expect(s).toContain('`git merge orch/r-abcdef/run`');
    expect(s.split('r-abcdef').length - 1).toBe(1);
  });

  it('is at most 700 characters (the merge_instruction limit)', () => {
    expect(mergeConflictInstruction('r-4kx9m2').length).toBeLessThanOrEqual(700);
  });
});
