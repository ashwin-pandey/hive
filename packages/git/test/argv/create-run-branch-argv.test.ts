import { describe, expect, it } from 'vitest';
import { createRunBranchArgv } from '../../src/argv/create-run-branch-argv';
import { mergeWorktreeAddArgv } from '../../src/argv/merge-worktree-add-argv';
import { branchExistsArgv } from '../../src/argv/branch-exists-argv';

// Exact argv expected by the spec (git-spec catalog rows C3, C4, D1). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('createRunBranchArgv (C3)', () => {
  it('case 1', () => {
    expect(createRunBranchArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "update-ref", "refs/heads/orch/r-4kx9m2/run", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "0000000000000000000000000000000000000000"]);
  });
  it('case 2', () => {
    expect(createRunBranchArgv("/h/my dir/mirrors/o__n.git", "orch/r-aaaaaa/run", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "update-ref", "refs/heads/orch/r-aaaaaa/run", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc", "0000000000000000000000000000000000000000"]);
  });
  it('returns a fresh array each call', () => {
    const a = createRunBranchArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(createRunBranchArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "update-ref", "refs/heads/orch/r-4kx9m2/run", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "0000000000000000000000000000000000000000"]);
  });
});

describe('mergeWorktreeAddArgv (C4)', () => {
  it('case 1', () => {
    expect(mergeWorktreeAddArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/merge", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "/h/work/r-4kx9m2/merge", "orch/r-4kx9m2/run"]);
  });
  it('case 2', () => {
    expect(mergeWorktreeAddArgv("/h/my dir/mirrors/o__n.git", "/h/my dir/work/r-aaaaaa/merge", "orch/r-aaaaaa/run")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "add", "--quiet", "/h/my dir/work/r-aaaaaa/merge", "orch/r-aaaaaa/run"]);
  });
  it('returns a fresh array each call', () => {
    const a = mergeWorktreeAddArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/merge", "orch/r-4kx9m2/run");
    a.push('x');
    expect(mergeWorktreeAddArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/merge", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "add", "--quiet", "/h/work/r-4kx9m2/merge", "orch/r-4kx9m2/run"]);
  });
});

describe('branchExistsArgv (D1)', () => {
  it('case 1', () => {
    expect(branchExistsArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "show-ref", "--verify", "--quiet", "refs/heads/orch/r-4kx9m2/t3"]);
  });
  it('case 2', () => {
    expect(branchExistsArgv("/h/my dir/mirrors/o__n.git", "orch/r-aaaaaa/t12")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "show-ref", "--verify", "--quiet", "refs/heads/orch/r-aaaaaa/t12"]);
  });
  it('returns a fresh array each call', () => {
    const a = branchExistsArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3");
    a.push('x');
    expect(branchExistsArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "show-ref", "--verify", "--quiet", "refs/heads/orch/r-4kx9m2/t3"]);
  });
});
