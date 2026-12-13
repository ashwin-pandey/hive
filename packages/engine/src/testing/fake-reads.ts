import type { Reads } from '@orch/core/ports';
import type {
  Run, RunId, Task, TaskId, Session, SessionId, Account, AccountId, Profile, ProfileId, Plan,
  EventRow, CheckResult, Finding, RepoPolicy, IdempotencyRecord,
} from '@orch/core/types';
import type { RunState, SessionState, TaskState } from '@orch/core/enums';
import type { FakeTables } from './fake-tables';

interface PageArgs { limit: number; offset: number }
interface Page<T> { items: T[]; total: number; limit: number; offset: number }

const ALL_TASK_STATES: TaskState[] = [
  'blocked', 'ready', 'building', 'checking', 'qa', 'merging', 'merged', 'needs_you', 'skipped', 'cancelled',
];
const ACTIVE_RUN_STATES: RunState[] = ['planning', 'awaiting_approval', 'running', 'paused', 'finishing'];

function byId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function page<T>(items: T[], a: PageArgs): Page<T> {
  return {
    items: items.slice(a.offset, a.offset + a.limit),
    total: items.length,
    limit: a.limit,
    offset: a.offset,
  };
}

/**
 * Read port over FakeTables. Every call reads the maps and arrays of `tables` at call time,
 * so writes made after creation are visible. Ordering follows the real store.
 */
export function createFakeReads(tables: FakeTables): Reads {
  const tasksOf = (runId: RunId): Task[] =>
    [...tables.tasks.values()].filter((t) => t.run_id === runId).sort((a, b) => a.n - b.n);

  const sessionsOf = (runId: RunId): Session[] =>
    [...tables.sessions.values()].filter((s) => s.run_id === runId);

  const plansOf = (runId: RunId): Plan[] =>
    [...tables.plans.values()].filter((p) => p.run_id === runId).sort((a, b) => a.version - b.version);

  const byStartedThenId = (a: Session, b: Session) => a.started_at - b.started_at || byId(a.id, b.id);

  return {
    // ---- engine ----------------------------------------------------------------------------------
    getRun: (id: RunId): Run | null => tables.runs.get(id) ?? null,

    listRuns: (states: RunState[]): Run[] =>
      [...tables.runs.values()]
        .filter((r) => states.includes(r.state))
        .sort((a, b) => a.created_at - b.created_at || byId(a.id, b.id)),

    getTask: (id: TaskId): Task | null => tables.tasks.get(id) ?? null,

    listTasks: (runId: RunId): Task[] => tasksOf(runId),

    listTaskDeps: (runId: RunId) =>
      tables.taskDeps.filter((d) => tables.tasks.get(d.task_id)?.run_id === runId),

    getSession: (id: SessionId): Session | null => tables.sessions.get(id) ?? null,

    listSessions: (f) =>
      [...tables.sessions.values()]
        .filter((s) =>
          (f.run_id === undefined || s.run_id === f.run_id) &&
          (f.task_id === undefined || s.task_id === f.task_id) &&
          (f.states === undefined || f.states.includes(s.state as SessionState)) &&
          (f.role === undefined || s.role === f.role))
        .sort(byStartedThenId),

    listSessionsForScheduling: () =>
      [...tables.sessions.values()].map((s) => ({
        profile_id: s.profile_id,
        state: s.state,
        started_at: s.started_at,
        exit_reason: s.exit_reason,
      })),

    getAccount: (id: AccountId): Account | null => tables.accounts.get(id) ?? null,

    listAccounts: (): Account[] =>
      [...tables.accounts.values()].sort((a, b) => a.created_at - b.created_at || byId(a.id, b.id)),

    getProfile: (id: ProfileId): Profile | null => tables.profiles.get(id) ?? null,

    listProfiles: (): Profile[] =>
      [...tables.profiles.values()].sort((a, b) => a.created_at - b.created_at || byId(a.id, b.id)),

    getSettings: () => structuredClone(tables.settings),

    getRepoPolicy: (repo: string): RepoPolicy | null => tables.repoPolicies.get(repo) ?? null,

    getLatestPlan: (runId: RunId): Plan | null => {
      const plans = plansOf(runId);
      return plans.length === 0 ? null : plans[plans.length - 1]!;
    },

    listChecks: (taskId: TaskId, attempt: number): CheckResult[] =>
      tables.checks
        .filter((c) => c.task_id === taskId && c.attempt === attempt)
        .sort((a, b) => a.id - b.id),

    listFindings: (taskId: TaskId): Finding[] =>
      tables.findings.filter((f) => f.task_id === taskId).sort((a, b) => a.id - b.id),

    getIdempotency: (key: string): IdempotencyRecord | null => tables.idempotency.get(key) ?? null,

    // ---- api -------------------------------------------------------------------------------------
    pageRuns: (a) =>
      page(
        [...tables.runs.values()]
          .filter((r) => a.state === undefined || r.state === a.state)
          .sort((x, y) => y.created_at - x.created_at || byId(y.id, x.id)),
        a,
      ),

    pageTasks: (runId: RunId, a) => page(tasksOf(runId), a),

    pageChecks: (taskId: TaskId, a) =>
      page(
        tables.checks.filter((c) => c.task_id === taskId).sort((x, y) => x.id - y.id),
        a,
      ),

    pageFindings: (taskId: TaskId, a) =>
      page(
        tables.findings.filter((f) => f.task_id === taskId).sort((x, y) => x.id - y.id),
        a,
      ),

    pageSessions: (runId: RunId, a) =>
      page(
        sessionsOf(runId)
          .filter((s) => a.task_id === undefined || s.task_id === a.task_id)
          .sort((x, y) => y.started_at - x.started_at || byId(y.id, x.id)),
        a,
      ),

    pageAccounts: (a) =>
      page(
        [...tables.accounts.values()].sort((x, y) => x.created_at - y.created_at || byId(x.id, y.id)),
        a,
      ),

    pageProfiles: (accountId: AccountId, a) =>
      page(
        [...tables.profiles.values()]
          .filter((p) => p.account_id === accountId)
          .sort((x, y) => x.created_at - y.created_at || byId(x.id, y.id)),
        a,
      ),

    listPlans: (runId: RunId): Plan[] => plansOf(runId),

    getPlanByVersion: (runId: RunId, version: number): Plan | null =>
      [...tables.plans.values()].find((p) => p.run_id === runId && p.version === version) ?? null,

    listEventsAfter: (a: { after: number; run_id?: RunId; limit: number }): EventRow[] =>
      tables.events
        .filter((e) => e.id > a.after && (a.run_id === undefined || e.run_id === a.run_id))
        .sort((x, y) => x.id - y.id)
        .slice(0, a.limit),

    newestEventId: (): number => tables.events.reduce((max, e) => Math.max(max, e.id), 0),

    taskCounts: (runId: RunId): Record<TaskState, number> => {
      const counts = Object.fromEntries(ALL_TASK_STATES.map((s) => [s, 0])) as Record<TaskState, number>;
      for (const t of tasksOf(runId)) counts[t.state] += 1;
      return counts;
    },

    sessionsUsed: (runId: RunId): number =>
      sessionsOf(runId).filter((s) =>
        (s.role === 'builder' || s.role === 'qa') && s.exit_reason !== 'spawn_failed').length,

    countActiveRuns: (): number =>
      [...tables.runs.values()].filter((r) => ACTIVE_RUN_STATES.includes(r.state)).length,
  };
}
