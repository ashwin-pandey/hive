import { describe, expect, it } from 'vitest';
import { formatClock, percent, phaseSlug, relativeTime } from '../../src/lib/format';

describe('phaseSlug', () => {
  it('lowercases and dashes non-alphanumerics', () => {
    expect(phaseSlug('Backend')).toBe('backend');
    expect(phaseSlug('Phase 2: API & Docs')).toBe('phase-2-api-docs');
  });
  it('trims leading and trailing dashes', () => {
    expect(phaseSlug('  --Tests!! ')).toBe('tests');
  });
  it('uses other for empty or symbol-only labels', () => {
    expect(phaseSlug('')).toBe('other');
    expect(phaseSlug('***')).toBe('other');
  });
});

describe('formatClock', () => {
  it('formats local HH:mm with zero padding', () => {
    const d = new Date(2026, 11, 13, 7, 5, 9);
    expect(formatClock(d.toISOString())).toBe('07:05');
    const e = new Date(2026, 11, 13, 23, 59, 0);
    expect(formatClock(e.toISOString())).toBe('23:59');
  });
  it('returns an empty string for an unparseable value', () => {
    expect(formatClock('not a date')).toBe('');
  });
});

describe('relativeTime', () => {
  const now = Date.parse('2026-12-13T10:00:00.000Z');
  it('says just now under 45 seconds', () => {
    expect(relativeTime('2026-12-13T09:59:30.000Z', now)).toBe('just now');
  });
  it('uses minutes, hours and days', () => {
    expect(relativeTime('2026-12-13T09:55:00.000Z', now)).toBe('5 min ago');
    expect(relativeTime('2026-12-13T07:00:00.000Z', now)).toBe('3 h ago');
    expect(relativeTime('2026-12-10T10:00:00.000Z', now)).toBe('3 d ago');
  });
  it('treats a future time as just now', () => {
    expect(relativeTime('2026-12-13T10:05:00.000Z', now)).toBe('just now');
  });
});

describe('percent', () => {
  it('rounds a 0..1 ratio to a whole percent', () => {
    expect(percent(0.42)).toBe(42);
    expect(percent(0.855)).toBe(86);
    expect(percent(1)).toBe(100);
    expect(percent(0)).toBe(0);
  });
});
