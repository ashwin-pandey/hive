import { describe, expect, it } from 'vitest';
import { newSummary } from '../../src/claude/new-summary';

describe('newSummary', () => {
  it('returns an empty accumulator', () => {
    const s = newSummary();
    expect(s.provider_session_id).toBeNull();
    expect(s.model).toBeNull();
    expect(s.result).toBeNull();
    expect(s.usage).toBeNull();
    expect(s.latest_rate).toBeNull();
    expect(s.worst_rate_status).toBeNull();
    expect(s.rejected_resets_at).toBeNull();
    expect(s.final_text).toBeNull();
    expect(s.denials).toEqual([]);
    expect(s.msgUsage.size).toBe(0);
  });
  it('returns independent objects on every call', () => {
    const a = newSummary();
    const b = newSummary();
    a.denials.push({ tool_name: 'Bash', tool_use_id: 't1' });
    a.msgUsage.set('m1', { input: 1, cc: 2, cr: 3, out: 4 });
    expect(b.denials).toEqual([]);
    expect(b.msgUsage.size).toBe(0);
  });
});
