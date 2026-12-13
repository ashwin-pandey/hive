import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ClassifyInput, StreamSummary } from '@orch/core/ports';
import { classifyOutcome } from '../src/classify-outcome';
import { finalizeSummary } from '../src/claude/finalize-summary';
import { newSummary } from '../src/claude/new-summary';
import { normalizeLine } from '../src/claude/normalize-line';

const fx = (name: string): string => readFileSync(new URL(`../fixtures/claude/${name}`, import.meta.url), 'utf8');
interface Outcome { label: string; input: Omit<ClassifyInput, 'summary'>; expect: Record<string, unknown> }
const NOW = 1800000000000;

function summaryOf(streamFile: string): StreamSummary {
  const sum = newSummary();
  for (const l of fx(streamFile).split('\n')) if (l.trim() !== '') normalizeLine(JSON.parse(l), sum);
  return finalizeSummary(sum);
}
const input = (p: Partial<ClassifyInput>): ClassifyInput => ({
  role: 'builder', now: NOW, spawn_failed: false, cancel_reason: null, exit_code: 0, signal: null, summary: finalizeSummary(newSummary()), limit_message: null,
  file: { state: 'missing', result_status: null, verdict: null }, ...p,
});
const brief = (r: ReturnType<typeof classifyOutcome>) => ({ outcome: r.outcome, exit_reason: r.exit_reason, rule: r.rule });
const result = (p: object) => ({ type: 'result' as const, subtype: 'success', is_error: false, result_text: '', num_turns: 1, stop_reason: null, terminal_reason: null, duration_ms: 1, permission_denials: [], api_error_status: null, errors: [], ...p });

describe('classifyOutcome on the recorded fixtures', () => {
  for (const name of ['ok', 'permission-denied', 'max-turns', 'bad-model']) {
    const exp = JSON.parse(fx(`${name}.expected.json`)) as { fixture: string; outcomes: Outcome[] };
    const summary = summaryOf(exp.fixture);
    for (const o of exp.outcomes) {
      it(`${name}: ${o.label}`, () => {
        const c = classifyOutcome({ ...o.input, summary });
        expect({ outcome: c.outcome, exit_reason: c.exit_reason, result_status: c.result_status, verdict: c.verdict, limit_resets_at: c.limit ? c.limit.resets_at : null }).toEqual(o.expect);
      });
    }
  }
});

describe('classifyOutcome rules', () => {
  it('R0a: spawn_failed -> crashed/spawn_failed', () => {
    expect(brief(classifyOutcome(input({ spawn_failed: true, exit_code: null })))).toEqual({ outcome: 'crashed', exit_reason: 'spawn_failed', rule: 'R0a' });
  });
  it('R0b: cancel_reason timeout -> crashed/timeout, even with a valid done file', () => {
    expect(brief(classifyOutcome(input({ cancel_reason: 'timeout', signal: 'SIGTERM', exit_code: null, file: { state: 'valid', result_status: 'done', verdict: null } })))).toEqual({ outcome: 'crashed', exit_reason: 'timeout', rule: 'R0b' });
  });
  it('R0c: cancel, skip and run_cancel map to the three killed_* reasons', () => {
    const r = (c: 'cancel' | 'skip' | 'run_cancel') => classifyOutcome(input({ cancel_reason: c, signal: 'SIGTERM', exit_code: null })).exit_reason;
    expect([r('cancel'), r('skip'), r('run_cancel')]).toEqual(['killed_cancel', 'killed_skip', 'killed_run_cancel']);
  });
  it('R0d: shutdown and reap -> crashed/reaped', () => {
    expect(brief(classifyOutcome(input({ cancel_reason: 'shutdown', signal: 'SIGTERM', exit_code: null })))).toEqual({ outcome: 'crashed', exit_reason: 'reaped', rule: 'R0d' });
    expect(classifyOutcome(input({ cancel_reason: 'reap' })).exit_reason).toBe('reaped');
  });
  it('R1: a rejected rate status is limit_hit; the limit time falls back to now + 5 hours', () => {
    const summary = finalizeSummary(newSummary());
    summary.worst_rate_status = 'rejected';
    const c = classifyOutcome(input({ summary, exit_code: 1 }));
    expect(brief(c)).toEqual({ outcome: 'limit_hit', exit_reason: 'exited', rule: 'R1' });
    expect(c.limit).toEqual({ resets_at: NOW + 18000000 });
  });
  it('R1: an error result with a limit message is limit_hit and uses the message time, but only when is_error is true', () => {
    const summary = finalizeSummary(newSummary());
    summary.result = result({ is_error: true });
    const c = classifyOutcome(input({ summary, limit_message: { resets_at: 1800003600000 }, exit_code: 1 }));
    expect(c.outcome).toBe('limit_hit');
    expect(c.limit).toEqual({ resets_at: 1800003600000 });
    summary.result = result({ is_error: false });
    expect(classifyOutcome(input({ summary, limit_message: { resets_at: 1800003600000 } })).outcome).toBe('incomplete');
  });
  it('R1: exit_reason is signal when a signal ended the process', () => {
    const summary = finalizeSummary(newSummary());
    summary.worst_rate_status = 'rejected';
    expect(classifyOutcome(input({ summary, signal: 'SIGTERM', exit_code: null })).exit_reason).toBe('signal');
  });
  it('R2: a denial without a valid done file is permission_blocked; planner and qa files with a denial are done', () => {
    const summary = finalizeSummary(newSummary());
    summary.denials = [{ tool_name: 'Bash', tool_use_id: 't1' }];
    expect(classifyOutcome(input({ summary })).rule).toBe('R2');
    expect(classifyOutcome(input({ summary, file: { state: 'valid', result_status: 'blocked', verdict: null } })).rule).toBe('R2');
    expect(classifyOutcome(input({ summary, role: 'qa', file: { state: 'valid', result_status: null, verdict: 'fail' } })).outcome).toBe('done');
    expect(classifyOutcome(input({ summary, role: 'planner', file: { state: 'valid', result_status: null, verdict: null } })).outcome).toBe('done');
  });
  it('R3: killed by a signal, or non-zero exit without a result line, with no valid file is crashed', () => {
    expect(brief(classifyOutcome(input({ signal: 'SIGSEGV', exit_code: null })))).toEqual({ outcome: 'crashed', exit_reason: 'signal', rule: 'R3' });
    expect(brief(classifyOutcome(input({ exit_code: 2 })))).toEqual({ outcome: 'crashed', exit_reason: 'exited', rule: 'R3' });
  });
  it('R4/R5/R6/R7: max turns, provider error, missing file, valid file', () => {
    const turns = finalizeSummary(newSummary());
    turns.result = result({ subtype: 'error_max_turns', is_error: true });
    expect(classifyOutcome(input({ summary: turns, exit_code: 1 })).rule).toBe('R4');
    const bad = finalizeSummary(newSummary());
    bad.result = result({ is_error: true });
    expect(classifyOutcome(input({ summary: bad, exit_code: 1 })).outcome).toBe('failed');
    expect(classifyOutcome(input({ file: { state: 'invalid', result_status: null, verdict: null } })).rule).toBe('R6');
    const done = classifyOutcome(input({ role: 'planner', file: { state: 'valid', result_status: null, verdict: null } }));
    expect([done.outcome, done.result_status, done.verdict, done.limit]).toEqual(['done', null, null, null]);
  });
  it('R7 sets verdict only for qa and result_status only for builder', () => {
    const qa = classifyOutcome(input({ role: 'qa', file: { state: 'valid', result_status: null, verdict: 'pass' } }));
    expect([qa.verdict, qa.result_status]).toEqual(['pass', null]);
    const b = classifyOutcome(input({ file: { state: 'valid', result_status: 'needs_input', verdict: null } }));
    expect([b.verdict, b.result_status]).toEqual([null, 'needs_input']);
  });
});
