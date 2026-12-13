import { describe, expect, it } from 'vitest';
import { countSessionsInWindow } from '../../src/scheduler/count-sessions-in-window';
import type { ProfileId, WindowCountInput } from '../../src/types';

const NOW = 1_800_000_000_000;
const W = 18_000_000;
type Row = WindowCountInput['sessions'][number];
const s = (profile_id: ProfileId, started_at: number, exit_reason: Row['exit_reason'] = null): Row => ({ profile_id, started_at, exit_reason });

describe('countSessionsInWindow', () => {
  it('counts only the listed profiles and excludes a start exactly one window ago', () => {
    const sessions = [s('pf_aaaaaa', NOW - W), s('pf_aaaaaa', NOW - W + 1), s('pf_cccccc', NOW), s('pf_bbbbbb', NOW)];
    expect(countSessionsInWindow({ sessions, profile_ids: ['pf_aaaaaa', 'pf_cccccc'], now: NOW, window_ms: W })).toBe(2);
  });

  it('does not count spawn_failed sessions', () => {
    const sessions = [s('pf_aaaaaa', NOW - 1000, 'spawn_failed')];
    expect(countSessionsInWindow({ sessions, profile_ids: ['pf_aaaaaa'], now: NOW, window_ms: W })).toBe(0);
  });

  it('returns 0 for no sessions', () => {
    expect(countSessionsInWindow({ sessions: [], profile_ids: ['pf_aaaaaa'], now: NOW, window_ms: W })).toBe(0);
  });

  it('counts a session that starts in the future (clock skew)', () => {
    expect(countSessionsInWindow({ sessions: [s('pf_aaaaaa', NOW + 5)], profile_ids: ['pf_aaaaaa'], now: NOW, window_ms: W })).toBe(1);
  });

  it('counts running sessions (exit_reason null) and other exit reasons', () => {
    const sessions = [s('pf_aaaaaa', NOW - 10), s('pf_aaaaaa', NOW - 20, 'exited'), s('pf_aaaaaa', NOW - 30, 'timeout')];
    expect(countSessionsInWindow({ sessions, profile_ids: ['pf_aaaaaa'], now: NOW, window_ms: W })).toBe(3);
  });

  it('returns 0 when profile_ids is empty', () => {
    expect(countSessionsInWindow({ sessions: [s('pf_aaaaaa', NOW)], profile_ids: [], now: NOW, window_ms: W })).toBe(0);
  });
});
