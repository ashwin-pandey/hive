import type Database from 'better-sqlite3';
import type { Page, Reads, Tx } from '@orch/core/ports';
import type { Finding, TaskId } from '@orch/core/types';

export type FindingRepo = Pick<Reads, 'listFindings' | 'pageFindings'> & Pick<Tx, 'insertFinding'>;

// Constant lists: the only source of table and column names in this file.
const TABLE = 'finding';
const COLUMNS = ['id', 'run_id', 'task_id', 'session_id', 'severity', 'file', 'line', 'reason', 'created_at'] as const;
const INSERT_COLUMNS = ['run_id', 'task_id', 'session_id', 'severity', 'file', 'line', 'reason', 'created_at'] as const;
const SELECT_LIST = COLUMNS.join(', ');

export function createFindingRepo(raw: Database.Database): FindingRepo {
  const insertStmt = raw.prepare(
    `INSERT INTO ${TABLE} (${INSERT_COLUMNS.join(', ')}) VALUES (${INSERT_COLUMNS.map((c) => '@' + c).join(', ')})`,
  );
  const listStmt = raw.prepare(
    `SELECT ${SELECT_LIST} FROM ${TABLE} WHERE task_id = ? ORDER BY id ASC`,
  );
  const pageStmt = raw.prepare(
    `SELECT ${SELECT_LIST} FROM ${TABLE} WHERE task_id = ? ORDER BY id ASC LIMIT ? OFFSET ?`,
  );
  const countStmt = raw.prepare(`SELECT COUNT(*) AS n FROM ${TABLE} WHERE task_id = ?`);

  return {
    insertFinding(row: Omit<Finding, 'id'>): number {
      const result = insertStmt.run({
        run_id: row.run_id,
        task_id: row.task_id,
        session_id: row.session_id,
        severity: row.severity,
        file: row.file,
        line: row.line,
        reason: row.reason,
        created_at: row.created_at,
      });
      return Number(result.lastInsertRowid);
    },

    listFindings(taskId: TaskId): Finding[] {
      return listStmt.all(taskId) as Finding[];
    },

    pageFindings(taskId: TaskId, a: { limit: number; offset: number }): Page<Finding> {
      const items = pageStmt.all(taskId, a.limit, a.offset) as Finding[];
      const counted = countStmt.get(taskId) as { n: number };
      return { items, total: counted.n, limit: a.limit, offset: a.offset };
    },
  };
}
