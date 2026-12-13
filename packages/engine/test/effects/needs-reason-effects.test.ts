import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { needsMessage } from '../../src/needs-message';
import { setNeedsReason } from '../../src/effects/set-needs-reason';

const base = { previous_failure: null, exit_reason: null, question: null, denials: [] as string[] };

describe('needsMessage', () => {
  it('attempts_exhausted uses the first line of the previous failure, at most 150 chars', () => {
    expect(needsMessage('attempts_exhausted', { ...base, previous_failure: 'scope check failed\nsecond line' })).toBe('Gave up after 3 quality failures. Last failure: scope check failed');
    expect(needsMessage('attempts_exhausted', { ...base, previous_failure: 'x'.repeat(400) })).toBe('Gave up after 3 quality failures. Last failure: ' + 'x'.repeat(150));
    expect(needsMessage('attempts_exhausted', base)).toBe('Gave up after 3 quality failures. Last failure: (unknown)');
  });
  it('infra_exhausted names the last exit reason or error', () => {
    expect(needsMessage('infra_exhausted', { ...base, exit_reason: 'timeout' })).toBe('Infrastructure failed 3 times (last: timeout).');
    expect(needsMessage('infra_exhausted', base)).toBe('Infrastructure failed 3 times (last: error).');
  });
  it('conflicts_exhausted is constant', () => {
    expect(needsMessage('conflicts_exhausted', base)).toBe('Merge conflicts persisted after 2 resolution rounds.');
  });
  it('blocked uses the first line of the question text (the summary), at most 200 chars', () => {
    expect(needsMessage('blocked', { ...base, question: 'Cannot find the API\nWhich one?' })).toBe('Blocked: Cannot find the API');
    expect(needsMessage('blocked', { ...base, question: 'y'.repeat(500) })).toBe('Blocked: ' + 'y'.repeat(200));
  });
  it('needs_input uses the first open question (second line), else the first line', () => {
    expect(needsMessage('needs_input', { ...base, question: 'Summary\nWhich database?\nOther?' })).toBe('Needs input: Which database?');
    expect(needsMessage('needs_input', { ...base, question: 'Only line' })).toBe('Needs input: Only line');
  });
  it('permission_blocked lists the unique tool names in first-seen order', () => {
    expect(needsMessage('permission_blocked', { ...base, denials: ['Bash', 'Bash', 'Edit'] })).toBe('Permission denied for: Bash, Edit.');
  });
});

describe('setNeedsReason', () => {
  it('sets needs_reason and the one-line message (failure_text wins over the old last_failure)', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking', last_failure: 'old text' });
    env.db.tx((t) => {
      const ec = makeEffectCtx(env, t, { suffix: 'attempts_exhausted', params: { failure_text: 'new fail\nmore' } });
      setNeedsReason(ec);
      expect(ec.patch).toEqual({ needs_reason: 'attempts_exhausted', last_failure: 'Gave up after 3 quality failures. Last failure: new fail' });
    });
  });
  it('without failure_text it falls back to the task last_failure', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa', last_failure: 'QA review failed. Fix these findings:' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { suffix: 'attempts_exhausted' }); setNeedsReason(ec); expect(ec.patch.last_failure).toBe('Gave up after 3 quality failures. Last failure: QA review failed. Fix these findings:'); });
  });
  it('infra_exhausted reads the exit_reason of params.session_id', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { state: 'ended', outcome: 'crashed', exit_reason: 'timeout' });
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { suffix: 'infra_exhausted', params: { session_id: 's_00000001' } }); setNeedsReason(ec); expect(ec.patch).toEqual({ needs_reason: 'infra_exhausted', last_failure: 'Infrastructure failed 3 times (last: timeout).' }); });
  });
  it('permission_blocked and needs_input use the params', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t, { suffix: 'permission_blocked', params: { denials: [{ tool_name: 'Bash', tool_use_id: 'x' }] } });
      setNeedsReason(a);
      expect(a.patch.last_failure).toBe('Permission denied for: Bash.');
      const b = makeEffectCtx(env, t, { suffix: 'needs_input', params: { question: 'S\nWhich?' } });
      setNeedsReason(b);
      expect(b.patch).toEqual({ needs_reason: 'needs_input', last_failure: 'Needs input: Which?' });
    });
  });
});
