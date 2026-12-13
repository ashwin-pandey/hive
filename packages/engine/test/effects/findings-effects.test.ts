import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { makeEffectCtx } from '../../src/testing/make-effect-ctx';
import { seedRun, seedTask, seedSession, T0 } from '../../src/testing/seed';
import { attachFindings } from '../../src/effects/attach-findings';
import { recordFindings } from '../../src/effects/record-findings';

describe('attachFindings', () => {
  it('builds the QA failure text with one line per finding (scenario 4)', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa' });
    const findings = [
      { severity: 'medium' as const, file: 'src/a.ts', line: 12, reason: 'Missing null check' },
      { severity: 'low' as const, file: 'src/b.ts', line: null, reason: 'Naming' },
      { severity: 'high' as const, file: null, line: null, reason: 'No tests' },
      { severity: 'info' as const, file: null, line: 5, reason: 'Line only' },
    ];
    env.db.tx((t) => { const ec = makeEffectCtx(env, t, { params: { findings } }); attachFindings(ec); expect(ec.patch.last_failure).toBe('QA review failed. Fix these findings:\n- [medium] src/a.ts:12 Missing null check\n- [low] src/b.ts Naming\n- [high] No tests\n- [info] Line only'); });
  });
  it('cuts the text to 4000 characters and handles no findings', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa' });
    const findings = [{ severity: 'low' as const, file: null, line: null, reason: 'z'.repeat(5000) }];
    env.db.tx((t) => {
      const a = makeEffectCtx(env, t, { params: { findings } }); attachFindings(a);
      expect((a.patch.last_failure as string).length).toBe(4000);
      expect((a.patch.last_failure as string).startsWith('QA review failed. Fix these findings:\n- [low] zzz')).toBe(true);
      const b = makeEffectCtx(env, t); attachFindings(b);
      expect(b.patch.last_failure).toBe('QA review failed. Fix these findings:');
    });
  });
});

describe('recordFindings', () => {
  it('inserts findings, finding.recorded events and one qa.verdict event (fail)', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa', attempt: 0 });
    seedSession(env.db, { role: 'qa', state: 'ended' });
    const findings = [{ severity: 'medium' as const, file: 'src/a.ts', line: 12, reason: 'Missing null check' }];
    env.db.tx((t) => { recordFindings(makeEffectCtx(env, t, { event: 'qa_fail', params: { findings, session_id: 's_00000001', verdict_summary: 'Needs work' } })); });
    expect(env.db.tables.findings).toEqual([{ id: 1, run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000001', severity: 'medium', file: 'src/a.ts', line: 12, reason: 'Missing null check', created_at: T0 }]);
    expect(env.db.tables.events.map((e) => e.kind)).toEqual(['finding.recorded', 'qa.verdict']);
    expect(env.db.tables.events[0]).toMatchObject({ run_id: 'r-000001', task_id: 'r-000001.t1', session_id: 's_00000001', payload: { finding_id: 1, severity: 'medium', file: 'src/a.ts', line: 12, reason: 'Missing null check' } });
    expect(env.db.tables.events[1]!.payload).toEqual({ verdict: 'fail', summary: 'Needs work', finding_count: 1, attempt: 0 });
  });
  it('qa_pass writes only the qa.verdict event with verdict pass and an empty summary default', () => {
    const env = createTestEnv();
    seedRun(env.db);
    seedTask(env.db, { n: 1, state: 'qa', attempt: 1 });
    env.db.tx((t) => { recordFindings(makeEffectCtx(env, t, { event: 'qa_pass', params: { session_id: 's_00000001' } })); });
    expect(env.db.tables.findings.length).toBe(0);
    expect(env.db.tables.events.length).toBe(1);
    expect(env.db.tables.events[0]!.payload).toEqual({ verdict: 'pass', summary: '', finding_count: 0, attempt: 1 });
  });
});
