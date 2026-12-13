import type { ParsedLimit } from '@orch/core/ports';
import type { EpochMs } from '@orch/core/types';

const MS_PER_MINUTE = 60_000;

interface CalendarDate { y: number; mo: number; d: number }

/**
 * Next reset time strictly after `now`, or null (usage-spec.md section 2).
 * tzOffsetMinutes: minutes east of UTC, fixed for the whole computation (tests only).
 * When undefined, the machine's local timezone is used (production).
 */
export function computeLimitUntil(parsed: ParsedLimit, now: EpochMs, tzOffsetMinutes?: number): EpochMs | null {
  if (parsed.epoch_ms !== null) return parsed.epoch_ms > now ? parsed.epoch_ms : null;
  const hour = parsed.hour;
  if (hour === null) return null;
  const minute = parsed.minute ?? 0;

  const local = tzOffsetMinutes === undefined;
  const tz = tzOffsetMinutes ?? 0;

  const makeTime = (c: CalendarDate): EpochMs =>
    local
      ? new Date(c.y, c.mo, c.d, hour, minute, 0, 0).getTime()
      : Date.UTC(c.y, c.mo, c.d, hour, minute, 0, 0) - tz * MS_PER_MINUTE;

  const weekdayOf = (c: CalendarDate): number =>
    local ? new Date(c.y, c.mo, c.d).getDay() : new Date(Date.UTC(c.y, c.mo, c.d)).getUTCDay();

  const isRealDate = (c: CalendarDate): boolean => {
    if (local) {
      const x = new Date(c.y, c.mo, c.d);
      return x.getMonth() === c.mo && x.getDate() === c.d;
    }
    const x = new Date(Date.UTC(c.y, c.mo, c.d));
    return x.getUTCMonth() === c.mo && x.getUTCDate() === c.d;
  };

  // Today's calendar date in the chosen timezone.
  const today: CalendarDate = local
    ? (() => {
        const x = new Date(now);
        return { y: x.getFullYear(), mo: x.getMonth(), d: x.getDate() };
      })()
    : (() => {
        const x = new Date(now + tz * MS_PER_MINUTE);
        return { y: x.getUTCFullYear(), mo: x.getUTCMonth(), d: x.getUTCDate() };
      })();

  // Month and day present: the first real date at or after this year, within 4 years, that is still ahead.
  if (parsed.month !== null && parsed.day !== null) {
    const mo = parsed.month - 1;
    for (let y = today.y; y <= today.y + 4; y++) {
      const c: CalendarDate = { y, mo, d: parsed.day };
      if (!isRealDate(c)) continue;
      const t = makeTime(c);
      if (t > now) return t;
    }
    return null;
  }

  // Weekday present: the next matching day within 7 days (today included).
  if (parsed.weekday !== null) {
    for (let k = 0; k <= 7; k++) {
      const c: CalendarDate = { y: today.y, mo: today.mo, d: today.d + k };
      if (weekdayOf(c) !== parsed.weekday) continue;
      const t = makeTime(c);
      if (t > now) return t;
    }
    return null;
  }

  // Time only: today, then tomorrow.
  for (let k = 0; k <= 1; k++) {
    const t = makeTime({ y: today.y, mo: today.mo, d: today.d + k });
    if (t > now) return t;
  }
  return null;
}
