import { describe, expect, it } from 'vitest';
import { diffQuietArgv } from '../../src/argv/diff-quiet-argv';
import { mergeHeadArgv } from '../../src/argv/merge-head-argv';
import { unmergedFilesArgv } from '../../src/argv/unmerged-files-argv';

// Exact argv expected by the spec (git-spec catalog rows E5, F1, F2). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('diffQuietArgv (E5)', () => {
  it('case 1', () => {
    expect(diffQuietArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "diff", "--quiet", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..HEAD"]);
  });
  it('case 2', () => {
    expect(diffQuietArgv("/h/my dir/w", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc")).toEqual([...GIT, "-C", "/h/my dir/w", "diff", "--quiet", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc..HEAD"]);
  });
  it('returns a fresh array each call', () => {
    const a = diffQuietArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(diffQuietArgv("/h/work/r-4kx9m2/r-4kx9m2.t3", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "diff", "--quiet", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa..HEAD"]);
  });
});

describe('mergeHeadArgv (F1)', () => {
  it('case 1', () => {
    expect(mergeHeadArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "rev-parse", "-q", "--verify", "MERGE_HEAD"]);
  });
  it('case 2', () => {
    expect(mergeHeadArgv("/h/my dir/w")).toEqual([...GIT, "-C", "/h/my dir/w", "rev-parse", "-q", "--verify", "MERGE_HEAD"]);
  });
  it('returns a fresh array each call', () => {
    const a = mergeHeadArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(mergeHeadArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "rev-parse", "-q", "--verify", "MERGE_HEAD"]);
  });
});

describe('unmergedFilesArgv (F2)', () => {
  it('case 1', () => {
    expect(unmergedFilesArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "ls-files", "-u", "-z"]);
  });
  it('case 2', () => {
    expect(unmergedFilesArgv("/h/my dir/w")).toEqual([...GIT, "-C", "/h/my dir/w", "ls-files", "-u", "-z"]);
  });
  it('returns a fresh array each call', () => {
    const a = unmergedFilesArgv("/h/work/r-4kx9m2/r-4kx9m2.t3");
    a.push('x');
    expect(unmergedFilesArgv("/h/work/r-4kx9m2/r-4kx9m2.t3")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/r-4kx9m2.t3", "ls-files", "-u", "-z"]);
  });
});
