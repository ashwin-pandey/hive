import type Database from 'better-sqlite3';
import type { Page, Reads, Tx } from '@orch/core/ports';
import type { Account, AccountId } from '@orch/core/types';
import { buildSetClause } from '../build-set-clause';

export type AccountRepo =
  Pick<Reads, 'getAccount' | 'listAccounts' | 'pageAccounts'> & Pick<Tx, 'insertAccount' | 'updateAccount' | 'deleteAccount'>;

const COLS = [
  'id', 'provider', 'label', 'config_dir', 'command', 'state', 'max_sessions_per_5h', 'limit_until',
  'five_hour_utilization', 'five_hour_resets_at', 'seven_day_utilization', 'seven_day_resets_at',
  'rate_status', 'rate_updated_at', 'created_at',
] as const;

const COLS_SQL = COLS.join(', ');
const NAMED_PARAMS = COLS.map((c) => '@' + c).join(', ');
const UPDATABLE: readonly string[] = COLS.filter((c) => c !== 'id' && c !== 'created_at');
const ORDER_SQL = 'ORDER BY created_at ASC, id ASC';

export function createAccountRepo(raw: Database.Database): AccountRepo {
  const selectOne = raw.prepare(`SELECT ${COLS_SQL} FROM account WHERE id = ?`);
  const selectAll = raw.prepare(`SELECT ${COLS_SQL} FROM account ${ORDER_SQL}`);
  const selectPage = raw.prepare(`SELECT ${COLS_SQL} FROM account ${ORDER_SQL} LIMIT ? OFFSET ?`);
  const countAll = raw.prepare('SELECT COUNT(*) AS n FROM account');
  const insert = raw.prepare(`INSERT INTO account (${COLS_SQL}) VALUES (${NAMED_PARAMS})`);
  const del = raw.prepare('DELETE FROM account WHERE id = ?');

  return {
    getAccount(id: AccountId): Account | null {
      const row = selectOne.get(id) as Account | undefined;
      return row ?? null;
    },

    listAccounts(): Account[] {
      return selectAll.all() as Account[];
    },

    pageAccounts(a: { limit: number; offset: number }): Page<Account> {
      const items = selectPage.all(a.limit, a.offset) as Account[];
      const total = (countAll.get() as { n: number }).n;
      return { items, total, limit: a.limit, offset: a.offset };
    },

    insertAccount(row: Account): void {
      const params: Record<string, string | number | null> = { ...row };
      insert.run(params);
    },

    updateAccount(id: AccountId, patch: Partial<Account>): void {
      const clause = buildSetClause(patch, UPDATABLE);
      if (clause.sql === '') return;
      const info = raw
        .prepare(`UPDATE account SET ${clause.sql} WHERE id = ?`)
        .run(...clause.params, id);
      if (info.changes === 0) {
        throw new Error('account not found: ' + id);
      }
    },

    deleteAccount(id: AccountId): void {
      del.run(id);
    },
  };
}
