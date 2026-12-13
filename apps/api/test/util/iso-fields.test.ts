import { describe, it, expect } from 'vitest';
import { toIso, withIso } from '../../src/util/iso-fields';

describe('toIso', () => {
  it('formats epoch ms as ISO 8601 UTC with milliseconds', () => {
    expect(toIso(1797153330000)).toBe('2026-12-13T09:15:30.000Z');
    expect(toIso(0)).toBe('1970-01-01T00:00:00.000Z');
    expect(toIso(1797153330123)).toBe('2026-12-13T09:15:30.123Z');
  });
});

describe('withIso', () => {
  const row = { id: 'x', created_at: 1797153330000, ended_at: null as number | null, n: 5 };
  it('converts the listed numeric keys and leaves other keys alone', () => {
    expect(withIso(row, ['created_at', 'ended_at'])).toEqual({ id: 'x', created_at: '2026-12-13T09:15:30.000Z', ended_at: null, n: 5 });
  });
  it('converts a non-null nullable key', () => {
    expect(withIso({ ...row, ended_at: 0 }, ['ended_at']).ended_at).toBe('1970-01-01T00:00:00.000Z');
  });
  it('does not convert keys that are not listed and does not mutate the input', () => {
    const out = withIso(row, ['created_at']);
    expect(out.n).toBe(5);
    expect(row.created_at).toBe(1797153330000);
  });
});
