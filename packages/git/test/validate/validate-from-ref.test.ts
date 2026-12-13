import { describe, expect, it } from 'vitest';
import { validateTaskFromRef } from '../../src/validate/validate-task-from-ref';
import { validatePlanFromRef } from '../../src/validate/validate-plan-from-ref';
import { GitError } from '../../src/git-error';

function kindOf(fn: () => unknown): string | null {
  try { fn(); return null; } catch (e) { return e instanceof GitError ? e.kind : 'not-a-git-error'; }
}
const SHA = 'a'.repeat(40);

describe('validateTaskFromRef', () => {
  it('accepts a 40-hex sha or an orch run or task branch', () => {
    for (const r of [SHA, 'orch/r-4kx9m2/run', 'orch/r-4kx9m2/t7']) expect(kindOf(() => validateTaskFromRef(r))).toBeNull();
  });
  it('rejects other refs', () => {
    for (const r of ['main', 'refs/remotes/origin/main', 'orch/r-4kx9m2/t0', 'orch/r-4kx9m2/x', 'abc', '-x', '', SHA + 'a']) {
      expect(kindOf(() => validateTaskFromRef(r))).toBe('invalid_input');
    }
  });
});

describe('validatePlanFromRef', () => {
  it('accepts a 40-hex sha or refs/remotes/origin/<base>', () => {
    for (const r of [SHA, 'refs/remotes/origin/main', 'refs/remotes/origin/release/1.2']) expect(kindOf(() => validatePlanFromRef(r))).toBeNull();
  });
  it('rejects other refs, empty bases, "..", leading dash or slash in the base', () => {
    for (const r of ['main', 'origin/main', 'refs/remotes/origin/', 'refs/remotes/origin/a..b', 'refs/remotes/origin/-x', 'refs/remotes/origin//x',
      'refs/remotes/origin/a b', 'orch/r-4kx9m2/run', '']) {
      expect(kindOf(() => validatePlanFromRef(r))).toBe('invalid_input');
    }
  });
});
