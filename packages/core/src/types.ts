// Domain types shared by all packages (core/src/types.ts). Timestamps are epoch milliseconds (number)
// unless a field name ends in `_s` (seconds). Field names equal DB column names (snake_case).
// JSON columns are shown parsed (string[] etc.); repositories serialize and parse them.
import type {
  AccountState, CheckKind, CheckStatus, EventKind, FindingSeverity, ModelAlias, NeedsYouReason, Preset,
  ProfileState, Provider, ProjectKind, RateStatus, ResultStatus, Role, RunPauseReason, RunState,
  SessionExitReason, SessionOutcome, SessionState, SettingKey, TaskState, TaskWaitReason, VerdictValue,
} from './enums';

// ---- ids -------------------------------------------------------------------------------------
export type RunId = `r-${string}`;            // r-4kx9m2
export type TaskId = `${RunId}.t${number}`;   // r-4kx9m2.t3
export type SessionId = `s_${string}`;        // s_k3m9q2xa
export type AccountId = `a_${string}`;        // a_4kx9m2
export type ProfileId = `pf_${string}`;       // pf_7bq2zc
export type PlanId = `${RunId}.v${number}`;   // r-4kx9m2.v1
export type EpochMs = number;
export type Argv = string[];                  // never a shell string

// ---- ports ---------------------------------------------------------------------------------------
// Clock, Rng, Fs, Exec, Logger and every other injected port are defined in ports.ts (the one canonical port file).

// ---- exit contract and plan ---------------------------------------------------------------------
export interface ScopeRule { allow: string[]; deny: string[] }          // picomatch globs, repo-relative, '/' separators
export interface CheckExpect {                                          // at least one key; effective exit defaults to 0; all present keys must hold (AND)
  exit?: number;                     // integer 0..255
  stdout_contains?: string;          // case-sensitive substring of the full stdout
  stdout_regex?: string;             // JS RegExp source, compiled with flag 'm', tested against the full stdout
}
export interface ContractCheck {
  id: string;                        // [a-z0-9_-]+, unique within the contract
  label: string;
  argv: Argv;                        // run in the task worktree, no shell
  expect: CheckExpect;
  timeout_s: number;                 // integer 1..3600
}
export interface ExitContract {
  scope: ScopeRule;
  protected: string[];               // globs that must be unchanged after the build
  creates: string[];                 // repo-relative file paths this task creates (later checks may reference them)
  allow_empty: boolean;
  checks: ContractCheck[];
}
export interface PlanTask {
  n: number;                         // 1-based, unique, contiguous
  title: string;
  phase: string;                     // text label, may be ''
  description: string;
  deps: number[];                    // n values of earlier or later tasks; must form a DAG
  owns_shared: string[];             // shared files (lockfile, package.json) this task alone may edit
  contract: ExitContract;
}
export interface PlanBody { /** A short name for what the run does, written by the planner. */ title?: string; tasks: PlanTask[] }
export interface Plan {
  id: PlanId; run_id: RunId; version: number; body: PlanBody; created_at: EpochMs; approved_at: EpochMs | null;
}

// ---- core tables ----------------------------------------------------------------------------------
export interface Run {
  id: RunId; repo: string; base_branch: string; run_branch: string; goal: string;
  project_kind: ProjectKind; state: RunState; pause_reason: RunPauseReason | null;
  ticket: string | null; preset: Preset; session_budget: number | null; fast_test: Argv | null;
  fix_rounds: number; pr_url: string | null;
  guidance: string | null;           // owner guidance for the next planner / plan_revise prompt; internal, NOT part of the API view of a run
  created_at: EpochMs; updated_at: EpochMs; approved_at: EpochMs | null; finished_at: EpochMs | null;
}
export interface Task {
  id: TaskId; run_id: RunId; n: number; title: string; phase: string; description: string;
  contract_json: string;             // serialized ExitContract; parse with ExitContract schema
  state: TaskState; wait_reason: TaskWaitReason | null; wait_until: EpochMs | null;
  needs_reason: NeedsYouReason | null;
  attempt: number; infra_attempt: number; conflict_rounds: number; format_retries: number;
  last_failure: string | null;
  guidance: string | null;           // owner guidance for the next builder prompt (set by retry, cleared once rendered); internal, NOT part of the API view of a task
  branch: string | null; base_sha: string | null; merged_sha: string | null;
  created_at: EpochMs; updated_at: EpochMs;
}
export interface TaskDep { task_id: TaskId; depends_on: TaskId }
export interface Account {
  id: AccountId; provider: Provider; label: string; config_dir: string; state: AccountState;
  command: string | null;                   // optional executable to run instead of the default claude binary (a name on PATH or an absolute path); null = default
  max_sessions_per_5h: number | null;       // manual cap; null = no manual cap
  limit_until: EpochMs | null;              // set when the provider reported a limit hit; epoch ms of resetsAt
  five_hour_utilization: number | null;     // 0..1 from rate_limit_event unifiedWindows.five_hour
  five_hour_resets_at: EpochMs | null;      // provider gives epoch seconds; stored as ms (x 1000)
  seven_day_utilization: number | null;
  seven_day_resets_at: EpochMs | null;
  rate_status: RateStatus | null;           // worst status seen in the latest rate_limit_event
  rate_updated_at: EpochMs | null;
  created_at: EpochMs;
}
export interface Profile {
  id: ProfileId; account_id: AccountId; label: string; model: ModelAlias; roles: Role[];
  max_parallel: number; state: ProfileState; created_at: EpochMs;
}
export interface Session {
  id: SessionId; run_id: RunId; task_id: TaskId | null; profile_id: ProfileId; role: Role;
  state: SessionState; outcome: SessionOutcome | null; exit_reason: SessionExitReason | null;
  result_status: ResultStatus | null; verdict: VerdictValue | null;
  attempt: number; pid: number | null; provider_session_id: string | null; model_used: string | null;
  log_path: string | null; started_at: EpochMs; ended_at: EpochMs | null; tokens_in: number; tokens_out: number;
}
export interface CheckResult {
  id: number; run_id: RunId; task_id: TaskId | null; session_id: SessionId | null; attempt: number;
  kind: CheckKind; check_id: string; label: string; status: CheckStatus;
  exit_code: number | null; duration_ms: number; output_tail: string; created_at: EpochMs;
}
export interface Finding {
  id: number; run_id: RunId; task_id: TaskId; session_id: SessionId; severity: FindingSeverity;
  file: string | null; line: number | null; reason: string; created_at: EpochMs;
}
export interface EventRow {
  id: number; run_id: RunId | null; task_id: TaskId | null; session_id: SessionId | null;
  ts: EpochMs; kind: EventKind; payload: Record<string, unknown>;
}
/** One note of the run memory file (memory-spec.md). `seq` is the stable 1-based position among the valid lines of memory.md. */
export interface MemoryNote { seq: number; session_id: SessionId; task_id: TaskId | null; text: string; created_at: EpochMs }
export interface Setting { key: SettingKey; value: unknown; updated_at: EpochMs }
export interface SettingValues {
  disallowed_models: string[];
  global_max_parallel: number;
  pause_run_on_limit: boolean;
  park_threshold: number;            // 0..1, default 0.9; applies to five_hour_utilization
  run_budget_base: number;
  run_budget_per_task: number;
  memory_last_n: number;
  retention_days: number;
  fast_test: Argv | null;
  git_user_name: string;
  git_user_email: string;
}
export interface RepoPolicy { repo: string; require_ticket: boolean; test_argv: Argv | null; updated_at: EpochMs }
export interface IdempotencyRecord {
  key: string; request_hash: string; run_id: RunId | null; response_status: number; response_body: string; created_at: EpochMs;
}

// ---- files the agents write -----------------------------------------------------------------------
/** Builder result file `.orch/out/result.json` (planner-role sessions answer in a fenced json block instead). */
export interface ResultFile {
  status: ResultStatus;
  summary: string;
  files_changed: string[];
  notes_for_memory: string[];
  open_questions: string[];
  assumptions: string[];
}
export interface FindingInput { severity: FindingSeverity; file: string | null; line: number | null; reason: string }
/** QA result file `.orch/out/verdict.json`. A `high` finding forces verdict `fail` (orchestrator rule). */
export interface QaVerdict { verdict: VerdictValue; summary: string; findings: FindingInput[]; tests_added: string[] }

// ---- scheduler pure-function shapes (see scheduler-spec.md) -----------------------------------------------
export interface GraphNode { n: number; deps: number[] }
export interface ReadyInputTask {
  id: TaskId; run_id: RunId; run_state: RunState; run_created_at: EpochMs; n: number;
  state: TaskState; wait_until: EpochMs | null;
}
export interface DispatchItem { task_id: TaskId; role: 'builder' | 'qa' }
export interface PickResultOk { ok: true; profile_id: ProfileId }
export interface PickResultWait { ok: false; reason: TaskWaitReason; until: EpochMs | null }
export type PickResult = PickResultOk | PickResultWait;

// ---- event payloads ------------------------------------------------------------------------------------
export interface TaskStateChangedPayload {
  from: TaskState; to: TaskState; event: string; attempt: number; infra_attempt: number; conflict_rounds: number; format_retries: number;
  needs_reason: NeedsYouReason | null;       // set when `to` is needs_you, so the console need not refetch the task
}
export interface RunStateChangedPayload { from: RunState; to: RunState; event: string; pause_reason: RunPauseReason | null }
export interface SessionStateChangedPayload {
  from: SessionState | null; to: SessionState; outcome: SessionOutcome | null; exit_reason: SessionExitReason | null;
  role: Role; profile_id: ProfileId;         // let the console render a new session without a refetch
}
export interface LimitHitPayload { account_id: AccountId; resets_at: EpochMs }
export interface UsageUpdatedPayload {
  account_id: AccountId; five_hour_utilization: number | null; seven_day_utilization: number | null; rate_status: RateStatus | null;
}

// ---- scheduler function inputs and outputs (all functions are pure and take injected `now`) ----------------------
export interface ReadyInput {
  tasks: ReadyInputTask[]; deps: TaskDep[]; sessions: Array<Pick<Session, 'task_id' | 'state'>>; now: EpochMs;
}
export interface ReadyOutput { promote: TaskId[]; dispatch: DispatchItem[] }
export interface PickInput {
  role: Role;
  builder_profile_id: ProfileId | null;        // profile of the task's latest builder session; used when role is 'qa'
  profiles: Profile[];                         // all profiles, any state
  accounts: Account[];
  sessions: Array<Pick<Session, 'profile_id' | 'state' | 'started_at' | 'exit_reason'>>;
  disallowed_models: string[];
  park_threshold: number;                      // setting park_threshold, default 0.9
  window_ms: number;                           // scheduler.session_window_ms, default 18000000
  now: EpochMs;
  /** A task that already failed an attempt: use a capable (not small) profile when one can run, and wait for it rather than retry on a small one. */
  prefer_capable?: boolean;
}
export interface OverlapTask { n: number; deps: number[]; allow: string[]; owns_shared: string[] }
export type OverlapConflictKind = 'overlap' | 'shared_unowned' | 'shared_multi_owner';
export interface OverlapConflict { kind: OverlapConflictKind; tasks: number[]; globs: string[] }
export interface BudgetInput { session_budget: number | null; sessions: Array<Pick<Session, 'role' | 'exit_reason'>> }
export interface BudgetResult { allowed: boolean; used: number; remaining: number | null }
export interface DeadlineEntry { session_id: SessionId; deadline_mono: number }
export interface ExtendInput { last_tick_ms: EpochMs | null; now_ms: EpochMs; threshold_ms: number; deadlines: DeadlineEntry[] }
export interface ExtendResult { gap_ms: number; extended: boolean; deadlines: DeadlineEntry[] }
export interface WindowCountInput {
  sessions: Array<Pick<Session, 'profile_id' | 'started_at' | 'exit_reason'>>; profile_ids: ProfileId[]; now: EpochMs; window_ms: number;
}
