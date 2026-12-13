// In-memory implementation of Db (ports.ts) for API tests. `state` is public; tx rolls the state back when the callback throws.
const RUN_ACTIVE = ['planning', 'awaiting_approval', 'running', 'paused', 'finishing'];
const TASK_STATES = ['blocked', 'ready', 'building', 'checking', 'qa', 'merging', 'merged', 'needs_you', 'skipped', 'cancelled'];

export function defaultSettings(): any {
  return {
    disallowed_models: [], global_max_parallel: 4, pause_run_on_limit: false, park_threshold: 0.9, run_budget_base: 10,
    run_budget_per_task: 3, memory_last_n: 20, retention_days: 30, fast_test: null, git_user_name: 'orchestrator',
    git_user_email: 'orchestrator@localhost',
  };
}

export interface FakeState {
  runs: any[]; tasks: any[]; taskDeps: any[]; sessions: any[]; accounts: any[]; profiles: any[]; settings: any;
  repoPolicies: any[]; plans: any[]; checks: any[]; findings: any[]; events: any[]; idempotency: any[];
}

const page = (all: any[], a: { limit: number; offset: number }) => ({ items: all.slice(a.offset, a.offset + a.limit), total: all.length, limit: a.limit, offset: a.offset });
const byDesc = (k: string) => (x: any, y: any) => y[k] - x[k] || (x.id < y.id ? 1 : x.id > y.id ? -1 : 0);

export function createFakeDb(seed: Partial<FakeState> = {}): any {
  const state: FakeState = {
    runs: [], tasks: [], taskDeps: [], sessions: [], accounts: [], profiles: [], settings: defaultSettings(), repoPolicies: [],
    plans: [], checks: [], findings: [], events: [], idempotency: [], ...seed,
  };
  const nextId = (rows: any[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
  const cas = (rows: any[], id: string, expected: string, patch: any): boolean => {
    const row = rows.find((r) => r.id === id);
    if (!row || row.state !== expected) return false;
    Object.assign(row, patch);
    return true;
  };
  const reads: any = {
    getRun: (id: string) => state.runs.find((r) => r.id === id) ?? null,
    listRuns: (states: string[]) => state.runs.filter((r) => states.includes(r.state)),
    getTask: (id: string) => state.tasks.find((t) => t.id === id) ?? null,
    listTasks: (runId: string) => state.tasks.filter((t) => t.run_id === runId).sort((a, b) => a.n - b.n),
    listTaskDeps: (runId: string) => state.taskDeps.filter((d) => d.task_id.startsWith(runId + '.')),
    getSession: (id: string) => state.sessions.find((s) => s.id === id) ?? null,
    listSessions: (f: any) => state.sessions.filter((s) => (!f.run_id || s.run_id === f.run_id) && (!f.task_id || s.task_id === f.task_id)
      && (!f.states || f.states.includes(s.state)) && (!f.role || s.role === f.role)),
    listSessionsForScheduling: () => state.sessions.map((s) => ({ profile_id: s.profile_id, state: s.state, started_at: s.started_at, exit_reason: s.exit_reason })),
    getAccount: (id: string) => state.accounts.find((a) => a.id === id) ?? null,
    listAccounts: () => [...state.accounts],
    getProfile: (id: string) => state.profiles.find((p) => p.id === id) ?? null,
    listProfiles: () => [...state.profiles],
    getSettings: () => structuredClone(state.settings),
    getRepoPolicy: (repo: string) => state.repoPolicies.find((r) => r.repo === repo) ?? null,
    getLatestPlan: (runId: string) => state.plans.filter((p) => p.run_id === runId).sort((a, b) => b.version - a.version)[0] ?? null,
    listChecks: (taskId: string, attempt: number) => state.checks.filter((c) => c.task_id === taskId && c.attempt === attempt),
    listFindings: (taskId: string) => state.findings.filter((f) => f.task_id === taskId),
    pageRuns: (a: any) => page(state.runs.filter((r) => !a.state || r.state === a.state).sort(byDesc('created_at')), a),
    pageTasks: (runId: string, a: any) => page(reads.listTasks(runId), a),
    pageChecks: (taskId: string, a: any) => page(state.checks.filter((c) => c.task_id === taskId).sort((x, y) => x.id - y.id), a),
    pageFindings: (taskId: string, a: any) => page(state.findings.filter((f) => f.task_id === taskId).sort((x, y) => x.id - y.id), a),
    pageSessions: (runId: string, a: any) => page(state.sessions.filter((s) => s.run_id === runId && (!a.task_id || s.task_id === a.task_id)).sort(byDesc('started_at')), a),
    pageAccounts: (a: any) => page([...state.accounts].sort((x, y) => x.created_at - y.created_at || (x.id < y.id ? -1 : 1)), a),
    pageProfiles: (accountId: string, a: any) => page(state.profiles.filter((p) => p.account_id === accountId).sort((x, y) => x.created_at - y.created_at || (x.id < y.id ? -1 : 1)), a),
    listPlans: (runId: string) => state.plans.filter((p) => p.run_id === runId).sort((a, b) => a.version - b.version),
    getPlanByVersion: (runId: string, v: number) => state.plans.find((p) => p.run_id === runId && p.version === v) ?? null,
    listEventsAfter: (a: any) => state.events.filter((e) => e.id > a.after && (!a.run_id || e.run_id === a.run_id)).sort((x, y) => x.id - y.id).slice(0, a.limit),
    newestEventId: () => state.events.reduce((m, e) => Math.max(m, e.id), 0),
    taskCounts: (runId: string) => Object.fromEntries(TASK_STATES.map((s) => [s, state.tasks.filter((t) => t.run_id === runId && t.state === s).length])),
    sessionsUsed: (runId: string) => state.sessions.filter((s) => s.run_id === runId && (s.role === 'builder' || s.role === 'qa') && s.exit_reason !== 'spawn_failed').length,
    countActiveRuns: () => state.runs.filter((r) => RUN_ACTIVE.includes(r.state)).length,
    getIdempotency: (key: string) => state.idempotency.find((r) => r.key === key) ?? null,
  };
  let hooks: Array<() => void> = [];
  const tx: any = {
    ...reads,
    updateTask: (id: string, expected: string, patch: any) => cas(state.tasks, id, expected, patch),
    updateRun: (id: string, expected: string, patch: any) => cas(state.runs, id, expected, patch),
    updateSession: (id: string, expected: string, patch: any) => cas(state.sessions, id, expected, patch),
    updateAccount: (id: string, patch: any) => { Object.assign(state.accounts.find((a) => a.id === id) ?? {}, patch); },
    insertRun: (row: any) => { state.runs.push(row); },
    insertSession: (row: any) => { state.sessions.push(row); },
    insertPlan: (row: any) => { state.plans.push(row); },
    insertTasks: (rows: any[]) => { state.tasks.push(...rows); },
    insertTaskDeps: (rows: any[]) => { state.taskDeps.push(...rows); },
    insertCheckResult: (row: any) => { const id = nextId(state.checks); state.checks.push({ ...row, id }); return id; },
    insertFinding: (row: any) => { const id = nextId(state.findings); state.findings.push({ ...row, id }); return id; },
    insertEvent: (row: any) => { const id = nextId(state.events); state.events.push({ ...row, id }); return id; },
    insertIdempotency: (row: any) => { state.idempotency.push(row); },
    deleteIdempotencyBefore: (t: number) => { const n = state.idempotency.length; state.idempotency = state.idempotency.filter((r) => r.created_at >= t); return n - state.idempotency.length; },
    upsertSetting: (key: string, value: unknown) => { state.settings[key] = value; },
    upsertRepoPolicy: (row: any) => { state.repoPolicies = state.repoPolicies.filter((r) => r.repo !== row.repo); state.repoPolicies.push(row); },
    insertAccount: (row: any) => { state.accounts.push(row); },
    deleteAccount: (id: string) => { state.accounts = state.accounts.filter((a) => a.id !== id); },
    insertProfile: (row: any) => { state.profiles.push(row); },
    updateProfile: (id: string, patch: any) => { Object.assign(state.profiles.find((p) => p.id === id) ?? {}, patch); },
    deleteProfile: (id: string) => { state.profiles = state.profiles.filter((p) => p.id !== id); },
    afterCommit: (fn: () => void) => { hooks.push(fn); },
  };
  const db: any = {
    state,
    txCount: 0,
    read: reads,
    tx<T>(fn: (t: any) => T): T {
      const snapshot = structuredClone(state);
      hooks = [];
      db.txCount++;
      let result: T;
      try {
        result = fn(tx);
        if (result instanceof Promise) throw new TypeError('tx callback must be synchronous');
      } catch (e) {
        Object.assign(state, snapshot);
        hooks = [];
        throw e;
      }
      const run = hooks;
      hooks = [];
      for (const h of run) h();
      return result;
    },
  };
  return db;
}
