import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { emptyDiffCheck } from '../src/empty-diff-check';

const C1: ExitContract = {
  scope: { allow: ['src/**', 'test/**'], deny: ['src/generated/**'] },
  protected: ['package.json'],
  creates: [],
  allow_empty: false,
  checks: [],
};
const row = (status: 'pass' | 'fail', output_tail: string) => ({
  kind: 'empty_diff', check_id: 'empty_diff', label: 'Non-empty diff', status, exit_code: null, duration_ms: 0, output_tail,
});

describe('emptyDiffCheck (spec examples 13 to 15)', () => {
  it('13: an empty diff fails when allow_empty is false', () => {
    expect(emptyDiffCheck(C1, [])).toEqual(row('fail', 'no files changed (allow_empty is false)'));
  });
  it('14: an empty diff passes when allow_empty is true', () => {
    expect(emptyDiffCheck({ ...C1, allow_empty: true }, [])).toEqual(row('pass', 'empty diff allowed'));
  });
  it('15: one changed file passes', () => {
    expect(emptyDiffCheck(C1, ['a'])).toEqual(row('pass', '1 file(s) changed'));
  });
});

describe('emptyDiffCheck (more rules)', () => {
  it('counts every entry of the list', () => {
    expect(emptyDiffCheck(C1, ['a', 'b', 'c']).output_tail).toBe('3 file(s) changed');
  });
  it('allow_empty does not change the message when files changed', () => {
    expect(emptyDiffCheck({ ...C1, allow_empty: true }, ['a', 'b'])).toEqual(row('pass', '2 file(s) changed'));
  });
});
