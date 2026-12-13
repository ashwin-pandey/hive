import { describe, expect, it } from 'vitest';
import { substituteVars } from '../../src/fake/substitute-vars';

const ctx = { SESSION_ID: 's_00000001', TASK_ID: 'r-000001.t1', RUN_ID: 'r-000001' };

describe('substituteVars', () => {
  it('replaces the three variables in a string, every occurrence', () => {
    expect(substituteVars('fake-${SESSION_ID} ${TASK_ID} ${RUN_ID} ${SESSION_ID}', ctx)).toBe('fake-s_00000001 r-000001.t1 r-000001 s_00000001');
  });
  it('replaces inside nested objects and arrays, keeping keys and non-string values', () => {
    const input = { type: 'init', provider_session_id: 'fake-${SESSION_ID}', list: ['${RUN_ID}', 5, null, true], nested: { '${TASK_ID}': 'k', v: '${TASK_ID}' } };
    expect(substituteVars(input, ctx)).toEqual({ type: 'init', provider_session_id: 'fake-s_00000001', list: ['r-000001', 5, null, true], nested: { '${TASK_ID}': 'k', v: 'r-000001.t1' } });
  });
  it('leaves unknown variables and malformed markers unchanged', () => {
    expect(substituteVars('${OTHER} $SESSION_ID ${SESSION_ID', ctx)).toBe('${OTHER} $SESSION_ID ${SESSION_ID');
  });
  it('replaces with an empty string when the value is empty (planner has no task)', () => {
    expect(substituteVars('t=${TASK_ID}.', { ...ctx, TASK_ID: '' })).toBe('t=.');
  });
  it('does not change the input object', () => {
    const input = { a: '${RUN_ID}' };
    substituteVars(input, ctx);
    expect(input).toEqual({ a: '${RUN_ID}' });
  });
  it('returns numbers, null and undefined as they are', () => {
    expect(substituteVars(7, ctx)).toBe(7);
    expect(substituteVars(null, ctx)).toBeNull();
    expect(substituteVars(undefined, ctx)).toBeUndefined();
  });
});
