import { describe, expect, it } from 'vitest';
import { pushRunArgv } from '../../src/argv/push-run-argv';
import { deleteRemoteBranchArgv } from '../../src/argv/delete-remote-branch-argv';
import { worktreeRemoveArgv } from '../../src/argv/worktree-remove-argv';

// Exact argv expected by the spec (git-spec catalog rows P1, P2, W1). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('pushRunArgv (P1)', () => {
  it('case 1', () => {
    expect(pushRunArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--no-verify", "origin", "refs/heads/orch/r-4kx9m2/run:refs/heads/orch/r-4kx9m2/run"]);
  });
  it('case 2', () => {
    expect(pushRunArgv("/h/my dir/mirrors/o__n.git", "orch/r-aaaaaa/run")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--no-verify", "origin", "refs/heads/orch/r-aaaaaa/run:refs/heads/orch/r-aaaaaa/run"]);
  });
  it('returns a fresh array each call', () => {
    const a = pushRunArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run");
    a.push('x');
    expect(pushRunArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--no-verify", "origin", "refs/heads/orch/r-4kx9m2/run:refs/heads/orch/r-4kx9m2/run"]);
  });
});

describe('deleteRemoteBranchArgv (P2)', () => {
  it('case 1', () => {
    expect(deleteRemoteBranchArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--no-verify", "origin", "--delete", "orch/r-4kx9m2/t3"]);
  });
  it('case 2', () => {
    expect(deleteRemoteBranchArgv("/h/my dir/mirrors/o__n.git", "orch/r-aaaaaa/run")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--no-verify", "origin", "--delete", "orch/r-aaaaaa/run"]);
  });
  it('returns a fresh array each call', () => {
    const a = deleteRemoteBranchArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3");
    a.push('x');
    expect(deleteRemoteBranchArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--no-verify", "origin", "--delete", "orch/r-4kx9m2/t3"]);
  });
});

describe('worktreeRemoveArgv (W1)', () => {
  it('case 1', () => {
    expect(worktreeRemoveArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "remove", "--force", "/h/work/r-4kx9m2/r-4kx9m2.t3"]);
  });
  it('case 2', () => {
    expect(worktreeRemoveArgv("/h/my dir/mirrors/o__n.git", "/h/my dir/w")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "remove", "--force", "/h/my dir/w"]);
  });
  it('returns a fresh array each call', () => {
    const a = worktreeRemoveArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(worktreeRemoveArgv("/h/mirrors/o__n.git", "/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "remove", "--force", "/h/work/r-4kx9m2/r-4kx9m2.t3"]);
  });
});
