import type { Account, ExitContract, Profile, Run, Session, SessionId, Task, TaskId, RunId } from '@orch/core/types';
import type { FakeDb } from './fake-db';

export const T0 = 1800000000000;

/** A fresh exit contract: scope src/**, one unit test check. */
export function defaultContract(): ExitContract {
  return {
    scope: { allow: ['src/**'], deny: [] },
    protected: [],
    creates: [],
    allow_empty: false,
    checks: [{ id: 'test', label: 'Unit tests', argv: ['pnpm', 'test'], expect: { exit: 0 }, timeout_s: 300 }],
  };
}

/** Inserts a run (default r-000001, state running) and returns it. */
export function seedRun(db: FakeDb, over: Partial<Run> = {}): Run {
  const row: Run = {
    id: 'r-000001',
    repo: 'acme/app',
    base_branch: 'main',
    run_branch: 'orch/r-000001/run',
    goal: 'Add feature',
    project_kind: 'existing',
    state: 'running',
    pause_reason: null,
    ticket: null,
    preset: 'strict',
    session_budget: 16,
    fast_test: ['pnpm', 'test'],
    fix_rounds: 0,
    pr_url: null,
    guidance: null,
    created_at: T0,
    updated_at: T0,
    approved_at: T0,
    finished_at: null,
    ...over,
  };
  if (over.id !== undefined && over.run_branch === undefined) row.run_branch = `orch/${row.id}/run`;
  db.tables.runs.set(row.id, row);
  return row;
}

/** Inserts a task `<run_id>.t<n>` (default run r-000001, state ready) and returns it. */
export function seedTask(db: FakeDb, over: Partial<Task> & { n: number }): Task {
  const run_id: RunId = over.run_id ?? 'r-000001';
  const n = over.n;
  const row: Task = {
    id: `${run_id}.t${n}` as TaskId,
    run_id,
    title: `Task ${n}`,
    phase: '',
    description: `Do task ${n}`,
    contract_json: JSON.stringify(defaultContract()),
    state: 'ready',
    wait_reason: null,
    wait_until: null,
    needs_reason: null,
    attempt: 0,
    infra_attempt: 0,
    conflict_rounds: 0,
    format_retries: 0,
    last_failure: null,
    guidance: null,
    branch: `orch/${run_id}/t${n}`,
    base_sha: null,
    merged_sha: null,
    created_at: T0,
    updated_at: T0,
    ...over,
  };
  db.tables.tasks.set(row.id, row);
  return row;
}

/** Inserts a builder session on r-000001.t1 (ids s_00000001, s_00000002, ...) and returns it. */
export function seedSession(db: FakeDb, over: Partial<Session> = {}): Session {
  const row: Session = {
    id: ('s_' + String(db.tables.sessions.size + 1).padStart(8, '0')) as SessionId,
    run_id: 'r-000001',
    task_id: 'r-000001.t1',
    profile_id: 'pf_000001',
    role: 'builder',
    state: 'running',
    outcome: null,
    exit_reason: null,
    result_status: null,
    verdict: null,
    attempt: 0,
    pid: 4242,
    provider_session_id: null,
    model_used: null,
    log_path: null,
    started_at: T0,
    ended_at: null,
    tokens_in: 0,
    tokens_out: 0,
    ...over,
  };
  db.tables.sessions.set(row.id, row);
  return row;
}

/** Two connected accounts (a_000001, a_000002) and three active profiles (pf_000001..pf_000003). */
export function seedWorld(db: FakeDb): void {
  for (const [id, label] of [['a_000001', 'A1'], ['a_000002', 'A2']] as const) {
    const row: Account = {
      id,
      provider: 'claude_code',
      label,
      config_dir: `/home/orch/accounts/${id}/claude`,
      state: 'connected',
      command: null,
      max_sessions_per_5h: null,
      limit_until: null,
      five_hour_utilization: null,
      five_hour_resets_at: null,
      seven_day_utilization: null,
      seven_day_resets_at: null,
      rate_status: null,
      rate_updated_at: null,
      created_at: T0,
    };
    db.tables.accounts.set(row.id, row);
  }

  const profiles: Array<Omit<Profile, 'state' | 'created_at'>> = [
    { id: 'pf_000001', account_id: 'a_000001', label: 'P1', model: 'haiku', roles: ['builder', 'qa'], max_parallel: 2 },
    { id: 'pf_000002', account_id: 'a_000002', label: 'P2', model: 'sonnet', roles: ['builder', 'qa'], max_parallel: 1 },
    { id: 'pf_000003', account_id: 'a_000001', label: 'P3', model: 'sonnet', roles: ['planner'], max_parallel: 1 },
  ];
  for (const p of profiles) {
    const row: Profile = { ...p, state: 'active', created_at: T0 };
    db.tables.profiles.set(row.id, row);
  }
}

/** Adds a dependency: task `<runId>.t<n>` depends on `<runId>.t<dependsOnN>`. */
export function seedDep(db: FakeDb, n: number, dependsOnN: number, runId: string = 'r-000001'): void {
  db.tables.taskDeps.push({
    task_id: `${runId}.t${n}` as TaskId,
    depends_on: `${runId}.t${dependsOnN}` as TaskId,
  });
}
