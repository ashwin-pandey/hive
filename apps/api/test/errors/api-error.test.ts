import { describe, it, expect } from 'vitest';
import { ApiError } from '../../src/errors/api-error';

describe('ApiError', () => {
  it('keeps code, detail and extras', () => {
    const e = new ApiError('conflict_state', 'Run is done.', { current_state: 'done' });
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe('conflict_state');
    expect(e.message).toBe('Run is done.');
    expect(e.extras).toEqual({ current_state: 'done' });
    expect(e.name).toBe('ApiError');
  });
  it('extras default to an empty object', () => {
    expect(new ApiError('not_found', 'No such run.').extras).toEqual({});
  });
});
