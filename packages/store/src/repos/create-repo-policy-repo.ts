import type Database from 'better-sqlite3';
import type { Reads, Tx } from '@orch/core/ports';
import type { RepoPolicy } from '@orch/core/types';

export type RepoPolicyRepo = Pick<Reads, 'getRepoPolicy'> & Pick<Tx, 'upsertRepoPolicy'>;

interface RepoPolicyRow {
  repo: string;
  require_ticket: number;
  test_argv: string | null;
  updated_at: number;
}

export function createRepoPolicyRepo(raw: Database.Database): RepoPolicyRepo {
  const selectStmt = raw.prepare('SELECT * FROM repo_policy WHERE repo = ?');
  const upsertStmt = raw.prepare(
    'INSERT INTO repo_policy (repo, require_ticket, test_argv, updated_at) VALUES (?, ?, ?, ?) ' +
      'ON CONFLICT(repo) DO UPDATE SET require_ticket = excluded.require_ticket, ' +
      'test_argv = excluded.test_argv, updated_at = excluded.updated_at',
  );

  return {
    getRepoPolicy(repo: string): RepoPolicy | null {
      const row = selectStmt.get(repo) as RepoPolicyRow | undefined;
      if (row === undefined) return null;
      return {
        repo: row.repo,
        require_ticket: row.require_ticket === 1,
        test_argv: row.test_argv === null ? null : (JSON.parse(row.test_argv) as string[]),
        updated_at: row.updated_at,
      };
    },

    upsertRepoPolicy(row: RepoPolicy): void {
      upsertStmt.run(
        row.repo,
        row.require_ticket ? 1 : 0,
        row.test_argv === null ? null : JSON.stringify(row.test_argv),
        row.updated_at,
      );
    },
  };
}
