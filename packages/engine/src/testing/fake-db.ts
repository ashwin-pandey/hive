import type { Db, Tx } from '@orch/core/ports';
import { createFakeReads } from './fake-reads';
import { createFakeTables, restoreTables, snapshotTables } from './fake-tables';
import type { FakeTables } from './fake-tables';

export interface FakeDb extends Db { tables: FakeTables }

function nextId(rows: ReadonlyArray<{ id: number }>): number {
  let max = 0;
  for (const r of rows) if (r.id > max) max = r.id;
  return max + 1;
}

export function createFakeDb(tables: FakeTables = createFakeTables()): FakeDb {
  const read = createFakeReads(tables);
  let open = false;

  const cas = <S extends string, R extends { state: S }>(
    map: Map<string, R>, id: string, expected: S, patch: Partial<R>,
  ): boolean => {
    const row = map.get(id);
    if (!row || row.state !== expected) return false;
    Object.assign(row, patch);
    return true;
  };

  const insertUnique = <R extends { id: string }>(map: Map<string, R>, row: R): void => {
    if (map.has(row.id)) throw new Error('duplicate');
    map.set(row.id, row);
  };

  const makeTx = (callbacks: Array<() => void>): Tx => ({
    ...read,
    updateTask: (id, expected, patch) => cas(tables.tasks as Map<string, never>, id, expected as never, patch as never),
    updateRun: (id, expected, patch) => cas(tables.runs as Map<string, never>, id, expected as never, patch as never),
    updateSession: (id, expected, patch) => cas(tables.sessions as Map<string, never>, id, expected as never, patch as never),
    updateAccount: (id, patch) => {
      const row = tables.accounts.get(id);
      if (!row) throw new Error('missing account');
      Object.assign(row, patch);
    },
    insertRun: (row) => insertUnique(tables.runs as Map<string, typeof row>, row),
    insertSession: (row) => insertUnique(tables.sessions as Map<string, typeof row>, row),
    insertPlan: (row) => insertUnique(tables.plans as Map<string, typeof row>, row),
    insertAccount: (row) => insertUnique(tables.accounts as Map<string, typeof row>, row),
    insertProfile: (row) => insertUnique(tables.profiles as Map<string, typeof row>, row),
    insertTasks: (rows) => { for (const r of rows) tables.tasks.set(r.id, r); },
    insertTaskDeps: (rows) => { for (const r of rows) tables.taskDeps.push(r); },
    insertCheckResult: (row) => {
      const id = nextId(tables.checks);
      tables.checks.push({ ...row, id });
      return id;
    },
    insertFinding: (row) => {
      const id = nextId(tables.findings);
      tables.findings.push({ ...row, id });
      return id;
    },
    insertEvent: (row) => {
      const id = nextId(tables.events);
      tables.events.push({ ...row, id });
      return id;
    },
    insertIdempotency: (row) => { tables.idempotency.set(row.key, row); },
    deleteIdempotencyBefore: (ms) => {
      let n = 0;
      for (const [k, v] of [...tables.idempotency]) {
        if (v.created_at < ms) { tables.idempotency.delete(k); n++; }
      }
      return n;
    },
    upsertSetting: (key, value) => {
      (tables.settings as unknown as Record<string, unknown>)[key] = value;
    },
    upsertRepoPolicy: (row) => { tables.repoPolicies.set(row.repo, row); },
    deleteAccount: (id) => { tables.accounts.delete(id); },
    updateProfile: (id, patch) => {
      const row = tables.profiles.get(id);
      if (row) Object.assign(row, patch);
    },
    deleteProfile: (id) => { tables.profiles.delete(id); },
    afterCommit: (fn) => { callbacks.push(fn); },
  });

  return {
    tables,
    read,
    tx<T>(fn: (t: Tx) => T): T {
      if (open) throw new Error('nested transaction');
      const snapshot = snapshotTables(tables);
      const callbacks: Array<() => void> = [];
      open = true;
      let result: T;
      try {
        result = fn(makeTx(callbacks));
        if (result !== null && result !== undefined && typeof (result as { then?: unknown }).then === 'function') {
          throw new TypeError('tx function must be synchronous');
        }
      } catch (err) {
        restoreTables(tables, snapshot);
        open = false;
        throw err;
      }
      open = false;
      for (const cb of callbacks) cb();
      return result;
    },
  };
}
