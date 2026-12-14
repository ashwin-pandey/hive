import { describe, expect, it } from 'vitest';
import { parseAgyUsage, quotaGroup } from '../../src/antigravity/usage';

const TEXT = [
  'Gemini Models\tWeekly Limit Remaining\t54%\t2026-12-19T14:25:16Z',
  'Gemini Models\tFive Hour Limit Remaining\t78%\t2026-12-14T17:54:23Z',
  'Claude and GPT models\tWeekly Limit Remaining\t80%\t2026-12-20T14:56:49Z',
  'Claude and GPT models\tFive Hour Limit Remaining\t0%\t2026-12-14T20:09:21Z',
  '',
].join('\n');

describe('quotaGroup', () => {
  it('sends gemini models to the Gemini quota and others to the shared one', () => {
    expect(quotaGroup('gemini-4-carbon-high')).toBe('Gemini Models');
    expect(quotaGroup('claude-sonnet-5-5-low')).toBe('Claude and GPT models');
  });
});

describe('parseAgyUsage', () => {
  it('converts remaining percent to utilization with reset times for the Gemini group', () => {
    const e = parseAgyUsage(TEXT, 'gemini-4-carbon-low')!;
    expect(e.type).toBe('rate_limit');
    expect(e.five_hour!.utilization).toBeCloseTo(0.22);
    expect(e.five_hour!.resets_at).toBe(Date.parse('2026-12-14T17:54:23Z'));
    expect(e.seven_day!.utilization).toBeCloseTo(0.46);
    expect(e.status).toBe('allowed');
    expect(e.resets_at).toBeNull();
  });
  it('is rejected, with the reset time, when a window has nothing left', () => {
    const e = parseAgyUsage(TEXT, 'claude-sonnet-5-5-low')!;
    expect(e.status).toBe('rejected');
    expect(e.five_hour!.status).toBe('rejected');
    expect(e.rate_limit_type).toBe('five_hour');
    expect(e.resets_at).toBe(Date.parse('2026-12-14T20:09:21Z'));
  });
  it('warns at 15 percent or less remaining', () => {
    const e = parseAgyUsage('Gemini Models\tFive Hour Limit Remaining\t12%\t2026-12-14T17:54:23Z', 'gemini-x')!;
    expect(e.status).toBe('allowed_warning');
  });
  it('returns null when the group is missing or the text is not usage', () => {
    expect(parseAgyUsage('Error: Please sign in', 'gemini-x')).toBeNull();
    expect(parseAgyUsage('Other\tFive Hour Limit Remaining\t50%\t2026-12-14T17:54:23Z', 'gemini-x')).toBeNull();
  });
});
