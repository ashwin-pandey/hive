import { describe, expect, it } from 'vitest';
import { worktreePruneArgv } from '../../src/argv/worktree-prune-argv';
import { checkRefFormatArgv } from '../../src/argv/check-ref-format-argv';
import { fetchBaseArgv } from '../../src/argv/fetch-base-argv';

// Exact argv expected by the spec (git-spec catalog rows A7, B1, B2). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('worktreePruneArgv (A7)', () => {
  it('case 1', () => {
    expect(worktreePruneArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "prune"]);
  });
  it('case 2', () => {
    expect(worktreePruneArgv("/h/my dir/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "worktree", "prune"]);
  });
  it('returns a fresh array each call', () => {
    const a = worktreePruneArgv("/h/mirrors/o__n.git");
    a.push('x');
    expect(worktreePruneArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "worktree", "prune"]);
  });
});

describe('checkRefFormatArgv (B1)', () => {
  it('case 1', () => {
    expect(checkRefFormatArgv("main")).toEqual([...GIT, "check-ref-format", "refs/heads/main"]);
  });
  it('case 2', () => {
    expect(checkRefFormatArgv("release/1.2")).toEqual([...GIT, "check-ref-format", "refs/heads/release/1.2"]);
  });
  it('case 3', () => {
    expect(checkRefFormatArgv("a b")).toEqual([...GIT, "check-ref-format", "refs/heads/a b"]);
  });
  it('returns a fresh array each call', () => {
    const a = checkRefFormatArgv("main");
    a.push('x');
    expect(checkRefFormatArgv("main")).toEqual([...GIT, "check-ref-format", "refs/heads/main"]);
  });
});

describe('fetchBaseArgv (B2)', () => {
  it('case 1', () => {
    expect(fetchBaseArgv("/h/mirrors/o__n.git", "main")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "-c", "fetch.prune=false", "-c", "fetch.pruneTags=false", "fetch", "--no-tags", "--no-write-fetch-head", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
  });
  it('case 2', () => {
    expect(fetchBaseArgv("/h/my dir/mirrors/o__n.git", "release/1.2")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "-c", "fetch.prune=false", "-c", "fetch.pruneTags=false", "fetch", "--no-tags", "--no-write-fetch-head", "origin", "+refs/heads/release/1.2:refs/remotes/origin/release/1.2"]);
  });
  it('returns a fresh array each call', () => {
    const a = fetchBaseArgv("/h/mirrors/o__n.git", "main");
    a.push('x');
    expect(fetchBaseArgv("/h/mirrors/o__n.git", "main")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "-c", "fetch.prune=false", "-c", "fetch.pruneTags=false", "fetch", "--no-tags", "--no-write-fetch-head", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
  });
});
