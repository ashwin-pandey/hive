import { describe, it, expect } from 'vitest';
import { throwControlFailure } from '../../src/routes/throw-control-failure';
import { ApiError } from '../../src/errors/api-error';

const catchIt = (r: any, state?: string): ApiError => {
  try { throwControlFailure(r, state); } catch (e) { return e as ApiError; }
  throw new Error('expected throw');
};

describe('throwControlFailure', () => {
  it('conflict_state keeps the message and adds current_state when given', () => {
    const e = catchIt({ ok: false, code: 'conflict_state', message: 'Run is done.' }, 'done');
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe('conflict_state');
    expect(e.message).toBe('Run is done.');
    expect(e.extras).toEqual({ current_state: 'done' });
    expect(catchIt({ ok: false, code: 'conflict_state', message: 'x' }).extras).toEqual({});
  });
  it('conflict_state with a message starting "budget_exhausted" becomes budget_exhausted', () => {
    const e = catchIt({ ok: false, code: 'conflict_state', message: 'budget_exhausted: resume the run first' }, 'paused');
    expect(e.code).toBe('budget_exhausted');
    expect(e.extras).toEqual({});
  });
  it('not_found maps to not_found', () => {
    expect(catchIt({ ok: false, code: 'not_found', message: 'No such task.' }).code).toBe('not_found');
  });
  it('plan_invalid lists each error as a field entry (or the message when there are no errors)', () => {
    const e = catchIt({ ok: false, code: 'plan_invalid', message: 'Plan is invalid.', errors: ['dep_cycle: tasks 1,2', 'scope_overlap: 1 and 3'] });
    expect(e.code).toBe('plan_invalid');
    expect(e.extras.fields).toEqual([{ field: 'body', message: 'dep_cycle: tasks 1,2' }, { field: 'body', message: 'scope_overlap: 1 and 3' }]);
    expect(catchIt({ ok: false, code: 'plan_invalid', message: 'Bad.' }).extras.fields).toEqual([{ field: 'body', message: 'Bad.' }]);
  });
  it('no_test_command becomes plan_invalid with field fast_test', () => {
    const e = catchIt({ ok: false, code: 'no_test_command', message: 'No test command found.' });
    expect(e.code).toBe('plan_invalid');
    expect(e.extras.fields).toEqual([{ field: 'fast_test', message: 'No test command found.' }]);
  });
  it('git_error becomes internal_error with the message in the detail', () => {
    const e = catchIt({ ok: false, code: 'git_error', message: 'fetch failed' });
    expect(e.code).toBe('internal_error');
    expect(e.message).toBe('Git operation failed: fetch failed');
  });
});
