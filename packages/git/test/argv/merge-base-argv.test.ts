import { describe, expect, it } from 'vitest';
import { mergeBaseArgv } from '../../src/argv/merge-base-argv';
import { diffNamesArgv } from '../../src/argv/diff-names-argv';
import { diffNameStatusArgv } from '../../src/argv/diff-name-status-argv';

// Exact argv expected by the spec (git-spec catalog rows E2, E3, E4). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('mergeBaseArgv (E2)', () => {
  it('case 1', () => {
    expect(mergeBaseArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "merge-base", "HEAD", "orch/r-4kx9m2/run"]);
  });
  it('case 2', () => {
    expect(mergeBaseArgv("/h/my dir/w", "orch/r-aaaaaa/run")).toEqual([...GIT, "-C", "/h/my dir/w", "merge-base", "HEAD", "orch/r-aaaaaa/run"]);
  });
  it('returns a fresh array each call', () => {
    const a = mergeBaseArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/run");
    a.push('x');
    expect(mergeBaseArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "orch/r-4kx9m2/run")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "merge-base", "HEAD", "orch/r-4kx9m2/run"]);
  });
});

describe('diffNamesArgv (E3)', () => {
  it('case 1', () => {
    expect(diffNamesArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "core.quotepath=false", "diff", "--name-only", "-z", "--no-renames", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..HEAD"]);
  });
  it('case 2', () => {
    expect(diffNamesArgv("/h/my dir/w", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc")).toEqual([...GIT, "-C", "/h/my dir/w", "-c", "core.quotepath=false", "diff", "--name-only", "-z", "--no-renames", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc..HEAD"]);
  });
  it('returns a fresh array each call', () => {
    const a = diffNamesArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(diffNamesArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "core.quotepath=false", "diff", "--name-only", "-z", "--no-renames", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..HEAD"]);
  });
});

describe('diffNameStatusArgv (E4)', () => {
  it('case 1', () => {
    expect(diffNameStatusArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "core.quotepath=false", "diff", "--name-status", "-z", "--no-renames", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..HEAD"]);
  });
  it('case 2', () => {
    expect(diffNameStatusArgv("/h/my dir/w", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc")).toEqual([...GIT, "-C", "/h/my dir/w", "-c", "core.quotepath=false", "diff", "--name-status", "-z", "--no-renames", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc..HEAD"]);
  });
  it('returns a fresh array each call', () => {
    const a = diffNameStatusArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(diffNameStatusArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "-c", "core.quotepath=false", "diff", "--name-status", "-z", "--no-renames", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..HEAD"]);
  });
});
