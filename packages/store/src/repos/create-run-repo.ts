import type Database from 'better-sqlite3';
import type { Page, Reads, Tx } from '@orch/core/ports';
import type { RunState } from '@orch/core/enums';
import type { Run, RunId } from '@orch/core/types';
import { buildSetClause } from '../build-set-clause';

export type RunRepo =
  Pick<Reads, 'getRun' | 'listRuns' | 'pageRuns' | 'countActiveRuns'> & Pick<Tx, 'insertRun' | 'updateRun'>;

/** Every column of table `run`, in table order. */
const COLS: readonly string[] = [
  'id', 'repo', 'base_branch', 'run_branch', 'goal', 'project_kind', 'state', 'pause_reason', 'ticket', 'preset',
  'session_budget', 'fast_test', 'fix_rounds', 'pr_url', 'guidance', 'created_at', 'updated_at', 'approved_at', 'finished_at',
];

/** Columns a patch may set: every column except the primary key. */
const UPDATABLE: readonly string[] = COLS.filter((c) => c !== 'id');

/** JSON-text columns; the only one is fast_test. */
const JSON_COLUMNS: readonly string[] = ['fast_test'];

const ACTIVE_STATES: RunState[] = ['planning', 'awaiting_approval', 'running', 'paused', 'finishing'];

/** A row as SQLite returns it: fast_test is JSON text or SQL NULL. */
type RunRow = Omit<Run, 'fast_test'> & { fast_test: string | null };

function fromRow(row: RunRow): Run {
  return { ...row, fast_test: row.fast_test === null ? null : (JSON.parse(row.fast_test) as string[]) };
}

/** Named parameters for INSERT: one key per column; a missing field binds undefined and fails loudly. */
function toBindings(row: Run): Record<string, unknown> {
  const src: Record<string, unknown> = { ...row };
  const out: Record<string, unknown> = {};
  for (const c of COLS) out[c] = src[c];
  out['fast_test'] = row.fast_test === null ? null : JSON.stringify(row.fast_test);
  return out;
}

export function createRunRepo(raw: Database.Database): RunRepo {
  return {
    getRun(id: RunId): Run | null {
      const row = raw.prepare('SELECT * FROM run WHERE id = ?').get(id) as RunRow | undefined;
      return row === undefined ? null : fromRow(row);
    },

    listRuns(states: RunState[]): Run[] {
      if (states.length === 0) return [];
      const marks = states.map(() => '?').join(', ');
      const rows = raw
        .prepare(`SELECT * FROM run WHERE state IN (${marks}) ORDER BY created_at ASC, id ASC`)
        .all(...states) as RunRow[];
      return rows.map(fromRow);
    },

    pageRuns(a: { limit: number; offset: number; state?: RunState }): Page<Run> {
      const where = a.state === undefined ? '' : ' WHERE state = ?';
      const whereArgs: unknown[] = a.state === undefined ? [] : [a.state];
      const total = (raw.prepare(`SELECT COUNT(*) AS n FROM run${where}`).get(...whereArgs) as { n: number }).n;
      const rows = raw
        .prepare(`SELECT * FROM run${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
        .all(...whereArgs, a.limit, a.offset) as RunRow[];
      return { items: rows.map(fromRow), total, limit: a.limit, offset: a.offset };
    },

    countActiveRuns(): number {
      const marks = ACTIVE_STATES.map(() => '?').join(', ');
      const row = raw
        .prepare(`SELECT COUNT(*) AS n FROM run WHERE state IN (${marks})`)
        .get(...ACTIVE_STATES) as { n: number };
      return row.n;
    },

    insertRun(row: Run): void {
      const cols = COLS.join(', ');
      const params = COLS.map((c) => '@' + c).join(', ');
      raw.prepare(`INSERT INTO run (${cols}) VALUES (${params})`).run(toBindings(row));
    },

    updateRun(id: RunId, expected: RunState, patch: Partial<Run>): boolean {
      const { sql, params } = buildSetClause({ ...patch }, UPDATABLE, JSON_COLUMNS);
      if (sql === '') {
        return raw.prepare('SELECT 1 AS ok FROM run WHERE id = ? AND state = ?').get(id, expected) !== undefined;
      }
      const result = raw
        .prepare(`UPDATE run SET ${sql} WHERE id = ? AND state = ?`)
        .run(...params, id, expected);
      return result.changes === 1;
    },
  };
}
