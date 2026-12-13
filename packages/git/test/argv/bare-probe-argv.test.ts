import { describe, expect, it } from 'vitest';
import { bareProbeArgv } from '../../src/argv/bare-probe-argv';
import { bareInitArgv } from '../../src/argv/bare-init-argv';
import { remoteGetUrlArgv } from '../../src/argv/remote-get-url-argv';

// Exact argv expected by the spec (git-spec catalog rows A1, A2, A3). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('bareProbeArgv (A1)', () => {
  it('case 1', () => {
    expect(bareProbeArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "rev-parse", "--is-bare-repository"]);
  });
  it('case 2', () => {
    expect(bareProbeArgv("/h/my dir/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "rev-parse", "--is-bare-repository"]);
  });
  it('returns a fresh array each call', () => {
    const a = bareProbeArgv("/h/mirrors/o__n.git");
    a.push('x');
    expect(bareProbeArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "rev-parse", "--is-bare-repository"]);
  });
});

describe('bareInitArgv (A2)', () => {
  it('case 1', () => {
    expect(bareInitArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "init", "--bare", "--initial-branch=main", "/h/mirrors/o__n.git"]);
  });
  it('case 2', () => {
    expect(bareInitArgv("/h/my dir/mirrors/o__n.git")).toEqual([...GIT, "init", "--bare", "--initial-branch=main", "/h/my dir/mirrors/o__n.git"]);
  });
  it('returns a fresh array each call', () => {
    const a = bareInitArgv("/h/mirrors/o__n.git");
    a.push('x');
    expect(bareInitArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "init", "--bare", "--initial-branch=main", "/h/mirrors/o__n.git"]);
  });
});

describe('remoteGetUrlArgv (A3)', () => {
  it('case 1', () => {
    expect(remoteGetUrlArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "remote", "get-url", "origin"]);
  });
  it('case 2', () => {
    expect(remoteGetUrlArgv("/h/my dir/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/my dir/mirrors/o__n.git", "remote", "get-url", "origin"]);
  });
  it('returns a fresh array each call', () => {
    const a = remoteGetUrlArgv("/h/mirrors/o__n.git");
    a.push('x');
    expect(remoteGetUrlArgv("/h/mirrors/o__n.git")).toEqual([...GIT, "-C", "/h/mirrors/o__n.git", "remote", "get-url", "origin"]);
  });
});
