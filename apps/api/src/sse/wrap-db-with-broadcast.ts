import type { Db, Tx } from '@orch/core/ports';
import type { EventRow } from '@orch/core/types';
import type { Broadcaster } from '../api-deps';

export function wrapDbWithBroadcast(db: Db, broadcaster: Broadcaster): Db {
  return {
    read: db.read,
    tx<T>(fn: (t: Tx) => T): T {
      return db.tx((t) => {
        const pending: EventRow[] = [];
        t.afterCommit(() => {
          for (const row of pending) broadcaster.publish(row);
        });
        const wrapped = new Proxy(t, {
          get(target, prop) {
            if (prop === 'insertEvent') {
              return (row: Omit<EventRow, 'id'>): number => {
                const id = target.insertEvent(row);
                pending.push({ ...row, id });
                return id;
              };
            }
            const value = Reflect.get(target, prop, target) as unknown;
            return typeof value === 'function'
              ? (value as (...a: unknown[]) => unknown).bind(target)
              : value;
          },
        });
        return fn(wrapped);
      });
    },
  };
}
