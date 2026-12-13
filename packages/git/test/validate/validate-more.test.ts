import { describe, expect, it } from 'vitest';
import { parseOrchBranch } from '../../src/validate/parse-orch-branch';
import { validateCommitMessage } from '../../src/validate/validate-commit-message';
import { validateRefName } from '../../src/validate/validate-ref-name';
import { GitError } from '../../src/git-error';

function kindOf(fn: () => unknown): string | null {
  try { fn(); return null; } catch (e) { return e instanceof GitError ? e.kind : 'not-a-git-error'; }
}

describe('parseOrchBranch', () => {
  it('parses a run branch', () => {
    expect(parseOrchBranch('orch/r-4kx9m2/run')).toEqual({ runId: 'r-4kx9m2', kind: 'run' });
  });
  it('parses a task branch with its number', () => {
    expect(parseOrchBranch('orch/r-4kx9m2/t12')).toEqual({ runId: 'r-4kx9m2', kind: 'task', n: 12 });
  });
  it('rejects everything else with invalid_input', () => {
    for (const b of ['main', 'orch/r-aaaaaa/../main', 'orch/r-4kx9m2/t0', 'orch/r-4kx9m2/t01', 'orch/r-4kx9m2/x', 'orch/r-4kx9mi/run',
      'refs/heads/orch/r-4kx9m2/run', 'orch/r-4kx9m2/run/extra', '', 'orch/r-4kx9m2/t3 ']) {
      expect(kindOf(() => parseOrchBranch(b))).toBe('invalid_input');
    }
  });
});

describe('validateCommitMessage', () => {
  it('accepts 1 to 2000 characters without NUL', () => {
    expect(kindOf(() => validateCommitMessage('x'))).toBeNull();
    expect(kindOf(() => validateCommitMessage('x'.repeat(2000)))).toBeNull();
    expect(kindOf(() => validateCommitMessage('line1\nline2'))).toBeNull();
  });
  it('rejects empty, too long and NUL', () => {
    expect(kindOf(() => validateCommitMessage(''))).toBe('invalid_input');
    expect(kindOf(() => validateCommitMessage('x'.repeat(2001)))).toBe('invalid_input');
    expect(kindOf(() => validateCommitMessage('a\u0000b'))).toBe('invalid_input');
  });
});

describe('validateRefName', () => {
  it('accepts shas and ordinary ref names', () => {
    for (const r of ['a'.repeat(40), 'main', 'orch/r-4kx9m2/run', 'refs/heads/orch/r-4kx9m2/t1', 'refs/remotes/origin/main']) expect(kindOf(() => validateRefName(r))).toBeNull();
  });
  it('rejects empty, leading dash, "..", spaces, odd characters and names over 200 chars', () => {
    for (const r of ['', '-x', 'a..b', 'a b', 'a^{commit}', 'a~1', 'a:b', 'x'.repeat(201)]) expect(kindOf(() => validateRefName(r))).toBe('invalid_input');
  });
});
