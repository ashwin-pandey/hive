import { describe, it, expect } from 'vitest';
import { parseIdParam } from '../../src/util/parse-id-param';
import { RUN_ID_PATTERN, TASK_ID_PATTERN } from '@orch/core/enums';
import { ApiError } from '../../src/errors/api-error';

describe('parseIdParam', () => {
  it('returns a matching value unchanged', () => {
    expect(parseIdParam('r-4kx9m2', RUN_ID_PATTERN, 'runId')).toBe('r-4kx9m2');
    expect(parseIdParam('r-4kx9m2.t3', TASK_ID_PATTERN, 'taskId')).toBe('r-4kx9m2.t3');
  });
  it('throws 422 validation_failed naming the field for a malformed id', () => {
    try {
      parseIdParam('r-UPPER1', RUN_ID_PATTERN, 'runId');
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      const err = e as ApiError;
      expect(err.code).toBe('validation_failed');
      expect((err.extras.fields as Array<{ field: string }>)[0]!.field).toBe('runId');
    }
  });
  it('rejects non-strings and an id of the wrong kind', () => {
    expect(() => parseIdParam(undefined, RUN_ID_PATTERN, 'runId')).toThrow(ApiError);
    expect(() => parseIdParam('r-4kx9m2.t3', RUN_ID_PATTERN, 'runId')).toThrow(ApiError);
  });
});
