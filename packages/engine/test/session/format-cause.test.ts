import { describe, it, expect } from 'vitest';
import { formatCause } from '../../src/format-cause';

describe('formatCause', () => {
  it('invalid file: the first 3 errors joined by "; "', () => {
    expect(formatCause('result', { type: 'invalid', errors: ['$.status: not in enum [done]', '$.summary: required', '$.x: unexpected property', '$.y: dropped'] })).toBe('Your result file was invalid: $.status: not in enum [done]; $.summary: required; $.x: unexpected property');
    expect(formatCause('verdict', { type: 'invalid', errors: ['$.verdict: not in enum [pass, fail]'] })).toBe('Your verdict file was invalid: $.verdict: not in enum [pass, fail]');
  });
  it('missing file names the exact path and tells the agent to write it last', () => {
    expect(formatCause('result', { type: 'missing' })).toBe('You did not write .orch/out/result.json. Write it as your last step, exactly as the output contract says.');
    expect(formatCause('verdict', { type: 'missing' })).toBe('You did not write .orch/out/verdict.json. Write it as your last step, exactly as the output contract says.');
  });
  it('error_max_turns mentions the limit', () => {
    expect(formatCause('result', { type: 'max_turns', maxTurns: 60 })).toBe('You ran out of turns (limit 60). Do less per step and write .orch/out/result.json before the limit.');
    expect(formatCause('verdict', { type: 'max_turns', maxTurns: 40 })).toBe('You ran out of turns (limit 40). Do less per step and write .orch/out/verdict.json before the limit.');
  });
  it('an invalid cause without errors still gives a sentence', () => {
    expect(formatCause('result', { type: 'invalid', errors: [] })).toBe('Your result file was invalid: (no details)');
  });
});
