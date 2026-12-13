import { describe, it, expect } from 'vitest';
import { eventForBuilder } from '../../src/event-for-builder';
import { DEFAULT_SESSION_END } from '../../src/session-end-file';

const session = (o = {}) => ({ id: 's_00000001', outcome: 'done', exit_reason: 'exited', result_status: 'done', ...o }) as never;
const result = (o = {}) => ({ status: 'done', summary: 'Did it', files_changed: [], notes_for_memory: ['n1'], open_questions: [], assumptions: [], ...o });
const base = { end: DEFAULT_SESSION_END, result: null, maxTurns: 60, now: 1800000000000, account_id: 'a_000001' as const };

describe('eventForBuilder', () => {
  it('done with result done -> build_done with the memory notes', () => {
    expect(eventForBuilder({ ...base, session: session(), result: result() })).toEqual({ event: 'build_done', params: { notes: ['n1'] } });
  });
  it('done with blocked or needs_input -> result_blocked / result_needs_input, question = summary then open questions', () => {
    expect(eventForBuilder({ ...base, session: session({ result_status: 'blocked' }), result: result({ status: 'blocked', summary: 'Cannot find API', open_questions: ['Which one?'] }) })).toEqual({ event: 'result_blocked', params: { question: 'Cannot find API\nWhich one?' } });
    expect(eventForBuilder({ ...base, session: session({ result_status: 'needs_input' }), result: result({ status: 'needs_input', summary: 'S', open_questions: ['A?', 'B?'] }) })).toEqual({ event: 'result_needs_input', params: { question: 'S\nA?\nB?' } });
  });
  it('incomplete: error_max_turns first, then an invalid file, else a missing file', () => {
    const inc = session({ outcome: 'incomplete', result_status: null });
    const a = eventForBuilder({ ...base, session: inc, end: { ...DEFAULT_SESSION_END, subtype: 'error_max_turns' } });
    expect(a).toEqual({ event: 'build_incomplete', params: { format_cause: 'You ran out of turns (limit 60). Do less per step and write .orch/out/result.json before the limit.', failure_text: 'You ran out of turns (limit 60). Do less per step and write .orch/out/result.json before the limit.' } });
    const b = eventForBuilder({ ...base, session: inc, end: { ...DEFAULT_SESSION_END, file_state: 'invalid', file_errors: ['$.status: bad'] } });
    expect(b.params.format_cause).toBe('Your result file was invalid: $.status: bad');
    expect(eventForBuilder({ ...base, session: inc }).params.format_cause).toBe('You did not write .orch/out/result.json. Write it as your last step, exactly as the output contract says.');
  });
  it('failed -> build_failed with the first 300 chars of the provider text', () => {
    const r = eventForBuilder({ ...base, session: session({ outcome: 'failed', result_status: null }), end: { ...DEFAULT_SESSION_END, result_text: 'e'.repeat(400) } });
    expect(r).toEqual({ event: 'build_failed', params: { failure_text: 'Provider error: ' + 'e'.repeat(300) } });
  });
  it('crashed -> build_crashed with exit_reason and the last 800 chars of stderr', () => {
    const r = eventForBuilder({ ...base, session: session({ outcome: 'crashed', exit_reason: 'timeout', result_status: null }), end: { ...DEFAULT_SESSION_END, stderr_tail: 'a'.repeat(900) + 'END' } });
    expect(r).toEqual({ event: 'build_crashed', params: { failure_text: 'Session ended abnormally (timeout). stderr: ' + 'a'.repeat(797) + 'END' } });
  });
  it('limit_hit -> build_limit with the stored limit, else now + 5 h on the session account', () => {
    const s = session({ outcome: 'limit_hit', result_status: null });
    expect(eventForBuilder({ ...base, session: s, end: { ...DEFAULT_SESSION_END, limit: { resets_at: 1800003600000, account_id: 'a_000002' } } })).toEqual({ event: 'build_limit', params: { limit: { resets_at: 1800003600000, account_id: 'a_000002' } } });
    expect(eventForBuilder({ ...base, session: s })).toEqual({ event: 'build_limit', params: { limit: { resets_at: 1800018000000, account_id: 'a_000001' } } });
  });
  it('permission_blocked -> build_permission_blocked with the denials', () => {
    const d = [{ tool_name: 'Bash', tool_use_id: 't1' }];
    expect(eventForBuilder({ ...base, session: session({ outcome: 'permission_blocked', result_status: null }), end: { ...DEFAULT_SESSION_END, denials: d } })).toEqual({ event: 'build_permission_blocked', params: { denials: d } });
  });
  it('done without a result (file lost) is treated as incomplete with the missing-file text', () => {
    expect(eventForBuilder({ ...base, session: session(), result: null }).event).toBe('build_incomplete');
  });
});
