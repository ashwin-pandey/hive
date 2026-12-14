// Test helper for @orch/store. Opens an in-memory database with migration 001 applied by plain SQL
// (independent of the store implementation) and builds typed rows with valid default values.
import { readFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import type { Account, Plan, Profile, Run, Session, Task } from '@orch/core/types';

export const RUN_ID = 'r-4kx9m2';
export const RUN_ID_2 = 'r-4kx9m3';
export const MIGRATION_SQL = readFileSync(new URL('../../migrations/001_init.sql', import.meta.url), 'utf8');

export function openRaw(): Database.Database {
  const raw = new Database(':memory:');
  raw.exec(MIGRATION_SQL);
  return raw;
}

/** Converts a typed row to column values: arrays and objects become JSON text, booleans become 0 or 1. */
export function toRaw(row: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
  }
  return out;
}

/** Inserts a typed row into a table with plain SQL (no store code involved). */
export function seed(raw: Database.Database, table: string, row: object): void {
  const r = toRaw(row);
  const cols = Object.keys(r);
  raw.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((c) => '@' + c).join(',')})`).run(r);
}

export function makeRun(over: Partial<Run> = {}): Run {
  const id = over.id ?? (RUN_ID as Run['id']);
  return {
    id, repo: 'o/r', base_branch: 'main', run_branch: `orch/${id}/run`, goal: 'g', project_kind: 'existing',
    state: 'planning', pause_reason: null, ticket: null, preset: 'strict', session_budget: null, fast_test: null,
    fix_rounds: 0, pr_url: null, guidance: null, created_at: 1000, updated_at: 1000, approved_at: null, finished_at: null,
    ...over,
  };
}

export function makeTask(n: number, over: Partial<Task> = {}): Task {
  const run_id = over.run_id ?? (RUN_ID as Task['run_id']);
  return {
    id: `${run_id}.t${n}` as Task['id'], run_id, n, title: `task ${n}`, phase: '', description: '', contract_json: '{}',
    state: 'ready', wait_reason: null, wait_until: null, needs_reason: null, attempt: 0, infra_attempt: 0,
    conflict_rounds: 0, format_retries: 0, last_failure: null, guidance: null, branch: null, base_sha: null,
    merged_sha: null, created_at: 1000, updated_at: 1000, ...over,
  };
}

export function makeAccount(over: Partial<Account> = {}): Account {
  return {
    id: 'a_abc123', provider: 'claude_code', label: 'main', config_dir: '/x', command: null, state: 'connected',
    max_sessions_per_5h: null, limit_until: null, five_hour_utilization: null, five_hour_resets_at: null,
    seven_day_utilization: null, seven_day_resets_at: null, rate_status: null, rate_updated_at: null,
    created_at: 1000, ...over,
  };
}

export function makeProfile(over: Partial<Profile> = {}): Profile {
  return {
    id: 'pf_abc123', account_id: 'a_abc123', label: 'b1', model: 'haiku', roles: ['builder'], max_parallel: 1,
    state: 'active', created_at: 1000, ...over,
  };
}

export function makeSession(over: Partial<Session> = {}): Session {
  return {
    id: 's_abcd2345', run_id: RUN_ID as Session['run_id'], task_id: `${RUN_ID}.t1` as Session['task_id'],
    profile_id: 'pf_abc123', role: 'builder', state: 'running', outcome: null, exit_reason: null, result_status: null,
    verdict: null, attempt: 0, pid: null, provider_session_id: null, model_used: null, log_path: null,
    started_at: 1000, ended_at: null, tokens_in: 0, tokens_out: 0, ...over,
  };
}

export function makePlan(over: Partial<Plan> = {}): Plan {
  return {
    id: `${RUN_ID}.v1` as Plan['id'], run_id: RUN_ID as Plan['run_id'], version: 1, body: { tasks: [] },
    created_at: 1000, approved_at: null, ...over,
  };
}

/** Seeds run r-4kx9m2 (planning), tasks t1..t3 (ready), account a_abc123, profile pf_abc123 and session s_abcd2345 (builder on t1, running). */
export function seedParents(raw: Database.Database): void {
  seed(raw, 'run', makeRun());
  for (const n of [1, 2, 3]) seed(raw, 'task', makeTask(n));
  seed(raw, 'account', makeAccount());
  seed(raw, 'profile', makeProfile());
  seed(raw, 'session', makeSession());
}
