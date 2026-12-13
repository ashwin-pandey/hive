import type Database from 'better-sqlite3';
import type { Reads, Tx } from '@orch/core/ports';
import type { Plan, PlanBody, RunId } from '@orch/core/types';

export type PlanRepo = Pick<Reads, 'getLatestPlan' | 'listPlans' | 'getPlanByVersion'> & Pick<Tx, 'insertPlan'>;

/** Row shape of table `plan` as SQLite returns it (body is JSON text). */
interface PlanRow {
  id: string;
  run_id: string;
  version: number;
  body: string;
  created_at: number;
  approved_at: number | null;
}

function fromRow(row: PlanRow): Plan {
  return {
    id: row.id as Plan['id'],
    run_id: row.run_id as RunId,
    version: row.version,
    body: JSON.parse(row.body) as PlanBody,
    created_at: row.created_at,
    approved_at: row.approved_at,
  };
}

export function createPlanRepo(raw: Database.Database): PlanRepo {
  const latestStmt = raw.prepare(
    'SELECT id, run_id, version, body, created_at, approved_at FROM plan WHERE run_id = ? ORDER BY version DESC LIMIT 1',
  );
  const listStmt = raw.prepare(
    'SELECT id, run_id, version, body, created_at, approved_at FROM plan WHERE run_id = ? ORDER BY version ASC',
  );
  const byVersionStmt = raw.prepare(
    'SELECT id, run_id, version, body, created_at, approved_at FROM plan WHERE run_id = ? AND version = ?',
  );
  const insertStmt = raw.prepare(
    'INSERT INTO plan (id, run_id, version, body, created_at, approved_at) VALUES (@id, @run_id, @version, @body, @created_at, @approved_at)',
  );

  return {
    getLatestPlan(runId: RunId): Plan | null {
      const row = latestStmt.get(runId) as PlanRow | undefined;
      return row === undefined ? null : fromRow(row);
    },
    listPlans(runId: RunId): Plan[] {
      return (listStmt.all(runId) as PlanRow[]).map(fromRow);
    },
    getPlanByVersion(runId: RunId, version: number): Plan | null {
      const row = byVersionStmt.get(runId, version) as PlanRow | undefined;
      return row === undefined ? null : fromRow(row);
    },
    insertPlan(row: Plan): void {
      insertStmt.run({
        id: row.id,
        run_id: row.run_id,
        version: row.version,
        body: JSON.stringify(row.body),
        created_at: row.created_at,
        approved_at: row.approved_at,
      });
    },
  };
}
