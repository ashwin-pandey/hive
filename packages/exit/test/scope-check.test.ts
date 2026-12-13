import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { scopeCheck } from '../src/scope-check';

const C1: ExitContract = {
  scope: { allow: ['src/**', 'test/**'], deny: ['src/generated/**'] },
  protected: ['package.json', 'pnpm-lock.yaml', 'test/fixtures/**'],
  creates: ['test/new.test.ts'],
  allow_empty: false,
  checks: [],
};
const row = (status: 'pass' | 'fail', output_tail: string) => ({
  kind: 'scope', check_id: 'scope', label: 'Scope check', status, exit_code: null, duration_ms: 0, output_tail,
});

describe('scopeCheck (spec examples 1 to 9)', () => {
  it('1: passes when every file is in scope', () => {
    expect(scopeCheck(C1, ['src/a.ts', 'test/a.test.ts'])).toEqual(row('pass', 'all 2 changed file(s) are in scope'));
  });
  it('2: fails for a file outside allow', () => {
    expect(scopeCheck(C1, ['src/a.ts', 'README.md'])).toEqual(row('fail', 'out of scope: 1 file(s)\nREADME.md'));
  });
  it('3: deny beats allow', () => {
    expect(scopeCheck(C1, ['src/generated/x.ts'])).toEqual(row('fail', 'out of scope: 1 file(s)\nsrc/generated/x.ts'));
  });
  it('4: a rename is a delete plus an add, both checked', () => {
    expect(scopeCheck(C1, ['docs/new.ts', 'src/old.ts'])).toEqual(row('fail', 'out of scope: 1 file(s)\ndocs/new.ts'));
  });
  it('5: a deleted file in scope passes', () => {
    expect(scopeCheck(C1, ['src/a.ts'])).toEqual(row('pass', 'all 1 changed file(s) are in scope'));
  });
  it('6: no changed files passes', () => {
    expect(scopeCheck(C1, [])).toEqual(row('pass', 'no changed files'));
  });
  it('7: reserved paths always fail, even with allow **', () => {
    const c: ExitContract = { ...C1, scope: { allow: ['**'], deny: [] } };
    expect(scopeCheck(c, ['.orch/out/result.json', '.git/config', 'a.ts'])).toEqual(
      row('fail', 'out of scope: 2 file(s)\n.git/config (reserved)\n.orch/out/result.json (reserved)'),
    );
  });
  it('8: matching is case sensitive and a backslash is an ordinary character', () => {
    expect(scopeCheck(C1, ['SRC/a.ts', 'src\\b.ts'])).toEqual(row('fail', 'out of scope: 2 file(s)\nSRC/a.ts\nsrc\\b.ts'));
  });
  it('9: dot files match with dot:true', () => {
    expect(scopeCheck(C1, ['src/.env']).status).toBe('pass');
  });
});

describe('scopeCheck (more rules)', () => {
  it('sorts violations and removes duplicates', () => {
    expect(scopeCheck(C1, ['z.md', 'b.md', 'z.md', 'a.md']).output_tail).toBe('out of scope: 3 file(s)\na.md\nb.md\nz.md');
  });

  it('prints at most 50 violations and then how many were left out', () => {
    const changed = Array.from({ length: 53 }, (_, i) => `docs/f${String(i).padStart(2, '0')}.md`);
    const lines = scopeCheck(C1, changed).output_tail.split('\n');
    expect(lines[0]).toBe('out of scope: 53 file(s)');
    expect(lines).toHaveLength(52);
    expect(lines[1]).toBe('docs/f00.md');
    expect(lines[50]).toBe('docs/f49.md');
    expect(lines[51]).toBe('... and 3 more');
  });

  it('gives the same row for any order of the changed list', () => {
    const files = ['src/a.ts', 'README.md', '.git/config', 'src/generated/g.ts', 'test/t.test.ts'];
    const expected = scopeCheck(C1, files);
    expect(scopeCheck(C1, [...files].reverse())).toEqual(expected);
    expect(scopeCheck(C1, [files[2]!, files[0]!, files[4]!, files[1]!, files[3]!])).toEqual(expected);
  });

  it('does not change the input list', () => {
    const files = ['b.md', 'a.md'];
    scopeCheck(C1, files);
    expect(files).toEqual(['b.md', 'a.md']);
  });
});
