import type { ExitContract } from '@orch/core/types';
import { RUN_ID_PATTERN, TASK_ID_PATTERN } from '@orch/core/enums';
import { PolicyError } from './policy-error';

const ROLES = ['builder', 'qa', 'planner'];

/**
 * Checks the preset, role and ids given to generatePolicy and returns the settings file stem:
 * the task id for builder and qa, or 'plan' for the planner. The first failing check throws PolicyError.
 */
export function validatePolicyInputs(
  contract: ExitContract | null,
  preset: string,
  runId: string,
  taskId: string | null,
  role: string,
): string {
  if (preset !== 'strict' && preset !== 'standard') {
    throw new PolicyError('unknown_preset', String(preset));
  }
  if (!ROLES.includes(role)) {
    throw new PolicyError('invalid_role', String(role));
  }
  if (!RUN_ID_PATTERN.test(runId)) {
    throw new PolicyError('invalid_id', String(runId));
  }
  if (role === 'planner') {
    if (taskId !== null) {
      throw new PolicyError('invalid_id', String(taskId));
    }
    if (contract !== null) {
      throw new PolicyError('invalid_id', 'contract');
    }
    return 'plan';
  }
  // builder or qa
  if (typeof taskId !== 'string' || !TASK_ID_PATTERN.test(taskId) || !taskId.startsWith(runId + '.')) {
    throw new PolicyError('invalid_id', String(taskId));
  }
  if (contract === null) {
    throw new PolicyError('invalid_id', 'contract');
  }
  return taskId;
}
