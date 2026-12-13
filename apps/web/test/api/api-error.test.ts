import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage, isApiError } from '../../src/api/api-error';
import type { Problem } from '../../src/api/types';

const problem: Problem = {
  type: 'https://orch.local/errors/conflict_state', title: 'Conflict', status: 409, code: 'conflict_state',
  detail: 'Run is not paused', retryable: false, request_id: 'req_1', current_state: 'running',
};

describe('ApiError', () => {
  it('wraps a problem and exposes status, code and message', () => {
    const e = new ApiError(problem);
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('ApiError');
    expect(e.status).toBe(409);
    expect(e.code).toBe('conflict_state');
    expect(e.message).toBe('Run is not paused');
    expect(e.problem).toBe(problem);
  });
  it('isApiError narrows only ApiError instances', () => {
    expect(isApiError(new ApiError(problem))).toBe(true);
    expect(isApiError(new Error('x'))).toBe(false);
    expect(isApiError('x')).toBe(false);
  });
});

describe('errorMessage', () => {
  it('uses the problem detail for ApiError', () => {
    expect(errorMessage(new ApiError(problem))).toBe('Run is not paused');
  });
  it('uses message for a plain Error', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
  });
  it('falls back for anything else', () => {
    expect(errorMessage(42)).toBe('Something went wrong.');
    expect(errorMessage(undefined)).toBe('Something went wrong.');
  });
});
