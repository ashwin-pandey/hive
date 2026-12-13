import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { applyMigrations } from './apply-migrations';

/**
 * Opens the SQLite file at `path` (or an in-memory database for ':memory:'),
 * sets the per-connection pragmas on every open and applies the migration.
 * On failure after the connection is created, the connection is closed and the error rethrown.
 */
export function openDatabase(path: string): Database.Database {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const raw = new Database(path);
  try {
    raw.pragma('journal_mode = WAL');
    raw.pragma('synchronous = NORMAL');
    raw.pragma('foreign_keys = ON');
    raw.pragma('busy_timeout = 5000');
    applyMigrations(raw);
    return raw;
  } catch (err) {
    raw.close();
    throw err;
  }
}
