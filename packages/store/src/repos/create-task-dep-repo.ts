import type Database from 'better-sqlite3';
import type { Reads, Tx } from '@orch/core/ports';
import type { RunId, TaskDep, TaskId } from '@orch/core/types';

export type TaskDepRepo = Pick<Reads, 'listTaskDeps'> & Pick<Tx, 'insertTaskDeps'>;

interface TaskDepRow {
  task_id: string;
  depends_on: string;
}

const LIST_TASK_DEPS_SQL =
  'SELECT d.task_id, d.depends_on ' +
  'FROM task_dep d ' +
  'JOIN task t ON t.id = d.task_id ' +
  'JOIN task u ON u.id = d.depends_on ' +
  'WHERE t.run_id = ? ' +
  'ORDER BY t.n ASC, u.n ASC';

const INSERT_TASK_DEP_SQL = 'INSERT INTO task_dep (task_id, depends_on) VALUES (?, ?)';

export function createTaskDepRepo(raw: Database.Database): TaskDepRepo {
  const listStmt = raw.prepare(LIST_TASK_DEPS_SQL);
  const insertStmt = raw.prepare(INSERT_TASK_DEP_SQL);
  const insertAll = raw.transaction((rows: TaskDep[]): void => {
    for (const row of rows) {
      insertStmt.run(row.task_id, row.depends_on);
    }
  });

  return {
    listTaskDeps(runId: RunId): TaskDep[] {
      const rows = listStmt.all(runId) as TaskDepRow[];
      return rows.map((row) => ({ task_id: row.task_id as TaskId, depends_on: row.depends_on as TaskId }));
    },
    insertTaskDeps(rows: TaskDep[]): void {
      if (rows.length === 0) return;
      insertAll(rows);
    },
  };
}
