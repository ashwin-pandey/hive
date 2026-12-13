import type Database from 'better-sqlite3';
import type { Page, Reads, Tx } from '@orch/core/ports';
import type { Task, TaskId, RunId } from '@orch/core/types';
import { TaskState } from '@orch/core/enums';
import { buildSetClause } from '../build-set-clause';

export type TaskRepo =
  Pick<Reads, 'getTask' | 'listTasks' | 'pageTasks' | 'taskCounts'> & Pick<Tx, 'insertTasks' | 'updateTask'>;

/** Every column of table `task`, in table order. */
const COLS = [
  'id', 'run_id', 'n', 'title', 'phase', 'description', 'contract_json', 'state', 'wait_reason', 'wait_until',
  'needs_reason', 'attempt', 'infra_attempt', 'conflict_rounds', 'format_retries', 'last_failure', 'guidance',
  'branch', 'base_sha', 'merged_sha', 'created_at', 'updated_at',
] as const;

/** Columns a patch may change: everything except the identity columns. No JSON columns in `task`. */
const ALLOWED_PATCH_COLS: readonly string[] = COLS.filter((c) => c !== 'id' && c !== 'run_id' && c !== 'n');

const SELECT_COLS = COLS.join(', ');
const INSERT_SQL =
  `INSERT INTO task (${COLS.join(', ')}) VALUES (${COLS.map((c) => '@' + c).join(', ')})`;

export function createTaskRepo(raw: Database.Database): TaskRepo {
  const getStmt = raw.prepare(`SELECT ${SELECT_COLS} FROM task WHERE id = ?`);
  const listStmt = raw.prepare(`SELECT ${SELECT_COLS} FROM task WHERE run_id = ? ORDER BY n ASC`);
  const pageStmt = raw.prepare(`SELECT ${SELECT_COLS} FROM task WHERE run_id = ? ORDER BY n ASC LIMIT ? OFFSET ?`);
  const totalStmt = raw.prepare('SELECT COUNT(*) AS c FROM task WHERE run_id = ?');
  const countsStmt = raw.prepare('SELECT state, COUNT(*) AS c FROM task WHERE run_id = ? GROUP BY state');
  const insertStmt = raw.prepare(INSERT_SQL);
  const insertAll = raw.transaction((rows: Task[]) => {
    for (const row of rows) {
      const params: Record<string, unknown> = {};
      for (const col of COLS) {
        params[col] = (row as unknown as Record<string, unknown>)[col];
      }
      insertStmt.run(params);
    }
  });

  return {
    getTask(id: TaskId): Task | null {
      const row = getStmt.get(id) as Task | undefined;
      return row ?? null;
    },

    listTasks(runId: RunId): Task[] {
      return listStmt.all(runId) as Task[];
    },

    pageTasks(runId: RunId, a: { limit: number; offset: number }): Page<Task> {
      const items = pageStmt.all(runId, a.limit, a.offset) as Task[];
      const { c } = totalStmt.get(runId) as { c: number };
      return { items, total: c, limit: a.limit, offset: a.offset };
    },

    taskCounts(runId: RunId): Record<TaskState, number> {
      const out = {} as Record<TaskState, number>;
      for (const s of TaskState) out[s] = 0;
      for (const r of countsStmt.all(runId) as Array<{ state: TaskState; c: number }>) {
        out[r.state] = r.c;
      }
      return out;
    },

    insertTasks(rows: Task[]): void {
      if (rows.length === 0) return;
      insertAll(rows);
    },

    updateTask(id: TaskId, expected: TaskState, patch: Partial<Task>): boolean {
      const { sql, params } = buildSetClause(patch, ALLOWED_PATCH_COLS);
      if (sql === '') {
        const row = raw.prepare('SELECT 1 FROM task WHERE id = ? AND state = ?').get(id, expected);
        return row !== undefined;
      }
      const result = raw
        .prepare(`UPDATE task SET ${sql} WHERE id = ? AND state = ?`)
        .run(...params, id, expected);
      return result.changes === 1;
    },
  };
}
