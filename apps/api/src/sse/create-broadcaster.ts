import type { EventRow } from '@orch/core/types';
import type { Broadcaster } from '../api-deps';

/** In-process fan-out of committed events. No timers, no I/O. */
export function createBroadcaster(): Broadcaster {
  const subscribers = new Set<(row: EventRow) => void>();
  return {
    publish(row) {
      // Iterate over a copy so a subscriber may unsubscribe (itself or others) during publish.
      for (const fn of [...subscribers]) fn(row);
    },
    subscribe(fn) {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    count: () => subscribers.size,
  };
}
