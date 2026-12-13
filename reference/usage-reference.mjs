// Reference implementation of the usage parsers (usage-spec.md). Zero dependencies.
const WD = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
export const FALLBACK_LIMIT_MS = 1_800_000;
const RATE_ORDER = { allowed: 0, allowed_warning: 1, rejected: 2 };

const TIME_RE = /^(?:(?<wd>sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*(?:at\s+)?)?(?:(?<mon>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?<day>\d{1,2})(?:st|nd|rd|th)?,?\s*(?:at\s+)?)?(?<h>\d{1,2})(?::(?<m>\d{2}))?\s*(?<ap>[ap])\.?m\b\.?/i;

function parseLine(line) {
  const t = line.replace(/^[\s"'`*_>]+|[\s"'`*_]+$/g, '');
  if (!/limit/i.test(t)) return null;
  const weeklyWords = /\b(weekly|7-day|7 day|seven-day|seven day)\b/i.test(t);
  const sessionWords = /\b(5-hour|5 hour|five-hour|five hour|session)\b/i.test(t);
  const epoch = /\|\s*(\d{10}|\d{13})\s*$/.exec(t);
  if (epoch) {
    const v = Number(epoch[1]);
    return { kind: weeklyWords ? 'weekly' : sessionWords ? 'session' : 'unknown', hour: null, minute: null, weekday: null, month: null, day: null, epoch_ms: epoch[1].length === 10 ? v * 1000 : v, zone: null };
  }
  const r = /\bresets?\b\s*(?:at\b|on\b|:)?\s*/i.exec(t);
  if (!r) return null;
  let tail = t.slice(r.index + r[0].length);
  let zone = null;
  const z = /\(([^)]*)\)/.exec(tail);
  if (z) { zone = z[1].trim() || null; tail = tail.slice(0, z.index) + ' ' + tail.slice(z.index + z[0].length); }
  const m = TIME_RE.exec(tail.trim());
  if (!m) return null;
  const g = m.groups;
  const h12 = Number(g.h);
  const minute = g.m === undefined ? 0 : Number(g.m);
  if (h12 < 1 || h12 > 12 || minute > 59) return null;
  const pm = g.ap.toLowerCase() === 'p';
  const hour = (h12 % 12) + (pm ? 12 : 0);
  const weekday = g.wd ? WD[g.wd.toLowerCase()] : null;
  const month = g.mon ? MON[g.mon.toLowerCase()] : null;
  const day = g.day ? Number(g.day) : null;
  if (day !== null && (day < 1 || day > 31)) return null;
  const kind = weeklyWords ? 'weekly' : sessionWords ? 'session' : (weekday !== null || month !== null) ? 'weekly' : 'session';
  return { kind, hour, minute, weekday, month, day, epoch_ms: null, zone };
}

export function parseLimitMessage(text) {
  if (typeof text !== 'string') return null;
  for (const line of text.split(/\r?\n/)) { const p = parseLine(line); if (p) return p; }
  return null;
}

export function computeLimitUntil(p, now, tz) {
  if (p.epoch_ms !== null) return p.epoch_ms > now ? p.epoch_ms : null;
  if (p.hour === null) return null;
  const local = tz === undefined;
  const fields = local ? (() => { const d = new Date(now); return { y: d.getFullYear(), mo: d.getMonth(), d: d.getDate() }; })()
                        : (() => { const d = new Date(now + tz * 60000); return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate() }; })();
  const make = (y, mo, d) => local ? new Date(y, mo, d, p.hour, p.minute, 0, 0).getTime() : Date.UTC(y, mo, d, p.hour, p.minute, 0, 0) - tz * 60000;
  const dow = (y, mo, d) => local ? new Date(y, mo, d).getDay() : new Date(Date.UTC(y, mo, d)).getUTCDay();
  const validDate = (y, mo, d) => local ? (() => { const x = new Date(y, mo, d); return x.getMonth() === mo && x.getDate() === d; })()
                                        : (() => { const x = new Date(Date.UTC(y, mo, d)); return x.getUTCMonth() === mo && x.getUTCDate() === d; })();
  if (p.month !== null && p.day !== null) {
    for (let y = fields.y; y <= fields.y + 4; y++) {
      if (!validDate(y, p.month - 1, p.day)) continue;
      const c = make(y, p.month - 1, p.day);
      if (c > now) return c;
    }
    return null;
  }
  const span = p.weekday !== null ? 7 : 1;
  for (let k = 0; k <= span; k++) {
    if (p.weekday !== null && dow(fields.y, fields.mo, fields.d + k) !== p.weekday) continue;
    const c = make(fields.y, fields.mo, fields.d + k);
    if (c > now) return c;
  }
  return null;
}

function parseWindow(w, nowUnused) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return null;
  if (typeof w.utilization !== 'number' || !Number.isFinite(w.utilization)) return null;
  const utilization = Math.min(1, Math.max(0, w.utilization));
  let resets_at = null;
  if (typeof w.resetsAt === 'number' && Number.isFinite(w.resetsAt) && w.resetsAt > 0) resets_at = Math.round(w.resetsAt >= 1e11 ? w.resetsAt : w.resetsAt * 1000);
  const status = typeof w.status === 'string' && w.status in RATE_ORDER ? w.status : null;
  return { utilization, resets_at, status };
}

export function parseRateLimitEvent(obj) {
  if (!obj || typeof obj !== 'object' || obj.type !== 'rate_limit_event') return null;
  const info = obj.rate_limit_info;
  if (!info || typeof info !== 'object' || Array.isArray(info)) return null;
  const uw = info.unifiedWindows && typeof info.unifiedWindows === 'object' ? info.unifiedWindows : {};
  let five_hour = parseWindow(uw.five_hour);
  let seven_day = parseWindow(uw.seven_day);
  if (info.rateLimitType === 'five_hour' && !five_hour) five_hour = parseWindow(info);
  if (info.rateLimitType === 'seven_day' && !seven_day) seven_day = parseWindow(info);
  let worst = null;
  for (const s of [info.status, five_hour?.status, seven_day?.status]) {
    if (typeof s === 'string' && s in RATE_ORDER && (worst === null || RATE_ORDER[s] > RATE_ORDER[worst])) worst = s;
  }
  if (!five_hour && !seven_day && worst === null) return null;
  return { five_hour, seven_day, rate_status: worst };
}

export function sessionsInWindow(sessions, accountId, now, windowMs) {
  return sessions.filter((s) => s.account_id === accountId && s.exit_reason !== 'spawn_failed' && s.started_at > now - windowMs).length;
}

export function resolveLimitUntil({ rate, parsed, now, tz }) {
  if (rate) {
    const rejected = [rate.five_hour, rate.seven_day].filter((w) => w && w.status === 'rejected' && w.resets_at !== null && w.resets_at > now);
    if (rejected.length) return { limit_until: Math.max(...rejected.map((w) => w.resets_at)), source: 'rate_event' };
  }
  if (parsed) { const v = computeLimitUntil(parsed, now, tz); if (v !== null) return { limit_until: v, source: 'message' }; }
  return { limit_until: now + FALLBACK_LIMIT_MS, source: 'fallback' };
}
