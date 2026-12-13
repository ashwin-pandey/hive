import { describe, expect, it } from 'vitest';
import { isAncestorArgv } from '../../src/argv/is-ancestor-argv';
import { mergeNoFfArgv } from '../../src/argv/merge-no-ff-argv';
import { unmergedAfterMergeArgv } from '../../src/argv/unmerged-after-merge-argv';

// Exact argv expected by the spec (git-spec catalog rows H2, H3, H4). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('isAncestorArgv (H2)', () => {
  it('case 1', () => {
    expect(isAncestorArgv("/h/mirrors/o__n.git", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "merge-base", "--is-ancestor", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "orch/r-4kx9m2/run"]);
  });
  it('case 2', () => {
    expect(isAncestorArgv("/h/my dir/mirrors/o__n.git", "orch/r-4kx9m2/t3", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "merge-base", "--is-ancestor", "orch/r-4kx9m2/t3", "orch/r-4kx9m2/run"]);
  });
  it('returns a fresh array each call', () => {
    const a = isAncestorArgv("/h/mirrors/o__n.git", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "orch/r-4kx9m2/run");
    a.push('x');
    expect(isAncestorArgv("/h/mirrors/o__n.git", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "merge-base", "--is-ancestor", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "orch/r-4kx9m2/run"]);
  });
});

describe('mergeNoFfArgv (H3)', () => {
  it('case 1', () => {
    expect(mergeNoFfArgv("/h/work/r-4kx9m2/merge", {"name":"Orch Bot","email":"bot@example.com"}, "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "-c", "user.name=Orch Bot", "-c", "user.email=bot@example.com", "-c", "commit.gpgsign=false", "merge", "--no-ff", "--no-edit", "-m", "Merge orch/r-4kx9m2/t3", "orch/r-4kx9m2/t3"]);
  });
  it('case 2', () => {
    expect(mergeNoFfArgv("/h/my dir/work/r-aaaaaa/merge", {"name":"A B","email":"a@b.c"}, "orch/r-aaaaaa/t12")).toEqual([...GIT, "-C", "/h/my dir/work/r-aaaaaa/merge", "-c", "user.name=A B", "-c", "user.email=a@b.c", "-c", "commit.gpgsign=false", "merge", "--no-ff", "--no-edit", "-m", "Merge orch/r-aaaaaa/t12", "orch/r-aaaaaa/t12"]);
  });
  it('returns a fresh array each call', () => {
    const a = mergeNoFfArgv("/h/work/r-4kx9m2/merge", {"name":"Orch Bot","email":"bot@example.com"}, "orch/r-4kx9m2/t3");
    a.push('x');
    expect(mergeNoFfArgv("/h/work/r-4kx9m2/merge", {"name":"Orch Bot","email":"bot@example.com"}, "orch/r-4kx9m2/t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "-c", "user.name=Orch Bot", "-c", "user.email=bot@example.com", "-c", "commit.gpgsign=false", "merge", "--no-ff", "--no-edit", "-m", "Merge orch/r-4kx9m2/t3", "orch/r-4kx9m2/t3"]);
  });
});

describe('unmergedAfterMergeArgv (H4)', () => {
  it('case 1', () => {
    expect(unmergedAfterMergeArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "diff", "--name-only", "--diff-filter=U", "-z"]);
  });
  it('case 2', () => {
    expect(unmergedAfterMergeArgv("/h/my dir/m")).toEqual([...GIT, "-C", "/h/my dir/m", "diff", "--name-only", "--diff-filter=U", "-z"]);
  });
  it('returns a fresh array each call', () => {
    const a = unmergedAfterMergeArgv("/h/work/r-4kx9m2/merge");
    a.push('x');
    expect(unmergedAfterMergeArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "diff", "--name-only", "--diff-filter=U", "-z"]);
  });
});
