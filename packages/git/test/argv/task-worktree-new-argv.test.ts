import { describe, expect, it } from 'vitest';
import { taskWorktreeNewArgv } from '../../src/argv/task-worktree-new-argv';
import { taskWorktreeExistingArgv } from '../../src/argv/task-worktree-existing-argv';
import { planWorktreeAddArgv } from '../../src/argv/plan-worktree-add-argv';

// Exact argv expected by the spec (git-spec catalog rows D2, D3, 5.4b). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('taskWorktreeNewArgv (D2)', () => {
  it('case 1', () => {
    expect(taskWorktreeNewArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "--no-track", "-b", "orch/r-4kx9m2/t3", "/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  });
  it('case 2', () => {
    expect(taskWorktreeNewArgv("/h/my dir/mirrors/o__n.git", "/h/my dir/work/r-aaaaaa/r-aaaaaa.t1", "orch/r-aaaaaa/t1", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "add", "--quiet", "--no-track", "-b", "orch/r-aaaaaa/t1", "/h/my dir/work/r-aaaaaa/r-aaaaaa.t1", "orch/r-4kx9m2/run"]);
  });
  it('returns a fresh array each call', () => {
    const a = taskWorktreeNewArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(taskWorktreeNewArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "--no-track", "-b", "orch/r-4kx9m2/t3", "/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  });
});

describe('taskWorktreeExistingArgv (D3)', () => {
  it('case 1', () => {
    expect(taskWorktreeExistingArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3"]);
  });
  it('case 2', () => {
    expect(taskWorktreeExistingArgv("/h/my dir/mirrors/o__n.git", "/h/my dir/work/r-aaaaaa/r-aaaaaa.t1", "orch/r-aaaaaa/t1")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "add", "--quiet", "/h/my dir/work/r-aaaaaa/r-aaaaaa.t1", "orch/r-aaaaaa/t1"]);
  });
  it('returns a fresh array each call', () => {
    const a = taskWorktreeExistingArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3");
    a.push('x');
    expect(taskWorktreeExistingArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/t3"]);
  });
});

describe('planWorktreeAddArgv (5.4b)', () => {
  it('case 1', () => {
    expect(planWorktreeAddArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/plan", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "--detach", "/h/work/r-4kx9m2/plan", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  });
  it('case 2', () => {
    expect(planWorktreeAddArgv("/h/my dir/mirrors/o__n.git", "/h/my dir/work/r-aaaaaa/plan", "refs/remotes/origin/main")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "add", "--quiet", "--detach", "/h/my dir/work/r-aaaaaa/plan", "refs/remotes/origin/main"]);
  });
  it('returns a fresh array each call', () => {
    const a = planWorktreeAddArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/plan", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(planWorktreeAddArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/plan", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "--detach", "/h/work/r-4kx9m2/plan", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  });
});
