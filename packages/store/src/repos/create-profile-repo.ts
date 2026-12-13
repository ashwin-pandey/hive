import type Database from 'better-sqlite3';
import type { Page, PageArgs, Reads, Tx } from '@orch/core/ports';
import type { AccountId, Profile, ProfileId } from '@orch/core/types';
import type { Role } from '@orch/core/enums';
import { buildSetClause } from '../build-set-clause';

export type ProfileRepo =
  Pick<Reads, 'getProfile' | 'listProfiles' | 'pageProfiles'> & Pick<Tx, 'insertProfile' | 'updateProfile' | 'deleteProfile'>;

interface ProfileRow {
  id: string;
  account_id: string;
  label: string;
  model: string;
  roles: string;
  max_parallel: number;
  state: string;
  created_at: number;
}

const PROFILE_COLUMNS = ['id', 'account_id', 'label', 'model', 'roles', 'max_parallel', 'state', 'created_at'] as const;
const PROFILE_PATCH_COLUMNS = ['label', 'model', 'roles', 'max_parallel', 'state'] as const;
const PROFILE_JSON_COLUMNS = ['roles'] as const;
const SELECT_COLUMNS = PROFILE_COLUMNS.join(', ');

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id as ProfileId,
    account_id: row.account_id as AccountId,
    label: row.label,
    model: row.model as Profile['model'],
    roles: JSON.parse(row.roles) as Role[],
    max_parallel: row.max_parallel,
    state: row.state as Profile['state'],
    created_at: row.created_at,
  };
}

export function createProfileRepo(raw: Database.Database): ProfileRepo {
  const selectOne = raw.prepare(`SELECT ${SELECT_COLUMNS} FROM profile WHERE id = ?`);
  const selectAll = raw.prepare(`SELECT ${SELECT_COLUMNS} FROM profile ORDER BY created_at ASC, id ASC`);
  const countByAccount = raw.prepare('SELECT COUNT(*) AS n FROM profile WHERE account_id = ?');
  const pageByAccount = raw.prepare(
    `SELECT ${SELECT_COLUMNS} FROM profile WHERE account_id = ? ORDER BY created_at ASC, id ASC LIMIT ? OFFSET ?`,
  );
  const insert = raw.prepare(
    'INSERT INTO profile (id, account_id, label, model, roles, max_parallel, state, created_at) ' +
      'VALUES (@id, @account_id, @label, @model, @roles, @max_parallel, @state, @created_at)',
  );
  const deleteOne = raw.prepare('DELETE FROM profile WHERE id = ?');

  return {
    getProfile(id: ProfileId): Profile | null {
      const row = selectOne.get(id) as ProfileRow | undefined;
      return row === undefined ? null : toProfile(row);
    },

    listProfiles(): Profile[] {
      return (selectAll.all() as ProfileRow[]).map(toProfile);
    },

    pageProfiles(accountId: AccountId, a: PageArgs): Page<Profile> {
      const { n } = countByAccount.get(accountId) as { n: number };
      const rows = pageByAccount.all(accountId, a.limit, a.offset) as ProfileRow[];
      return { items: rows.map(toProfile), total: n, limit: a.limit, offset: a.offset };
    },

    insertProfile(row: Profile): void {
      insert.run({
        id: row.id,
        account_id: row.account_id,
        label: row.label,
        model: row.model,
        roles: JSON.stringify(row.roles),
        max_parallel: row.max_parallel,
        state: row.state,
        created_at: row.created_at,
      });
    },

    updateProfile(id: ProfileId, patch: Partial<Profile>): void {
      const { sql, params } = buildSetClause(patch, PROFILE_PATCH_COLUMNS, PROFILE_JSON_COLUMNS);
      if (sql === '') return;
      const result = raw.prepare(`UPDATE profile SET ${sql} WHERE id = ?`).run(...params, id);
      if (result.changes === 0) {
        throw new Error('profile not found: ' + id);
      }
    },

    deleteProfile(id: ProfileId): void {
      deleteOne.run(id);
    },
  };
}
