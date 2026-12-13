import type { ControlResult } from '@orch/core/ports';
import { ApiError } from '../errors/api-error';

export function throwControlFailure(result: Extract<ControlResult, { ok: false }>, currentState?: string): never {
  switch (result.code) {
    case 'conflict_state':
      if (result.message.startsWith('budget_exhausted')) throw new ApiError('budget_exhausted', result.message);
      throw new ApiError('conflict_state', result.message, currentState === undefined ? {} : { current_state: currentState });
    case 'not_found':
      throw new ApiError('not_found', result.message);
    case 'plan_invalid': {
      const messages = result.errors !== undefined && result.errors.length > 0 ? result.errors : [result.message];
      throw new ApiError('plan_invalid', result.message, { fields: messages.map((message) => ({ field: 'body', message })) });
    }
    case 'no_test_command':
      throw new ApiError('plan_invalid', result.message, { fields: [{ field: 'fast_test', message: result.message }] });
    case 'git_error':
      throw new ApiError('internal_error', `Git operation failed: ${result.message}`);
  }
}
