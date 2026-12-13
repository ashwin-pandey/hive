import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ParsedLimit } from '@orch/core/ports';
import { computeLimitUntil } from '../src/compute-limit-until';

interface UntilCase { name: string; text: string; tz_offset_minutes: number; parsed: ParsedLimit | null; until_ms: number | null }
const fixture = JSON.parse(readFileSync(new URL('../fixtures/limit-messages.json', import.meta.url), 'utf8')) as { now_ms: number; until: UntilCase[] };
const NOW = fixture.now_ms;

describe('computeLimitUntil with a fixed offset', () => {
  it('uses now = 2026-12-13T10:00:00Z', () => {
    expect(NOW).toBe(Date.UTC(2026, 11, 13, 10, 0, 0));
  });

  for (const c of fixture.until.filter((x) => x.parsed !== null)) {
    it(`fixture: ${c.name}`, () => {
      expect(computeLimitUntil(c.parsed as ParsedLimit, NOW, c.tz_offset_minutes)).toBe(c.until_ms);
    });
  }

  const time = (hour: number, minute: number, extra: Partial<ParsedLimit> = {}): ParsedLimit => ({
    kind: 'session', hour, minute, weekday: null, month: null, day: null, epoch_ms: null, zone: null, ...extra,
  });

  it('returns the epoch when it is in the future and null when it is not', () => {
    expect(computeLimitUntil(time(0, 0, { epoch_ms: NOW + 1000, hour: null, minute: null }), NOW, 0)).toBe(NOW + 1000);
    expect(computeLimitUntil(time(0, 0, { epoch_ms: NOW, hour: null, minute: null }), NOW, 0)).toBeNull();
  });

  it('returns null when there is no hour and no epoch', () => {
    expect(computeLimitUntil(time(0, 0, { hour: null, minute: null }), NOW, 0)).toBeNull();
  });

  it('is strictly after now: a time equal to now moves to the next day', () => {
    expect(computeLimitUntil(time(10, 0), NOW, 0)).toBe(NOW + 86_400_000);
  });

  it('weekday today later than now is today, earlier is next week', () => {
    expect(computeLimitUntil(time(18, 0, { kind: 'weekly', weekday: 0 }), NOW, 0)).toBe(NOW + 8 * 3_600_000);
    expect(computeLimitUntil(time(9, 0, { kind: 'weekly', weekday: 0 }), NOW, 0)).toBe(NOW - 3_600_000 + 7 * 86_400_000);
  });

  it('is always above now and within 5 years plus a day for a grid of inputs', () => {
    for (let hour = 0; hour < 24; hour += 5) {
      for (let weekday = 0; weekday < 7; weekday += 2) {
        for (const tz of [-300, 0, 330]) {
          const v = computeLimitUntil(time(hour, 15, { kind: 'weekly', weekday }), NOW, tz);
          expect(v).not.toBeNull();
          expect(v as number).toBeGreaterThan(NOW);
          expect(v as number).toBeLessThanOrEqual(NOW + 5 * 366 * 86_400_000 + 86_400_000);
        }
      }
    }
  });
});

describe('computeLimitUntil in the machine timezone (no offset argument)', () => {
  const localOracle = (hour: number, minute: number): number => {
    const d = new Date(NOW);
    for (let k = 0; k <= 1; k++) {
      const c = new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, hour, minute, 0, 0).getTime();
      if (c > NOW) return c;
    }
    throw new Error('unreachable');
  };

  it('matches the next local occurrence of 3pm whatever the machine timezone is', () => {
    expect(computeLimitUntil(
      { kind: 'session', hour: 15, minute: 0, weekday: null, month: null, day: null, epoch_ms: null, zone: null }, NOW,
    )).toBe(localOracle(15, 0));
  });

  it('gives the Asia/Kolkata answer when TZ is Asia/Kolkata (skipped if the worker cannot change TZ)', () => {
    const saved = process.env.TZ;
    process.env.TZ = 'Asia/Kolkata';
    try {
      if (new Date(NOW).getTimezoneOffset() !== -330) return;
      const p: ParsedLimit = { kind: 'session', hour: 15, minute: 0, weekday: null, month: null, day: null, epoch_ms: null, zone: null };
      expect(computeLimitUntil(p, NOW)).toBe(Date.UTC(2026, 11, 14, 9, 30, 0));
    } finally {
      if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved;
    }
  });
});
