import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SessionWindowRow } from '@orch/core/ports';
import type { AccountId } from '@orch/core/types';
import { sessionsInWindow } from '../src/sessions-in-window';

interface WindowCase { name: string; now: number; window_ms: number; account_id: AccountId; sessions: SessionWindowRow[]; expected: number }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/limit-messages.json', import.meta.url), 'utf8')) as { window: WindowCase[] };

describe('sessionsInWindow', () => {
  it('reads 5 fixture cases', () => {
    expect(fixture.window.length).toBe(5);
  });

  for (const c of fixture.window) {
    it(`fixture: ${c.name}`, () => {
      expect(sessionsInWindow(c.sessions, c.account_id, c.now, c.window_ms)).toBe(c.expected);
    });
  }

  it('counts a running session (exit_reason null) and has no upper bound on started_at', () => {
    const rows: SessionWindowRow[] = [
      { account_id: 'a_aaaaaa', started_at: 1_000_000, exit_reason: null },
      { account_id: 'a_aaaaaa', started_at: 9_999_999, exit_reason: 'exited' },
    ];
    expect(sessionsInWindow(rows, 'a_aaaaaa', 1_000_500, 18_000_000)).toBe(2);
  });

  it('does not count a session that started exactly windowMs ago', () => {
    const rows: SessionWindowRow[] = [{ account_id: 'a_aaaaaa', started_at: 100, exit_reason: 'exited' }];
    expect(sessionsInWindow(rows, 'a_aaaaaa', 100 + 18_000_000, 18_000_000)).toBe(0);
    expect(sessionsInWindow(rows, 'a_aaaaaa', 100 + 17_999_999, 18_000_000)).toBe(1);
  });

  it('does not change the input array', () => {
    const rows: SessionWindowRow[] = [{ account_id: 'a_aaaaaa', started_at: 5, exit_reason: 'timeout' }];
    sessionsInWindow(rows, 'a_aaaaaa', 10, 100);
    expect(rows).toEqual([{ account_id: 'a_aaaaaa', started_at: 5, exit_reason: 'timeout' }]);
  });
});
