import type Database from 'better-sqlite3';
import type { Reads, Tx } from '@orch/core/ports';
import type { EventRow, RunId, SessionId, TaskId } from '@orch/core/types';
import type { EventKind } from '@orch/core/enums';

export type EventRepo = Pick<Reads, 'listEventsAfter' | 'newestEventId'> & Pick<Tx, 'insertEvent'>;

const EVENT_COLUMNS = 'id, run_id, task_id, session_id, ts, kind, payload';

interface EventDbRow {
  id: number;
  run_id: string | null;
  task_id: string | null;
  session_id: string | null;
  ts: number;
  kind: string;
  payload: string;
}

function toEventRow(r: EventDbRow): EventRow {
  return {
    id: r.id,
    run_id: r.run_id as RunId | null,
    task_id: r.task_id as TaskId | null,
    session_id: r.session_id as SessionId | null,
    ts: r.ts,
    kind: r.kind as EventKind,
    payload: JSON.parse(r.payload) as Record<string, unknown>,
  };
}

export function createEventRepo(raw: Database.Database): EventRepo {
  const insertStmt = raw.prepare(
    'INSERT INTO event (run_id, task_id, session_id, ts, kind, payload) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const listAllStmt = raw.prepare(
    `SELECT ${EVENT_COLUMNS} FROM event WHERE id > ? ORDER BY id ASC LIMIT ?`,
  );
  const listRunStmt = raw.prepare(
    `SELECT ${EVENT_COLUMNS} FROM event WHERE id > ? AND run_id = ? ORDER BY id ASC LIMIT ?`,
  );
  const newestStmt = raw.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM event');

  return {
    insertEvent(row: Omit<EventRow, 'id'>): number {
      const result = insertStmt.run(
        row.run_id,
        row.task_id,
        row.session_id,
        row.ts,
        row.kind,
        JSON.stringify(row.payload),
      );
      return Number(result.lastInsertRowid);
    },

    listEventsAfter(a: { after: number; run_id?: RunId; limit: number }): EventRow[] {
      const rows =
        a.run_id === undefined
          ? (listAllStmt.all(a.after, a.limit) as EventDbRow[])
          : (listRunStmt.all(a.after, a.run_id, a.limit) as EventDbRow[]);
      return rows.map(toEventRow);
    },

    newestEventId(): number {
      const row = newestStmt.get() as { m: number } | undefined;
      return row?.m ?? 0;
    },
  };
}
