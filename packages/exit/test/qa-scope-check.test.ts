import { describe, expect, it } from 'vitest';
import { qaScopeCheck } from '../src/qa-scope-check';

const row = (status: 'pass' | 'fail', output_tail: string) => ({
  kind: 'scope', check_id: 'qa_scope', label: 'QA scope check', status, exit_code: null, duration_ms: 0, output_tail,
});

describe('qaScopeCheck', () => {
  it('33: fails when a file was modified', () => {
    expect(qaScopeCheck([{ status: 'A', path: 'test/x.test.ts' }, { status: 'M', path: 'src/a.ts' }])).toEqual(
      row('fail', 'qa changed files outside new test files: 1\nM src/a.ts'),
    );
  });

  it('passes when every entry is an added test file', () => {
    expect(qaScopeCheck([
      { status: 'A', path: 'test/x.test.ts' },
      { status: 'A', path: 'tests/qa/edge.test.ts' },
      { status: 'A', path: 'src/__tests__/a.ts' },
      { status: 'A', path: 'pkg/test_x.py' },
      { status: 'A', path: 'pkg/x_test.go' },
      { status: 'A', path: 'src/.hidden/a.spec.ts' },
    ])).toEqual(row('pass', 'all 6 added file(s) are test files'));
  });

  it('passes with an empty list', () => {
    expect(qaScopeCheck([])).toEqual(row('pass', 'all 0 added file(s) are test files'));
  });

  it('fails for an added file that is not a test file', () => {
    expect(qaScopeCheck([{ status: 'A', path: 'src/b.ts' }])).toEqual(row('fail', 'qa changed files outside new test files: 1\nA src/b.ts'));
  });

  it('fails for deleted and renamed entries even when the path is a test path', () => {
    expect(qaScopeCheck([{ status: 'D', path: 'test/a.test.ts' }, { status: 'R', path: 'test/b.test.ts' }]).output_tail).toBe(
      'qa changed files outside new test files: 2\nD test/a.test.ts\nR test/b.test.ts',
    );
  });

  it('fails for reserved paths even when they match a test glob', () => {
    expect(qaScopeCheck([{ status: 'A', path: '.orch/test/x.test.ts' }, { status: 'A', path: '.git/test/y.test.ts' }])).toEqual(
      row('fail', 'qa changed files outside new test files: 2\nA .orch/test/x.test.ts\nA .git/test/y.test.ts'),
    );
  });

  it('keeps the input order of the failing entries', () => {
    expect(qaScopeCheck([{ status: 'M', path: 'z.ts' }, { status: 'A', path: 'test/ok.test.ts' }, { status: 'M', path: 'a.ts' }]).output_tail).toBe(
      'qa changed files outside new test files: 2\nM z.ts\nM a.ts',
    );
  });

  it('prints at most 50 lines then how many were left out', () => {
    const entries = Array.from({ length: 52 }, (_, i) => ({ status: 'M', path: `src/f${i}.ts` }));
    const lines = qaScopeCheck(entries).output_tail.split('\n');
    expect(lines[0]).toBe('qa changed files outside new test files: 52');
    expect(lines).toHaveLength(52);
    expect(lines[51]).toBe('... and 2 more');
  });
});
