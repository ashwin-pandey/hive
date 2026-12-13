import type Database from 'better-sqlite3';
import type { Page, Reads, Tx } from '@orch/core/ports';
import type { CheckResult, TaskId } from '@orch/core/types';

export type CheckResultRepo = Pick<Reads, 'listChecks' | 'pageChecks'> & Pick<Tx, 'insertCheckResult'>;

const COLS = [
  'id', 'run_id', 'task_id', 'session_id', 'attempt', 'kind', 'check_id', 'label', 'status',
  'exit_code', 'duration_ms', 'output_tail', 'created_at',
] as const;

const INSERT_COLS = COLS.filter((c) => c !== 'id');

const COLS_SQL = COLS.join(', ');
const INSERT_COLS_SQL = INSERT_COLS.join(', ');
const NAMED_PARAMS = INSERT_COLS.map((c) => '@' + c).join(', ');
const ORDER_SQL = 'ORDER BY id ASC';

export function createCheckResultRepo(raw: Database.Database): CheckResultRepo {
  const insert = raw.prepare(`INSERT INTO check_result (${INSERT_COLS_SQL}) VALUES (${NAMED_PARAMS})`);
  const selectByAttempt = raw.prepare(
    `SELECT ${COLS_SQL} FROM check_result WHERE task_id = ? AND attempt = ? ${ORDER_SQL}`,
  );
  const selectPage = raw.prepare(
    `SELECT ${COLS_SQL} FROM check_result WHERE task_id = ? ${ORDER_SQL} LIMIT ? OFFSET ?`,
  );
  const countByTask = raw.prepare('SELECT COUNT(*) AS n FROM check_result WHERE task_id = ?');

  return {
    insertCheckResult(row: Omit<CheckResult, 'id'>): number {
      const result = insert.run({
        run_id: row.run_id,
        task_id: row.task_id,
        session_id: row.session_id,
        attempt: row.attempt,
        kind: row.kind,
        check_id: row.check_id,
        label: row.label,
        status: row.status,
        exit_code: row.exit_code,
        duration_ms: row.duration_ms,
        output_tail: row.output_tail,
        created_at: row.created_at,
      });
      return Number(result.lastInsertRowid);
    },

    listChecks(taskId: TaskId, attempt: number): CheckResult[] {
      return selectByAttempt.all(taskId, attempt) as CheckResult[];
    },

    pageChecks(taskId: TaskId, a: { limit: number; offset: number }): Page<CheckResult> {
      const items = selectPage.all(taskId, a.limit, a.offset) as CheckResult[];
      const total = (countByTask.get(taskId) as { n: number }).n;
      return { items, total, limit: a.limit, offset: a.offset };
    },
  };
}
