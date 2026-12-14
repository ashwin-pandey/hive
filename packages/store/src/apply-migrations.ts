import { readFileSync } from 'node:fs';
import type Database from 'better-sqlite3';

const MIGRATION_URL = new URL('../migrations/001_init.sql', import.meta.url);

/**
 * Installs migration 001 into an open database. A database that already has a
 * `schema_version` table is treated as migrated and left untouched.
 */
export function applyMigrations(raw: Database.Database): void {
  const existing = raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'").get();
  if (existing === undefined) {
    const sql = readFileSync(MIGRATION_URL, 'utf8');
    raw.exec(sql);
  }
  addAccountCommandColumn(raw);
  loosenProviderAndModelChecks(raw);
}

/** Adds the optional `account.command` column to databases created before it existed. */
function addAccountCommandColumn(raw: Database.Database): void {
  const cols = raw.prepare('PRAGMA table_info(account)').all() as Array<{ name: string }>;
  if (cols.some((c) => c.name === 'command')) return;
  raw.exec('ALTER TABLE account ADD COLUMN command TEXT');
}

const OLD_PROVIDER_CHECK = "CHECK (provider IN ('claude_code', 'fake'))";
const NEW_PROVIDER_CHECK = "CHECK (provider IN ('claude_code', 'antigravity', 'codex', 'fake'))";
const OLD_MODEL_CHECK = "CHECK (model IN ('sonnet', 'haiku', 'opus'))";
const NEW_MODEL_CHECK = 'CHECK (length(model) BETWEEN 1 AND 80)';
const OLD_PRESET_CHECK = "CHECK (preset IN ('strict'))";
const NEW_PRESET_CHECK = "CHECK (preset IN ('strict', 'standard'))";

/**
 * Databases created before Antigravity and Codex carry the narrow CHECK constraints
 * on account.provider and profile.model. SQLite cannot alter a CHECK in place, so
 * the two tables are rebuilt with the looser constraints (the documented procedure:
 * foreign keys off, create new, copy, drop, rename, recreate indexes). Rows are kept.
 */
function loosenProviderAndModelChecks(raw: Database.Database): void {
  const rows = raw.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name IN ('account', 'profile', 'run')").all() as Array<{ name: string; sql: string }>;
  const todo: Array<{ name: string; sql: string; indexes: string[] }> = [];
  for (const r of rows) {
    const next = r.sql.replace(OLD_PROVIDER_CHECK, NEW_PROVIDER_CHECK).replace(OLD_MODEL_CHECK, NEW_MODEL_CHECK).replace(OLD_PRESET_CHECK, NEW_PRESET_CHECK);
    if (next === r.sql) continue;
    const indexes = (raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").all(r.name) as Array<{ sql: string }>).map((i) => i.sql);
    todo.push({ name: r.name, sql: next, indexes });
  }
  if (todo.length === 0) return;
  raw.pragma('foreign_keys = OFF');
  try {
    raw.transaction(() => {
      for (const t of todo) {
        const create = t.sql.replace(/^CREATE TABLE\s+"?\w+"?/i, `CREATE TABLE ${t.name}_new`);
        raw.exec(create);
        raw.exec(`INSERT INTO ${t.name}_new SELECT * FROM ${t.name}`);
        raw.exec(`DROP TABLE ${t.name}`);
        raw.exec(`ALTER TABLE ${t.name}_new RENAME TO ${t.name}`);
        for (const idx of t.indexes) raw.exec(idx);
      }
      const bad = raw.pragma('foreign_key_check') as unknown[];
      if (bad.length > 0) throw new Error('foreign key check failed after rebuilding the account, profile and run tables');
    })();
  } finally {
    raw.pragma('foreign_keys = ON');
  }
}
