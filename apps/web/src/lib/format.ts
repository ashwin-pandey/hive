/** Turns a phase label into a URL/CSS-safe slug. Returns `other` when nothing remains. */
export function phaseSlug(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug === '' ? 'other' : slug;
}

/** Local wall-clock time as `HH:mm`, or an empty string for an unparseable ISO value. */
export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Human-readable age of `iso` relative to `nowMs`. Future times read as `just now`. */
export function relativeTime(iso: string, nowMs: number): string {
  const diff = nowMs - Date.parse(iso);
  if (diff < 45000) {
    return 'just now';
  }
  if (diff < 3600000) {
    const m = Math.max(1, Math.floor(diff / 60000));
    return `${m} min ago`;
  }
  if (diff < 86400000) {
    const h = Math.floor(diff / 3600000);
    return `${h} h ago`;
  }
  const d = Math.floor(diff / 86400000);
  return `${d} d ago`;
}

/** Converts a 0..1 ratio to a whole percent. */
export function percent(ratio: number): number {
  return Math.round(ratio * 100);
}
