import type Database from 'better-sqlite3';
import type { Reads, Tx } from '@orch/core/ports';
import type { EpochMs, IdempotencyRecord } from '@orch/core/types';

export type IdempotencyRepo = Pick<Reads, 'getIdempotency'> & Pick<Tx, 'insertIdempotency' | 'deleteIdempotencyBefore'>;

const SELECT_BY_KEY_SQL =
  'SELECT key, request_hash, run_id, response_status, response_body, created_at FROM idempotency WHERE key = ?';
const INSERT_SQL =
  'INSERT INTO idempotency (key, request_hash, run_id, response_status, response_body, created_at) ' +
  'VALUES (@key, @request_hash, @run_id, @response_status, @response_body, @created_at)';
const DELETE_BEFORE_SQL = 'DELETE FROM idempotency WHERE created_at < ?';

export function createIdempotencyRepo(raw: Database.Database): IdempotencyRepo {
  const selectStmt = raw.prepare(SELECT_BY_KEY_SQL);
  const insertStmt = raw.prepare(INSERT_SQL);
  const deleteStmt = raw.prepare(DELETE_BEFORE_SQL);

  return {
    getIdempotency(key: string): IdempotencyRecord | null {
      const row = selectStmt.get(key) as IdempotencyRecord | undefined;
      return row ?? null;
    },

    insertIdempotency(row: IdempotencyRecord): void {
      insertStmt.run({
        key: row.key,
        request_hash: row.request_hash,
        run_id: row.run_id,
        response_status: row.response_status,
        response_body: row.response_body,
        created_at: row.created_at,
      });
    },

    deleteIdempotencyBefore(createdBefore: EpochMs): number {
      const result = deleteStmt.run(createdBefore);
      return result.changes;
    },
  };
}
