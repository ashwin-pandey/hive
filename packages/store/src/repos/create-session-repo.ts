import type Database from 'better-sqlite3';
import type { Page, Reads, Tx } from '@orch/core/ports';
import type { Role, SessionState } from '@orch/core/enums';
import type { RunId, Session, SessionId, TaskId } from '@orch/core/types';
import { buildSetClause } from '../build-set-clause';

export type SessionRepo =
  Pick<Reads, 'getSession' | 'listSessions' | 'pageSessions'> & Pick<Tx, 'insertSession' | 'updateSession'>;

/** Every column of table `session`, in table order. */
const COLS: readonly string[] = [
  'id', 'run_id', 'task_id', 'profile_id', 'role', 'state', 'outcome', 'exit_reason', 'result_status', 'verdict',
  'attempt', 'pid', 'provider_session_id', 'model_used', 'log_path', 'started_at', 'ended_at', 'tokens_in', 'tokens_out',
];

/** Columns a patch may set: identity and ownership columns are fixed at insert time. */
const UPDATABLE: readonly string[] = [
  'state', 'outcome', 'exit_reason', 'result_status', 'verdict', 'attempt', 'pid', 'provider_session_id',
  'model_used', 'log_path', 'ended_at', 'tokens_in', 'tokens_out',
];

/** Named parameters for INSERT: one key per column; a missing field binds undefined and fails loudly. */
function toBindings(row: Session): Record<string, unknown> {
  const src: Record<string, unknown> = { ...row };
  const out: Record<string, unknown> = {};
  for (const c of COLS) out[c] = src[c];
  return out;
}

export function createSessionRepo(raw: Database.Database): SessionRepo {
  return {
    getSession(id: SessionId): Session | null {
      const row = raw.prepare('SELECT * FROM session WHERE id = ?').get(id) as Session | undefined;
      return row === undefined ? null : row;
    },

    listSessions(f: { run_id?: RunId; task_id?: TaskId; states?: SessionState[]; role?: Role }): Session[] {
      const clauses: string[] = [];
      const args: unknown[] = [];
      if (f.run_id !== undefined) {
        clauses.push('run_id = ?');
        args.push(f.run_id);
      }
      if (f.task_id !== undefined) {
        clauses.push('task_id = ?');
        args.push(f.task_id);
      }
      if (f.states !== undefined) {
        if (f.states.length === 0) return [];
        clauses.push(`state IN (${f.states.map(() => '?').join(', ')})`);
        args.push(...f.states);
      }
      if (f.role !== undefined) {
        clauses.push('role = ?');
        args.push(f.role);
      }
      const where = clauses.length === 0 ? '' : ` WHERE ${clauses.join(' AND ')}`;
      return raw
        .prepare(`SELECT * FROM session${where} ORDER BY started_at ASC, id ASC`)
        .all(...args) as Session[];
    },

    pageSessions(runId: RunId, a: { limit: number; offset: number; task_id?: TaskId }): Page<Session> {
      const clauses: string[] = ['run_id = ?'];
      const args: unknown[] = [runId];
      if (a.task_id !== undefined) {
        clauses.push('task_id = ?');
        args.push(a.task_id);
      }
      const where = ` WHERE ${clauses.join(' AND ')}`;
      const total = (raw.prepare(`SELECT COUNT(*) AS n FROM session${where}`).get(...args) as { n: number }).n;
      const items = raw
        .prepare(`SELECT * FROM session${where} ORDER BY started_at DESC, id DESC LIMIT ? OFFSET ?`)
        .all(...args, a.limit, a.offset) as Session[];
      return { items, total, limit: a.limit, offset: a.offset };
    },

    insertSession(row: Session): void {
      const cols = COLS.join(', ');
      const params = COLS.map((c) => '@' + c).join(', ');
      raw.prepare(`INSERT INTO session (${cols}) VALUES (${params})`).run(toBindings(row));
    },

    updateSession(id: SessionId, expected: SessionState, patch: Partial<Session>): boolean {
      const { sql, params } = buildSetClause({ ...patch }, UPDATABLE);
      if (sql === '') {
        return raw.prepare('SELECT 1 AS ok FROM session WHERE id = ? AND state = ?').get(id, expected) !== undefined;
      }
      const result = raw
        .prepare(`UPDATE session SET ${sql} WHERE id = ? AND state = ?`)
        .run(...params, id, expected);
      return result.changes === 1;
    },
  };
}
