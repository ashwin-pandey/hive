import type { EventRow } from '../api/types';

export function pushRing(ring: EventRow[], event: EventRow, max = 1000): EventRow[] {
  const next = [...ring, event];
  return next.length > max ? next.slice(next.length - max) : next;
}
