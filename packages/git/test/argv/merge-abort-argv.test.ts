import { describe, expect, it } from 'vitest';
import { mergeAbortArgv } from '../../src/argv/merge-abort-argv';
import { resetHardArgv } from '../../src/argv/reset-hard-argv';
import { cleanUntrackedArgv } from '../../src/argv/clean-untracked-argv';

// Exact argv expected by the spec (git-spec catalog rows H5, H6, H7). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('mergeAbortArgv (H5)', () => {
  it('case 1', () => {
    expect(mergeAbortArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "merge", "--abort"]);
  });
  it('case 2', () => {
    expect(mergeAbortArgv("/h/my dir/m")).toEqual([...GIT, "-C", "/h/my dir/m", "merge", "--abort"]);
  });
  it('returns a fresh array each call', () => {
    const a = mergeAbortArgv("/h/work/r-4kx9m2/merge");
    a.push('x');
    expect(mergeAbortArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "merge", "--abort"]);
  });
});

describe('resetHardArgv (H6)', () => {
  it('case 1', () => {
    expect(resetHardArgv("/h/work/r-4kx9m2/merge", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "reset", "--hard", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  });
  it('case 2', () => {
    expect(resetHardArgv("/h/my dir/m", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc")).toEqual([...GIT, "-C", "/h/my dir/m", "reset", "--hard", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbc"]);
  });
  it('returns a fresh array each call', () => {
    const a = resetHardArgv("/h/work/r-4kx9m2/merge", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    a.push('x');
    expect(resetHardArgv("/h/work/r-4kx9m2/merge", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "reset", "--hard", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]);
  });
});

describe('cleanUntrackedArgv (H7)', () => {
  it('case 1', () => {
    expect(cleanUntrackedArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "clean", "-fdq"]);
  });
  it('case 2', () => {
    expect(cleanUntrackedArgv("/h/my dir/m")).toEqual([...GIT, "-C", "/h/my dir/m", "clean", "-fdq"]);
  });
  it('returns a fresh array each call', () => {
    const a = cleanUntrackedArgv("/h/work/r-4kx9m2/merge");
    a.push('x');
    expect(cleanUntrackedArgv("/h/work/r-4kx9m2/merge")).toEqual([...GIT, "-C", "/h/work/r-4kx9m2/merge", "clean", "-fdq"]);
  });
});
