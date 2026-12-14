import { describe, expect, it } from 'vitest';
import type { ExitContract } from '@orch/core/types';
import { PolicyError } from '../src/policy-error';
import { validatePolicyInputs } from '../src/validate-policy-inputs';

const CONTRACT: ExitContract = { scope: { allow: ['src/**'], deny: [] }, protected: [], creates: [], allow_empty: false, checks: [] };
const RUN = 'r-4kx9m2';

function codeOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof PolicyError ? e.code : 'not a PolicyError';
  }
}

describe('validatePolicyInputs', () => {
  it('returns the task id for builder and qa', () => {
    expect(validatePolicyInputs(CONTRACT, 'strict', RUN, 'r-4kx9m2.t3', 'builder')).toBe('r-4kx9m2.t3');
    expect(validatePolicyInputs(CONTRACT, 'strict', RUN, 'r-4kx9m2.t12', 'qa')).toBe('r-4kx9m2.t12');
  });

  it('returns plan for a planner with null contract and null task id', () => {
    expect(validatePolicyInputs(null, 'strict', RUN, null, 'planner')).toBe('plan');
  });

  it('throws unknown_preset for any preset except strict and standard (checked first)', () => {
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'open', RUN, 'r-4kx9m2.t3', 'builder'))).toBe('unknown_preset');
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'open', 'bad', 'bad', 'nobody'))).toBe('unknown_preset');
  });

  it('throws invalid_role for a role that is not builder, qa or planner', () => {
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, 'r-4kx9m2.t3', 'admin'))).toBe('invalid_role');
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, 'r-4kx9m2.t3', 'Builder'))).toBe('invalid_role');
  });

  it('throws invalid_id for a bad run id', () => {
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', 'r-4kx9mi', 'r-4kx9mi.t3', 'builder'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(null, 'strict', 'run', null, 'planner'))).toBe('invalid_id');
  });

  it('throws invalid_id for a task id of another run or a malformed task id', () => {
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, 'r-aaaaaa.t1', 'builder'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, 'r-4kx9m2.t0', 'qa'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, 'plan', 'builder'))).toBe('invalid_id');
  });

  it('throws invalid_id for builder and qa with a null task id or a null contract', () => {
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, null, 'builder'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(null, 'strict', RUN, 'r-4kx9m2.t3', 'builder'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(null, 'strict', RUN, 'r-4kx9m2.t3', 'qa'))).toBe('invalid_id');
  });

  it('throws invalid_id for a planner with a task id or a contract', () => {
    expect(codeOf(() => validatePolicyInputs(null, 'strict', RUN, 'r-4kx9m2.t3', 'planner'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(null, 'strict', RUN, 'plan', 'planner'))).toBe('invalid_id');
    expect(codeOf(() => validatePolicyInputs(CONTRACT, 'strict', RUN, null, 'planner'))).toBe('invalid_id');
  });
});
