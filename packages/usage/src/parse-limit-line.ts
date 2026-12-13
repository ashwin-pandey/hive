import type { ParsedLimit } from '@orch/core/ports';

// Port of parseLine in reference/usage-reference.mjs (usage-spec.md section 1, steps 2 to 9).
// Never throws: every failure path returns null.

const WEEKLY_WORDS = /\b(weekly|7-day|7 day|seven-day|seven day)\b/i;
const SESSION_WORDS = /\b(5-hour|5 hour|five-hour|five hour|session)\b/i;
const EPOCH_TAIL = /\|\s*(\d{10}|\d{13})\s*$/;
const RESETS_WORD = /\bresets?\b\s*(?:at\b|on\b|:)?\s*/i;
const PAREN_GROUP = /\(([^)]*)\)/;
const TIME_RE = /^(?:(?<wd>sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*(?:at\s+)?)?(?:(?<mon>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?<day>\d{1,2})(?:st|nd|rd|th)?,?\s*(?:at\s+)?)?(?<h>\d{1,2})(?::(?<m>\d{2}))?\s*(?<ap>[ap])\.?m\b\.?/i;

const WEEKDAYS: Record<string, number | undefined> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MONTHS: Record<string, number | undefined> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

interface TimeGroups {
  wd?: string;
  mon?: string;
  day?: string;
  h?: string;
  m?: string;
  ap?: string;
}

export function parseLimitLine(line: string): ParsedLimit | null {
  const t = line.replace(/^[ \t"'`*_>]+|[ \t"'`*_]+$/g, '');
  if (!/limit/i.test(t)) return null;

  const weekly = WEEKLY_WORDS.test(t);
  const session = SESSION_WORDS.test(t);

  const epoch = EPOCH_TAIL.exec(t);
  if (epoch) {
    const digits = epoch[1] ?? '';
    const n = Number(digits);
    const kind: ParsedLimit['kind'] = weekly ? 'weekly' : session ? 'session' : 'unknown';
    return {
      kind,
      hour: null,
      minute: null,
      weekday: null,
      month: null,
      day: null,
      epoch_ms: digits.length === 10 ? n * 1000 : n,
      zone: null,
    };
  }

  const resets = RESETS_WORD.exec(t);
  if (!resets) return null;
  let tail = t.slice(resets.index + resets[0].length);

  let zone: string | null = null;
  const paren = PAREN_GROUP.exec(tail);
  if (paren) {
    const inner = (paren[1] ?? '').trim();
    zone = inner === '' ? null : inner;
    tail = tail.slice(0, paren.index) + ' ' + tail.slice(paren.index + paren[0].length);
  }

  const match = TIME_RE.exec(tail.trim());
  if (!match) return null;
  const g = (match.groups ?? {}) as TimeGroups;

  const h12 = Number(g.h ?? '');
  if (!Number.isInteger(h12) || h12 < 1 || h12 > 12) return null;
  const minute = g.m === undefined ? 0 : Number(g.m);
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const pm = (g.ap ?? '').toLowerCase() === 'p';
  const hour = (h12 % 12) + (pm ? 12 : 0);

  const weekday = g.wd === undefined ? null : (WEEKDAYS[g.wd.slice(0, 3).toLowerCase()] ?? null);
  const month = g.mon === undefined ? null : (MONTHS[g.mon.slice(0, 3).toLowerCase()] ?? null);
  const day = g.day === undefined ? null : Number(g.day);
  if (day !== null && (!Number.isInteger(day) || day < 1 || day > 31)) return null;

  const kind: ParsedLimit['kind'] = weekly
    ? 'weekly'
    : session
      ? 'session'
      : weekday !== null || month !== null
        ? 'weekly'
        : 'session';

  return { kind, hour, minute, weekday, month, day, epoch_ms: null, zone };
}
