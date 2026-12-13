import { describe, expect, it } from 'vitest';
import type { QaVerdict } from '@orch/core/types';
import { classifyQa } from '../src/classify-qa';

const A = 'pf_aaaaaa';
const B = 'pf_bbbbbb';
const pass = (findings: QaVerdict['findings'] = []): QaVerdict => ({ verdict: 'pass', summary: 'ok', findings, tests_added: [] });

describe('classifyQa (spec examples 28 to 32)', () => {
  it('28: a clean pass', () => {
    expect(classifyQa(pass(), A, B)).toEqual({ outcome: 'pass', reasons: [] });
  });
  it('29: a high finding forces fail even when the verdict is pass', () => {
    const v = pass([{ severity: 'high', file: 'src/a.ts', line: 7, reason: 'SQL built from input' }]);
    expect(classifyQa(v, A, B)).toEqual({ outcome: 'fail', reasons: ['high_finding: src/a.ts:7 SQL built from input'] });
  });
  it('30: verdict fail plus one high finding with no file', () => {
    const v: QaVerdict = {
      verdict: 'fail', summary: 'Wrong output',
      findings: [{ severity: 'high', file: null, line: null, reason: 'crash' }, { severity: 'medium', file: 'b.ts', line: 1, reason: 'naming' }],
      tests_added: [],
    };
    expect(classifyQa(v, A, B)).toEqual({ outcome: 'fail', reasons: ['verdict_fail: Wrong output', 'high_finding: - crash'] });
  });
  it('31: medium, low and info findings never fail a task', () => {
    const v = pass([{ severity: 'medium', file: 'a.ts', line: 2, reason: 'x' }, { severity: 'low', file: null, line: null, reason: 'y' }, { severity: 'info', file: null, line: null, reason: 'z' }]);
    expect(classifyQa(v, 'pf_a', 'pf_b')).toEqual({ outcome: 'pass', reasons: [] });
  });
  it('32: the same profile for builder and qa fails closed', () => {
    expect(classifyQa(pass(), A, A)).toEqual({ outcome: 'fail', reasons: ['qa_not_independent: qa profile pf_aaaaaa equals builder profile'] });
  });
});

describe('classifyQa (more rules)', () => {
  it('independence is the only reason even when the verdict is fail', () => {
    const v: QaVerdict = { verdict: 'fail', summary: 's', findings: [{ severity: 'high', file: 'a', line: 1, reason: 'r' }], tests_added: [] };
    expect(classifyQa(v, A, A).reasons).toEqual(['qa_not_independent: qa profile pf_aaaaaa equals builder profile']);
  });

  it('prints file without a line when the line is null, and a dash with a line when the file is null', () => {
    const v = pass([
      { severity: 'high', file: 'a.ts', line: null, reason: 'one' },
      { severity: 'high', file: null, line: 5, reason: 'two' },
    ]);
    expect(classifyQa(v, A, B).reasons).toEqual(['high_finding: a.ts one', 'high_finding: -:5 two']);
  });

  it('keeps high findings in array order', () => {
    const v = pass([
      { severity: 'high', file: 'z.ts', line: 9, reason: 'first' },
      { severity: 'low', file: 'm.ts', line: 1, reason: 'skip' },
      { severity: 'high', file: 'a.ts', line: 2, reason: 'second' },
    ]);
    expect(classifyQa(v, A, B).reasons).toEqual(['high_finding: z.ts:9 first', 'high_finding: a.ts:2 second']);
  });

  it('cuts the summary and each reason to 300 characters', () => {
    const v: QaVerdict = { verdict: 'fail', summary: 's'.repeat(400), findings: [{ severity: 'high', file: 'f', line: 1, reason: 'r'.repeat(400) }], tests_added: [] };
    const r = classifyQa(v, A, B).reasons;
    expect(r[0]).toBe('verdict_fail: ' + 's'.repeat(300));
    expect(r[1]).toBe('high_finding: f:1 ' + 'r'.repeat(300));
  });

  it('verdict fail without findings is a fail with one reason', () => {
    expect(classifyQa({ verdict: 'fail', summary: 'nope', findings: [], tests_added: [] }, A, B)).toEqual({ outcome: 'fail', reasons: ['verdict_fail: nope'] });
  });
});
