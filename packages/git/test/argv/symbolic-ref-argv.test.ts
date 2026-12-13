import { describe, expect, it } from 'vitest';
import { symbolicRefArgv } from '../../src/argv/symbolic-ref-argv';
import { gitCommonDirArgv } from '../../src/argv/git-common-dir-argv';
import { statusPorcelainArgv } from '../../src/argv/status-porcelain-argv';

// Exact argv expected by the spec (git-spec catalog rows D4, D5, E1). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('symbolicRefArgv (D4)', () => {
  it('case 1', () => {
    expect(symbolicRefArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "symbolic-ref", "--short", "HEAD"]);
  });
  it('case 2', () => {
    expect(symbolicRefArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "symbolic-ref", "--short", "HEAD"]);
  });
  it('returns a fresh array each call', () => {
    const a = symbolicRefArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(symbolicRefArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "symbolic-ref", "--short", "HEAD"]);
  });
});

describe('gitCommonDirArgv (D5)', () => {
  it('case 1', () => {
    expect(gitCommonDirArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "rev-parse", "--git-common-dir"]);
  });
  it('case 2', () => {
    expect(gitCommonDirArgv("/h/my dir/w")).toEqual([...GIT, "-C", "/h/my dir/w", "rev-parse", "--git-common-dir"]);
  });
  it('returns a fresh array each call', () => {
    const a = gitCommonDirArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(gitCommonDirArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "rev-parse", "--git-common-dir"]);
  });
});

describe('statusPorcelainArgv (E1)', () => {
  it('case 1', () => {
    expect(statusPorcelainArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "status", "--porcelain=v1", "-z", "--untracked-files=normal"]);
  });
  it('case 2', () => {
    expect(statusPorcelainArgv("/h/my dir/w")).toEqual([...GIT, "-C", "/h/my dir/w", "status", "--porcelain=v1", "-z", "--untracked-files=normal"]);
  });
  it('returns a fresh array each call', () => {
    const a = statusPorcelainArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(statusPorcelainArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "status", "--porcelain=v1", "-z", "--untracked-files=normal"]);
  });
});
