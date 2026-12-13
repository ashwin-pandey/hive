import { describe, expect, it } from 'vitest';
import { resolveBaseArgv } from '../../src/argv/resolve-base-argv';
import { runBranchLookupArgv } from '../../src/argv/run-branch-lookup-argv';
import { shaExistsArgv } from '../../src/argv/sha-exists-argv';

// Exact argv expected by the spec (git-spec catalog rows B3, C1, C2). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('resolveBaseArgv (B3)', () => {
  it('case 1', () => {
    expect(resolveBaseArgv("/h/mirrors/o__n.git", "main")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "rev-parse", "--verify", "refs/remotes/origin/main^{commit}"]);
  });
  it('case 2', () => {
    expect(resolveBaseArgv("/h/my dir/mirrors/o__n.git", "release/1.2")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "rev-parse", "--verify", "refs/remotes/origin/release/1.2^{commit}"]);
  });
  it('returns a fresh array each call', () => {
    const a = resolveBaseArgv("/h/mirrors/o__n.git", "main");
    a.push('x');
    expect(resolveBaseArgv("/h/mirrors/o__n.git", "main")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "rev-parse", "--verify", "refs/remotes/origin/main^{commit}"]);
  });
});

describe('runBranchLookupArgv (C1)', () => {
  it('case 1', () => {
    expect(runBranchLookupArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "rev-parse", "--verify", "--quiet", "refs/heads/orch/r-4kx9m2/run^{commit}"]);
  });
  it('case 2', () => {
    expect(runBranchLookupArgv("/h/my dir/mirrors/o__n.git", "orch/r-aaaaaa/run")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "rev-parse", "--verify", "--quiet", "refs/heads/orch/r-aaaaaa/run^{commit}"]);
  });
  it('returns a fresh array each call', () => {
    const a = runBranchLookupArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run");
    a.push('x');
    expect(runBranchLookupArgv("/h/mirrors/o__n.git", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "rev-parse", "--verify", "--quiet", "refs/heads/orch/r-4kx9m2/run^{commit}"]);
  });
});

describe('shaExistsArgv (C2)', () => {
  it('case 1', () => {
    expect(shaExistsArgv("/h/mirrors/o__n.git", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "cat-file", "-e", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa^{commit}"]);
  });
  it('case 2', () => {
    expect(shaExistsArgv("/h/my dir/mirrors/o__n.git", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "cat-file", "-e", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc^{commit}"]);
  });
  it('returns a fresh array each call', () => {
    const a = shaExistsArgv("/h/mirrors/o__n.git", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(shaExistsArgv("/h/mirrors/o__n.git", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "cat-file", "-e", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa^{commit}"]);
  });
});
