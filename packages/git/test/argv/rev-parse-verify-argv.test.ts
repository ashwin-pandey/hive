import { describe, expect, it } from 'vitest';
import { revParseVerifyArgv } from '../../src/argv/rev-parse-verify-argv';

const GIT = ['git', '-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0'];

describe('revParseVerifyArgv (R1, additive)', () => {
  it('verifies <ref>^{commit} in the mirror', () => {
    expect(revParseVerifyArgv('/h/mirrors/o__n.git', 'main')).toEqual([...GIT, '-C', '/h/mirrors/o__n.git', 'rev-parse', '--verify', 'main^{commit}']);
  });
  it('keeps odd values as single elements', () => {
    expect(revParseVerifyArgv('/h/my dir/m.git', 'refs/heads/orch/r-4kx9m2/t3')).toEqual([...GIT, '-C', '/h/my dir/m.git', 'rev-parse', '--verify', 'refs/heads/orch/r-4kx9m2/t3^{commit}']);
  });
  it('returns a fresh array each call', () => {
    const a = revParseVerifyArgv('/m', 'x'); a.push('y');
    expect(revParseVerifyArgv('/m', 'x')).toHaveLength(10);
  });
});
