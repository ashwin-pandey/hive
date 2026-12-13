import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { protectedCheck } from '../src/protected-check';

const C1: ExitContract = {
  scope: { allow: ['src/**', 'test/**'], deny: ['src/generated/**'] },
  protected: ['package.json', 'pnpm-lock.yaml', 'test/fixtures/**'],
  creates: ['test/new.test.ts'],
  allow_empty: false,
  checks: [],
};
const row = (status: 'pass' | 'fail', output_tail: string) => ({
  kind: 'protected', check_id: 'protected', label: 'Protected files unchanged', status, exit_code: null, duration_ms: 0, output_tail,
});

describe('protectedCheck (spec examples 10 to 12)', () => {
  it('10: fails when a protected file changed', () => {
    expect(protectedCheck(C1, ['package.json', 'src/a.ts'])).toEqual(row('fail', 'protected file(s) changed: 1\npackage.json'));
  });
  it('11: a protected path listed in creates is allowed', () => {
    const c: ExitContract = { ...C1, protected: ['test/**'] };
    expect(protectedCheck(c, ['test/new.test.ts'])).toEqual(row('pass', 'no protected files changed'));
  });
  it('12: a glob match fails', () => {
    expect(protectedCheck(C1, ['test/fixtures/data.json'])).toEqual(row('fail', 'protected file(s) changed: 1\ntest/fixtures/data.json'));
  });
});

describe('protectedCheck (more rules)', () => {
  it('passes with no changed files and with an empty protected list', () => {
    expect(protectedCheck(C1, [])).toEqual(row('pass', 'no protected files changed'));
    expect(protectedCheck({ ...C1, protected: [] }, ['package.json'])).toEqual(row('pass', 'no protected files changed'));
  });

  it('sorts and removes duplicates', () => {
    expect(protectedCheck(C1, ['pnpm-lock.yaml', 'package.json', 'package.json']).output_tail).toBe(
      'protected file(s) changed: 2\npackage.json\npnpm-lock.yaml',
    );
  });

  it('only exempts the literal path in creates, not its neighbours', () => {
    const c: ExitContract = { ...C1, protected: ['test/**'] };
    expect(protectedCheck(c, ['test/new.test.ts', 'test/other.test.ts']).output_tail).toBe('protected file(s) changed: 1\ntest/other.test.ts');
  });

  it('prints at most 50 paths then how many were left out', () => {
    const changed = Array.from({ length: 52 }, (_, i) => `test/fixtures/f${String(i).padStart(2, '0')}.json`);
    const lines = protectedCheck(C1, changed).output_tail.split('\n');
    expect(lines[0]).toBe('protected file(s) changed: 52');
    expect(lines).toHaveLength(52);
    expect(lines[51]).toBe('... and 2 more');
  });
});
