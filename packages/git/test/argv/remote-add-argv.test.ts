import { describe, expect, it } from 'vitest';
import { remoteAddArgv } from '../../src/argv/remote-add-argv';
import { remoteSetUrlArgv } from '../../src/argv/remote-set-url-argv';
import { unsetFetchRefspecArgv } from '../../src/argv/unset-fetch-refspec-argv';

// Exact argv expected by the spec (git-spec catalog rows A4, A5, A6). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('remoteAddArgv (A4)', () => {
  it('case 1', () => {
    expect(remoteAddArgv("/h/mirrors/o__n.git", "https://github.com/o/n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "remote", "add", "origin", "https://github.com/o/n.git"]);
  });
  it('case 2', () => {
    expect(remoteAddArgv("/h/my dir/mirrors/o__n.git", "file:///tmp/o r/origin.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "remote", "add", "origin", "file:///tmp/o r/origin.git"]);
  });
  it('returns a fresh array each call', () => {
    const a = remoteAddArgv("/h/mirrors/o__n.git", "https://github.com/o/n.git");
    a.push('x');
    expect(remoteAddArgv("/h/mirrors/o__n.git", "https://github.com/o/n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "remote", "add", "origin", "https://github.com/o/n.git"]);
  });
});

describe('remoteSetUrlArgv (A5)', () => {
  it('case 1', () => {
    expect(remoteSetUrlArgv("/h/mirrors/o__n.git", "https://github.com/o/n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "remote", "set-url", "origin", "https://github.com/o/n.git"]);
  });
  it('case 2', () => {
    expect(remoteSetUrlArgv("/h/my dir/mirrors/o__n.git", "file:///tmp/o r/origin.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "remote", "set-url", "origin", "file:///tmp/o r/origin.git"]);
  });
  it('returns a fresh array each call', () => {
    const a = remoteSetUrlArgv("/h/mirrors/o__n.git", "https://github.com/o/n.git");
    a.push('x');
    expect(remoteSetUrlArgv("/h/mirrors/o__n.git", "https://github.com/o/n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "remote", "set-url", "origin", "https://github.com/o/n.git"]);
  });
});

describe('unsetFetchRefspecArgv (A6)', () => {
  it('case 1', () => {
    expect(unsetFetchRefspecArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "config", "--unset-all", "remote.origin.fetch"]);
  });
  it('case 2', () => {
    expect(unsetFetchRefspecArgv("/h/my dir/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "config", "--unset-all", "remote.origin.fetch"]);
  });
  it('returns a fresh array each call', () => {
    const a = unsetFetchRefspecArgv("/h/mirrors/o__n.git");
    a.push('x');
    expect(unsetFetchRefspecArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "config", "--unset-all", "remote.origin.fetch"]);
  });
});
