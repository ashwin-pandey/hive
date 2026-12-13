import type {
  Run, RunId, Task, TaskId, Session, SessionId, Account, AccountId, Profile, ProfileId, Plan, PlanId, TaskDep, CheckResult,
  Finding, EventRow, RepoPolicy, IdempotencyRecord, SettingValues,
} from '@orch/core/types';

/** In-memory stand-in for the database tables used by engine tests. */
export interface FakeTables {
  runs: Map<RunId, Run>;
  tasks: Map<TaskId, Task>;
  sessions: Map<SessionId, Session>;
  accounts: Map<AccountId, Account>;
  profiles: Map<ProfileId, Profile>;
  plans: Map<PlanId, Plan>;
  taskDeps: TaskDep[];
  checks: CheckResult[];
  findings: Finding[];
  events: EventRow[];
  repoPolicies: Map<string, RepoPolicy>;
  idempotency: Map<string, IdempotencyRecord>;
  settings: SettingValues;
}

export const DEFAULT_SETTINGS: SettingValues = {
  disallowed_models: [],
  global_max_parallel: 4,
  pause_run_on_limit: false,
  park_threshold: 0.9,
  run_budget_base: 10,
  run_budget_per_task: 3,
  memory_last_n: 20,
  retention_days: 30,
  fast_test: null,
  git_user_name: 'orchestrator',
  git_user_email: 'orchestrator@localhost',
};

export function createFakeTables(): FakeTables {
  return {
    runs: new Map(),
    tasks: new Map(),
    sessions: new Map(),
    accounts: new Map(),
    profiles: new Map(),
    plans: new Map(),
    taskDeps: [],
    checks: [],
    findings: [],
    events: [],
    repoPolicies: new Map(),
    idempotency: new Map(),
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

/** Deep copy that shares no object with `t`. */
export function snapshotTables(t: FakeTables): FakeTables {
  return structuredClone(t);
}

/**
 * Empties every map and array of `target` and refills it from `snapshot` in place.
 * The snapshot itself is copied again, so it can be restored more than once.
 */
export function restoreTables(target: FakeTables, snapshot: FakeTables): void {
  const copy = structuredClone(snapshot);
  const maps = [
    'runs', 'tasks', 'sessions', 'accounts', 'profiles', 'plans', 'repoPolicies', 'idempotency',
  ] as const;
  for (const key of maps) {
    const dst = target[key] as Map<unknown, unknown>;
    const src = copy[key] as Map<unknown, unknown>;
    dst.clear();
    for (const [k, v] of src) dst.set(k, v);
  }
  const arrays = ['taskDeps', 'checks', 'findings', 'events'] as const;
  for (const key of arrays) {
    const dst = target[key] as unknown[];
    const src = copy[key] as unknown[];
    dst.length = 0;
    dst.push(...src);
  }
  target.settings = copy.settings;
}
