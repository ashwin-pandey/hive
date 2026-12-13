import { describe, expect, it } from 'vitest';
import { branchDeleteArgv } from '../../src/argv/branch-delete-argv';
import { worktreeListArgv } from '../../src/argv/worktree-list-argv';
import { ghAuthStatusArgv } from '../../src/argv/gh-auth-status-argv';

// Exact argv expected by the spec (git-spec catalog rows W2, W3, G1). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('branchDeleteArgv (W2)', () => {
  it('case 1', () => {
    expect(branchDeleteArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "branch", "-D", "orch/r-4kx9m2/t3"]);
  });
  it('case 2', () => {
    expect(branchDeleteArgv("/h/my dir/mirrors/o__n.git", "orch/r-aaaaaa/t12")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "branch", "-D", "orch/r-aaaaaa/t12"]);
  });
  it('returns a fresh array each call', () => {
    const a = branchDeleteArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3");
    a.push('x');
    expect(branchDeleteArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "branch", "-D", "orch/r-4kx9m2/t3"]);
  });
});

describe('worktreeListArgv (W3)', () => {
  it('case 1', () => {
    expect(worktreeListArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "list", "--porcelain"]);
  });
  it('case 2', () => {
    expect(worktreeListArgv("/h/my dir/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "list", "--porcelain"]);
  });
  it('returns a fresh array each call', () => {
    const a = worktreeListArgv("/h/mirrors/o__n.git");
    a.push('x');
    expect(worktreeListArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "list", "--porcelain"]);
  });
});

describe('ghAuthStatusArgv (G1)', () => {
  it('case 1', () => {
    expect(ghAuthStatusArgv()).toEqual(["gh", "auth", "status", "--hostname", "github.com"]);
  });
  it('returns a fresh array each call', () => {
    const a = ghAuthStatusArgv();
    a.push('x');
    expect(ghAuthStatusArgv()).toEqual(["gh", "auth", "status", "--hostname", "github.com"]);
  });
});
