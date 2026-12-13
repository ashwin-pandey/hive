import { describe, expect, it } from 'vitest';
import { ghPrListArgv } from '../../src/argv/gh-pr-list-argv';
import { ghPrCreateArgv } from '../../src/argv/gh-pr-create-argv';

// Exact argv expected by the spec (git-spec catalog rows G2, G3). GIT is spelled out here on purpose.
const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('ghPrListArgv (G2)', () => {
  it('case 1', () => {
    expect(ghPrListArgv("solarsquare/app", "orch/r-4kx9m2/run")).toEqual(["gh", "pr", "list", "--repo", "solarsquare/app", "--head", "orch/r-4kx9m2/run", "--state", "all", "--json", "url,state", "--limit", "20"]);
  });
  it('case 2', () => {
    expect(ghPrListArgv("o/n", "orch/r-aaaaaa/run")).toEqual(["gh", "pr", "list", "--repo", "o/n", "--head", "orch/r-aaaaaa/run", "--state", "all", "--json", "url,state", "--limit", "20"]);
  });
  it('returns a fresh array each call', () => {
    const a = ghPrListArgv("solarsquare/app", "orch/r-4kx9m2/run");
    a.push('x');
    expect(ghPrListArgv("solarsquare/app", "orch/r-4kx9m2/run")).toEqual(["gh", "pr", "list", "--repo", "solarsquare/app", "--head", "orch/r-4kx9m2/run", "--state", "all", "--json", "url,state", "--limit", "20"]);
  });
});

describe('ghPrCreateArgv (G3)', () => {
  it('case 1', () => {
    expect(ghPrCreateArgv({"repo":"solarsquare/app","base":"main","head":"orch/r-4kx9m2/run","title":"ITT-123: Add health endpoint","body":"## Summary\n\nbody | text","draft":true})).toEqual(["gh", "pr", "create", "--repo", "solarsquare/app", "--base", "main", "--head", "orch/r-4kx9m2/run", "--title", "ITT-123: Add health endpoint", "--body", "## Summary\n\nbody | text", "--draft"]);
  });
  it('case 2', () => {
    expect(ghPrCreateArgv({"repo":"o/n","base":"release/1","head":"orch/r-aaaaaa/run","title":"t","body":"b","draft":false})).toEqual(["gh", "pr", "create", "--repo", "o/n", "--base", "release/1", "--head", "orch/r-aaaaaa/run", "--title", "t", "--body", "b"]);
  });
  it('returns a fresh array each call', () => {
    const a = ghPrCreateArgv({"repo":"solarsquare/app","base":"main","head":"orch/r-4kx9m2/run","title":"ITT-123: Add health endpoint","body":"## Summary\n\nbody | text","draft":true});
    a.push('x');
    expect(ghPrCreateArgv({"repo":"solarsquare/app","base":"main","head":"orch/r-4kx9m2/run","title":"ITT-123: Add health endpoint","body":"## Summary\n\nbody | text","draft":true})).toEqual(["gh", "pr", "create", "--repo", "solarsquare/app", "--base", "main", "--head", "orch/r-4kx9m2/run", "--title", "ITT-123: Add health endpoint", "--body", "## Summary\n\nbody | text", "--draft"]);
  });
});
