import { readFileSync } from 'node:fs';
import type Database from 'better-sqlite3';

const MIGRATION_URL = new URL('../migrations/001_init.sql', import.meta.url);

/**
 * Installs migration 001 into an open database. A database that already has a
 * `schema_version` table is treated as migrated and left untouched.
 */
export function applyMigrations(raw: Database.Database): void {
  const existing = raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'").get();
  if (existing !== undefined) return;
  const sql = readFileSync(MIGRATION_URL, 'utf8');
  raw.exec(sql);
}
