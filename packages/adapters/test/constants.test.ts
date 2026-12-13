import { describe, expect, it } from 'vitest';
import * as c from '../src/constants';

describe('constants', () => {
  it('has the exact numeric values of the adapter spec', () => {
    expect(c.KILL_GRACE_MS).toBe(10000);
    expect(c.TIMEOUT_POLL_MS).toBe(1000);
    expect(c.RAW_CAP_BYTES).toBe(8388608);
    expect(c.LINE_MAX_BYTES).toBe(1048576);
    expect(c.STDERR_TAIL_BYTES).toBe(16384);
    expect(c.STDERR_EVENT_MAX).toBe(200);
    expect(c.STDERR_LINE_MAX).toBe(2000);
    expect(c.PREVIEW_MAX).toBe(500);
    expect(c.RESULT_TEXT_MAX).toBe(2000);
    expect(c.FINAL_TEXT_MAX).toBe(1048576);
    expect(c.PROMPT_MAX_BYTES).toBe(200000);
    expect(c.PROBE_TIMEOUT_MS).toBe(60000);
    expect(c.VERSION_TIMEOUT_MS).toBe(10000);
    expect(c.FIVE_HOURS_MS).toBe(18000000);
    expect(c.FAKE_PID_BASE).toBe(1000000);
  });

  it('ENV_OVERRIDE_PATTERN accepts only ORCH_*, TZ, LANG and LC_ALL', () => {
    for (const ok of ['ORCH_FAKE_SCENARIO', 'ORCH_A1', 'TZ', 'LANG', 'LC_ALL']) expect(c.ENV_OVERRIDE_PATTERN.test(ok)).toBe(true);
    for (const bad of ['GH_TOKEN', 'GITHUB_TOKEN', 'ANTHROPIC_API_KEY', 'orch_x', 'ORCH_', 'ORCH_a', 'TZ2', 'XORCH_A', 'PATH', '']) expect(c.ENV_OVERRIDE_PATTERN.test(bad)).toBe(false);
  });
});
