import { describe, expect, it } from 'vitest';
import type { ContractCheck, ExitContract } from '@orch/core/types';
import { checkShapeProblems } from '../src/check-shape-problems';

const chk = (id: string, expectValue: ContractCheck['expect'] = { exit: 0 }): ContractCheck => ({ id, label: 'l', argv: ['x'], expect: expectValue, timeout_s: 60 });
const make = (...checks: ContractCheck[]): ExitContract => ({ scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks });
const regexMessage = (p: string): string => { try { new RegExp(p, 'm'); } catch (e) { return (e as Error).message; } return ''; };

describe('checkShapeProblems (rules S5 and S6)', () => {
  it('accepts unique ids and valid regexes', () => {
    expect(checkShapeProblems(make(chk('a'), chk('b', { stdout_regex: '^total: [0-9]+$' })))).toEqual([]);
  });
  it('S5: reports every repeated id after its first use', () => {
    expect(checkShapeProblems(make(chk('a'), chk('b'), chk('a'), chk('a')))).toEqual([
      'S5 check a: duplicate check id',
      'S5 check a: duplicate check id',
    ]);
  });
  it('S6: reports a regex that does not compile, with the JavaScript message', () => {
    expect(regexMessage('(')).not.toBe('');
    expect(checkShapeProblems(make(chk('rx', { stdout_regex: '(' })))).toEqual([`S6 check rx: stdout_regex does not compile: ${regexMessage('(')}`]);
  });
  it('S5 problems come before S6 problems', () => {
    const out = checkShapeProblems(make(chk('a', { stdout_regex: '[' }), chk('a')));
    expect(out).toHaveLength(2);
    expect(out[0]).toBe('S5 check a: duplicate check id');
    expect(out[1]!.startsWith('S6 check a: stdout_regex does not compile: ')).toBe(true);
  });
  it('ignores checks without a stdout_regex', () => {
    expect(checkShapeProblems(make(chk('a', { stdout_contains: '(' })))).toEqual([]);
  });
});
