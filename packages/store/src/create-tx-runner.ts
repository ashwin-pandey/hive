import type Database from 'better-sqlite3';
import type { Db, Tx } from '@orch/core/ports';

interface Active {
  t: Tx;
  hooks: Array<() => void>;
}

function isThenable(v: unknown): v is PromiseLike<unknown> {
  return (
    (typeof v === 'object' || typeof v === 'function') &&
    v !== null &&
    typeof (v as { then?: unknown }).then === 'function'
  );
}

export function createTxRunner(raw: Database.Database, base: Omit<Tx, 'afterCommit'>): Db['tx'] {
  let active: Active | null = null;

  const abort = (): void => {
    try {
      if (raw.inTransaction) raw.exec('ROLLBACK');
    } finally {
      active = null;
    }
  };

  return <T>(fn: (t: Tx) => T): T => {
    if (active !== null) return fn(active.t);

    const hooks: Array<() => void> = [];
    const t: Tx = {
      ...base,
      afterCommit: (hook: () => void): void => {
        hooks.push(hook);
      },
    };
    raw.exec('BEGIN IMMEDIATE');
    active = { t, hooks };

    let result: T;
    try {
      result = fn(t);
    } catch (err) {
      abort();
      throw err;
    }

    if (isThenable(result)) {
      (result as unknown as Promise<unknown>).then(undefined, () => undefined);
      abort();
      throw new TypeError('db.tx callback must be synchronous');
    }

    try {
      raw.exec('COMMIT');
    } catch (err) {
      abort();
      throw err;
    }
    active = null;

    for (const hook of hooks) {
      try {
        hook();
      } catch {
        // ignored
      }
    }
    return result;
  };
}
