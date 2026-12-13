import { describe, it, expect } from 'vitest';
import { eventForQa } from '../../src/event-for-qa';
import { DEFAULT_SESSION_END } from '../../src/session-end-file';

const session = (o = {}) => ({ id: 's_00000001', outcome: 'done', exit_reason: 'exited', verdict: 'pass', ...o }) as never;
const findings = [{ severity: 'medium' as const, file: 'src/a.ts', line: 12, reason: 'Null check' }];
const verdict = { verdict: 'pass' as const, summary: 'Looks good', findings: [], tests_added: [] };
const base = { end: DEFAULT_SESSION_END, verdict, classified: { outcome: 'pass' as const, reasons: [] as string[] }, gate: { ok: true, path: null }, maxTurns: 40, now: 1800000000000, account_id: 'a_000002' as const };

describe('eventForQa', () => {
  it('pass -> qa_pass with the verdict findings and summary', () => {
    expect(eventForQa({ ...base, session: session() })).toEqual({ event: 'qa_pass', params: { findings: [], verdict_summary: 'Looks good' } });
  });
  it('a fail classification (verdict fail or a high finding) -> qa_fail with the verdict findings', () => {
    const v = { ...verdict, verdict: 'fail' as const, summary: 'Needs work', findings };
    expect(eventForQa({ ...base, session: session({ verdict: 'fail' }), verdict: v, classified: { outcome: 'fail', reasons: ['verdict fail'] } })).toEqual({ event: 'qa_fail', params: { findings, verdict_summary: 'Needs work' } });
  });
  it('a failed QA scope gate -> qa_fail with one synthetic high finding', () => {
    expect(eventForQa({ ...base, session: session(), gate: { ok: false, path: 'src/a.ts' } })).toEqual({ event: 'qa_fail', params: { findings: [{ severity: 'high', file: 'src/a.ts', line: null, reason: 'QA changed a file outside the allowed test globs' }], verdict_summary: 'Looks good' } });
  });
  it('incomplete -> qa_incomplete with the verdict-file cause', () => {
    const inc = session({ outcome: 'incomplete', verdict: null });
    expect(eventForQa({ ...base, session: inc, verdict: null, classified: null }).params.format_cause).toBe('You did not write .orch/out/verdict.json. Write it as your last step, exactly as the output contract says.');
    expect(eventForQa({ ...base, session: inc, verdict: null, classified: null, end: { ...DEFAULT_SESSION_END, file_state: 'invalid', file_errors: ['$.verdict: bad'] } }).params.format_cause).toBe('Your verdict file was invalid: $.verdict: bad');
    expect(eventForQa({ ...base, session: inc, verdict: null, classified: null, end: { ...DEFAULT_SESSION_END, subtype: 'error_max_turns' } }).params.format_cause).toBe('You ran out of turns (limit 40). Do less per step and write .orch/out/verdict.json before the limit.');
  });
  it('failed, crashed, limit_hit and permission_blocked outcomes', () => {
    const o = (outcome: string) => session({ outcome, verdict: null });
    expect(eventForQa({ ...base, session: o('failed'), verdict: null, classified: null })).toEqual({ event: 'qa_failed', params: {} });
    expect(eventForQa({ ...base, session: o('crashed'), verdict: null, classified: null })).toEqual({ event: 'qa_crashed', params: {} });
    expect(eventForQa({ ...base, session: o('limit_hit'), verdict: null, classified: null, end: { ...DEFAULT_SESSION_END, limit: { resets_at: 1800003600000, account_id: 'a_000002' } } })).toEqual({ event: 'qa_limit', params: { limit: { resets_at: 1800003600000, account_id: 'a_000002' } } });
    expect(eventForQa({ ...base, session: o('limit_hit'), verdict: null, classified: null }).params.limit).toEqual({ resets_at: 1800018000000, account_id: 'a_000002' });
    const d = [{ tool_name: 'Bash', tool_use_id: 't' }];
    expect(eventForQa({ ...base, session: o('permission_blocked'), verdict: null, classified: null, end: { ...DEFAULT_SESSION_END, denials: d } })).toEqual({ event: 'qa_permission_blocked', params: { denials: d } });
  });
});
