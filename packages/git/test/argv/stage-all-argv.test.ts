import { describe, expect, it } from 'vitest';
import { stageAllArgv } from '../../src/argv/stage-all-argv';
import { commitArgv } from '../../src/argv/commit-argv';
import { revParseHeadArgv } from '../../src/argv/rev-parse-head-argv';

// Exact argv expected by the spec (git-spec catalog rows F3, F4, F5/H1). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('stageAllArgv (F3)', () => {
  it('case 1', () => {
    expect(stageAllArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "add", "-A"]);
  });
  it('case 2', () => {
    expect(stageAllArgv("/h/my dir/w")).toEqual([...GIT, "-C", "/h/my dir/w", "add", "-A"]);
  });
  it('returns a fresh array each call', () => {
    const a = stageAllArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(stageAllArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "add", "-A"]);
  });
});

describe('commitArgv (F4)', () => {
  it('case 1', () => {
    expect(commitArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", {"name":"Orch Bot","email":"bot@example.com"}, "r-4kx9m2.t3: Add health endpoint", false)).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "user.name=Orch Bot", "-c", "user.email=bot@example.com", "-c", "commit.gpgsign=false", "commit", "--no-verify", "--no-gpg-sign", "-m", "r-4kx9m2.t3: Add health endpoint"]);
  });
  it('case 2', () => {
    expect(commitArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", {"name":"Orch Bot","email":"bot@example.com"}, "checkpoint: limit hit", true)).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "user.name=Orch Bot", "-c", "user.email=bot@example.com", "-c", "commit.gpgsign=false", "commit", "--no-verify", "--no-gpg-sign", "-m", "checkpoint: limit hit", "--allow-empty"]);
  });
  it('case 3', () => {
    expect(commitArgv("/h/my dir/w", {"name":"A B","email":"a@b.c"}, "two words\nsecond \"line\"", false)).toEqual([...GIT, "-C", "/h/my dir/w", "-c", "user.name=A B", "-c", "user.email=a@b.c", "-c", "commit.gpgsign=false", "commit", "--no-verify", "--no-gpg-sign", "-m", "two words\nsecond \"line\""]);
  });
  it('returns a fresh array each call', () => {
    const a = commitArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", {"name":"Orch Bot","email":"bot@example.com"}, "r-4kx9m2.t3: Add health endpoint", false);
    a.push('x');
    expect(commitArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", {"name":"Orch Bot","email":"bot@example.com"}, "r-4kx9m2.t3: Add health endpoint", false)).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "user.name=Orch Bot", "-c", "user.email=bot@example.com", "-c", "commit.gpgsign=false", "commit", "--no-verify", "--no-gpg-sign", "-m", "r-4kx9m2.t3: Add health endpoint"]);
  });
});

describe('revParseHeadArgv (F5/H1)', () => {
  it('case 1', () => {
    expect(revParseHeadArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "rev-parse", "HEAD"]);
  });
  it('case 2', () => {
    expect(revParseHeadArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "rev-parse", "HEAD"]);
  });
  it('returns a fresh array each call', () => {
    const a = revParseHeadArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(revParseHeadArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "rev-parse", "HEAD"]);
  });
});
