import { describe, expect, it } from 'vitest';
import { runBranch } from '../src/run-branch';
import { taskBranch } from '../src/task-branch';

describe('runBranch', () => {
  it('names the run branch orch/<runId>/run', () => {
    expect(runBranch('r-4kx9m2')).toBe('orch/r-4kx9m2/run');
  });
});

describe('taskBranch', () => {
  it('names the task branch orch/<runId>/t<n>', () => {
    expect(taskBranch('r-4kx9m2.t3')).toBe('orch/r-4kx9m2/t3');
    expect(taskBranch('r-4kx9m2.t12')).toBe('orch/r-4kx9m2/t12');
  });

  it('never puts the whole task id (with a dot) in the ref name', () => {
    expect(taskBranch('r-4kx9m2.t3')).not.toContain('.');
  });

  it('throws for an invalid task id', () => {
    expect(() => taskBranch('r-4kx9m2.t0' as never)).toThrow('invalid task id');
  });
});
