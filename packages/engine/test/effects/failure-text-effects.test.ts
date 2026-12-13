import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask } from '../../src/testing/seed';
import { tailChars } from '../../src/tail-chars';
import { attachFailureOutput } from '../../src/effects/attach-failure-output';
import { appendFormatReminder } from '../../src/effects/append-format-reminder';

describe('tailChars', () => {
  it('keeps the last n characters and leaves short text alone', () => {
    expect(tailChars('abcdef', 3)).toBe('def');
    expect(tailChars('abc', 3)).toBe('abc');
    expect(tailChars('', 3)).toBe('');
  });
});
describe('attachFailureOutput', () => {
  it('sets last_failure to the last 4000 characters of failure_text', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    const text = 'a'.repeat(1000) + 'b'.repeat(4000);
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { params: { failure_text: text } }); attachFailureOutput(ec); expect(ec.patch.last_failure).toBe('b'.repeat(4000)); });
  });
  it('uses an empty string when failure_text is missing', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t); attachFailureOutput(ec); expect(ec.patch.last_failure).toBe(''); });
  });
});
describe('appendFormatReminder', () => {
  it('sets last_failure to params.format_cause', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { params: { format_cause: 'Your result file was invalid: $.status: not in enum' } }); appendFormatReminder(ec); expect(ec.patch).toEqual({ last_failure: 'Your result file was invalid: $.status: not in enum' }); });
  });
});
