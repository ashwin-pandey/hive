import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedSession, T0 } from '../../src/testing/seed';
import { recordCheckResults } from '../../src/effects/record-check-results';
import { recordDenials } from '../../src/effects/record-denials';
import { recordQuestion } from '../../src/effects/record-question';

const checks = [
  { kind: 'scope' as const, check_id: 'scope', label: 'Scope', status: 'pass' as const, exit_code: null, duration_ms: 0, output_tail: 'tip:abc' },
  { kind: 'contract' as const, check_id: 'test', label: 'Unit tests', status: 'fail' as const, exit_code: 1, duration_ms: 1200, output_tail: 'FAIL' },
];
describe('recordCheckResults', () => {
  it('inserts one check_result row and one check.recorded event per check, tied to the latest builder session', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking', attempt: 1 });
    seedSession(env.db, { state: 'closed', started_at: T0 });
    seedSession(env.db, { state: 'closed', started_at: T0 + 5 });
    seedSession(env.db, { state: 'closed', role: 'qa', started_at: T0 + 9 });
    env.db.tx((t) => { recordCheckResults(makeEffectCtx(env, t, { params: { checks } })); });
    expect(env.db.tables.checks.length).toBe(2);
    expect(env.db.tables.checks[1]).toEqual({ id: 2, run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000002', attempt: 1, kind: 'contract', check_id: 'test', label: 'Unit tests', status: 'fail', exit_code: 1, duration_ms: 1200, output_tail: 'FAIL', created_at: T0 });
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['check.recorded', 'check.recorded']);
    expect(env.db.tables.events[1]).toMatchObject({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000002', payload: { check_result_id: 2, kind: 'contract', check_id: 'test', label: 'Unit tests', status: 'fail', attempt: 1, exit_code: 1, duration_ms: 1200 } });
  });
  it('uses a null session when the task has no builder session, and does nothing without checks', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'checking' });
    env.db.tx((t) => { recordCheckResults(makeEffectCtx(env, t)); recordCheckResults(makeEffectCtx(env, t, { params: { checks: [checks[0]!] } })); });
    expect(env.db.tables.checks.length).toBe(1);
    expect(env.db.tables.checks[0]!.session_id).toBeNull();
  });
});
describe('recordDenials', () => {
  it('lists unique tool names', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    const denials = [{ tool_name: 'Bash', tool_use_id: 'a' }, { tool_name: 'Edit', tool_use_id: 'b' }, { tool_name: 'Bash', tool_use_id: 'c' }];
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { params: { denials } }); recordDenials(ec); expect(ec.patch.last_failure).toBe('Permission denied for: Bash, Edit. Adjust the task or retry.'); });
  });
});
describe('recordQuestion', () => {
  it('sets last_failure to the question text, cut to 4000 characters', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'building' });
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t, { params: { question: 'Summary\nWhich DB?' } }); recordQuestion(a); expect(a.patch.last_failure).toBe('Summary\nWhich DB?');
      const b = makeEffectCtx(env, t, { params: { question: 'q'.repeat(5000) } }); recordQuestion(b); expect((b.patch.last_failure as string).length).toBe(4000);
    });
  });
});
