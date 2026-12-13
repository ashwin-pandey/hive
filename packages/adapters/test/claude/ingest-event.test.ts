import { describe, expect, it } from 'vitest';
import type { RateLimitEvent, ResultEvent, UsageEvent } from '@orch/core/ports';
import { ingestEvent } from '../../src/claude/ingest-event';
import { newSummary } from '../../src/claude/new-summary';

const win = (status: 'allowed' | 'allowed_warning' | 'rejected', resets_at: number | null) => ({ utilization: 0.5, resets_at, status });
const rate = (p: Partial<RateLimitEvent>): RateLimitEvent => ({ type: 'rate_limit', status: 'allowed', rate_limit_type: null, resets_at: null, five_hour: null, seven_day: null, ...p });
const result = (p: Partial<ResultEvent>): ResultEvent => ({ type: 'result', subtype: 'success', is_error: false, result_text: 'x', num_turns: 1, stop_reason: null, terminal_reason: null, duration_ms: 1, permission_denials: [], api_error_status: null, errors: [], ...p });

describe('ingestEvent', () => {
  it('init sets the provider session id and the model', () => {
    const s = newSummary();
    ingestEvent(s, { type: 'init', provider_session_id: 'abc', model: 'claude-haiku-5-5', cwd: '/w', permission_mode: 'dontAsk', claude_code_version: '2.1.346' });
    expect(s.provider_session_id).toBe('abc');
    expect(s.model).toBe('claude-haiku-5-5');
  });
  it('text keeps the last text, hard-cut at 1048576 characters', () => {
    const s = newSummary();
    ingestEvent(s, { type: 'text', text: 'first' });
    ingestEvent(s, { type: 'text', text: 'second' });
    expect(s.final_text).toBe('second');
    ingestEvent(s, { type: 'text', text: 'z'.repeat(1048576 + 5) });
    expect(s.final_text?.length).toBe(1048576);
  });
  it('permission_denied adds one denial per tool_use_id', () => {
    const s = newSummary();
    const d = { type: 'permission_denied' as const, tool_name: 'Bash', tool_use_id: 't1', reason_type: 'mode', message: 'no' };
    ingestEvent(s, d);
    ingestEvent(s, d);
    ingestEvent(s, { ...d, tool_use_id: 't2' });
    expect(s.denials).toEqual([{ tool_name: 'Bash', tool_use_id: 't1' }, { tool_name: 'Bash', tool_use_id: 't2' }]);
  });
  it('rate_limit keeps the latest event and the worst status over time', () => {
    const s = newSummary();
    ingestEvent(s, rate({ status: 'allowed_warning' }));
    ingestEvent(s, rate({ status: 'allowed', resets_at: 5 }));
    expect(s.worst_rate_status).toBe('allowed_warning');
    expect(s.latest_rate?.resets_at).toBe(5);
    ingestEvent(s, rate({ status: 'rejected' }));
    ingestEvent(s, rate({ status: 'allowed' }));
    expect(s.worst_rate_status).toBe('rejected');
  });
  it('rejected_resets_at is the maximum resets_at among rejected windows', () => {
    const s = newSummary();
    ingestEvent(s, rate({ status: 'rejected', five_hour: win('rejected', 1800003600000), seven_day: win('rejected', 1800400000000) }));
    expect(s.rejected_resets_at).toBe(1800400000000);
    ingestEvent(s, rate({ status: 'rejected', five_hour: win('rejected', 1800000000000), seven_day: win('allowed', 1900000000000) }));
    expect(s.rejected_resets_at).toBe(1800400000000);
  });
  it('rejected_resets_at falls back to the overall resets_at only when no window is rejected', () => {
    const s = newSummary();
    ingestEvent(s, rate({ status: 'rejected', resets_at: 1800001000000, five_hour: win('allowed', 1), seven_day: null }));
    expect(s.rejected_resets_at).toBe(1800001000000);
    const t = newSummary();
    ingestEvent(t, rate({ status: 'allowed_warning', resets_at: 1800001000000 }));
    expect(t.rejected_resets_at).toBeNull();
  });
  it('usage is stored', () => {
    const s = newSummary();
    const u: UsageEvent = { type: 'usage', model: 'm', input_tokens: 1, cache_creation_tokens: 2, cache_read_tokens: 3, output_tokens: 4, cost_usd: 0.5 };
    ingestEvent(s, u);
    expect(s.usage).toEqual(u);
  });
  it('result is stored and its permission_denials are merged without duplicates', () => {
    const s = newSummary();
    ingestEvent(s, { type: 'permission_denied', tool_name: 'Bash', tool_use_id: 't1', reason_type: 'mode', message: 'no' });
    const r = result({ permission_denials: [{ tool_name: 'Bash', tool_use_id: 't1' }, { tool_name: 'Edit', tool_use_id: 't9' }] });
    ingestEvent(s, r);
    expect(s.result).toEqual(r);
    expect(s.denials).toEqual([{ tool_name: 'Bash', tool_use_id: 't1' }, { tool_name: 'Edit', tool_use_id: 't9' }]);
  });
  it('tool_use, tool_result, stderr and spawn_error change nothing', () => {
    const s = newSummary();
    ingestEvent(s, { type: 'tool_use', tool_use_id: 'a', name: 'Read', input_preview: '{}' });
    ingestEvent(s, { type: 'tool_result', tool_use_id: 'a', is_error: false, content_preview: '' });
    ingestEvent(s, { type: 'stderr', text: 'x' });
    ingestEvent(s, { type: 'spawn_error', code: null, message: 'm' });
    expect(s).toEqual(newSummary());
  });
});
