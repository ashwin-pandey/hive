import type Database from 'better-sqlite3';
import type { Reads } from '@orch/core/ports';
import type { RunId, Session } from '@orch/core/types';

export type SessionStatsRepo = Pick<Reads, 'listSessionsForScheduling' | 'sessionsUsed'>;

type SchedulingRow = Pick<Session, 'profile_id' | 'state' | 'started_at' | 'exit_reason'>;

interface CountRow {
  n: number;
}

const LIST_SESSIONS_FOR_SCHEDULING_SQL =
  'SELECT profile_id, state, started_at, exit_reason ' +
  'FROM session ' +
  'ORDER BY started_at ASC, id ASC';

const SESSIONS_USED_SQL =
  'SELECT COUNT(*) AS n ' +
  'FROM session ' +
  'WHERE run_id = ? ' +
  "AND role IN ('builder', 'qa') " +
  "AND (exit_reason IS NULL OR exit_reason <> 'spawn_failed')";

export function createSessionStatsRepo(raw: Database.Database): SessionStatsRepo {
  const listStmt = raw.prepare(LIST_SESSIONS_FOR_SCHEDULING_SQL);
  const usedStmt = raw.prepare(SESSIONS_USED_SQL);

  return {
    listSessionsForScheduling(): SchedulingRow[] {
      const rows = listStmt.all() as SchedulingRow[];
      return rows.map((row) => ({
        profile_id: row.profile_id,
        state: row.state,
        started_at: row.started_at,
        exit_reason: row.exit_reason,
      }));
    },
    sessionsUsed(runId: RunId): number {
      const row = usedStmt.get(runId) as CountRow | undefined;
      return row === undefined ? 0 : Number(row.n);
    },
  };
}
