export type RunState = 'planning' | 'awaiting_approval' | 'running' | 'paused' | 'finishing' | 'done' | 'failed' | 'cancelled';
export type RunPauseReason = 'user' | 'budget' | 'limit' | 'final_check_failed';
export type TaskState = 'blocked' | 'ready' | 'building' | 'checking' | 'qa' | 'merging' | 'merged' | 'needs_you' | 'skipped' | 'cancelled';
export type TaskWaitReason = 'limit' | 'waiting_slot' | 'waiting_quota' | 'waiting_qa' | 'waiting_profile' | 'merge_conflict';
export type NeedsYouReason = 'attempts_exhausted' | 'infra_exhausted' | 'conflicts_exhausted' | 'blocked' | 'needs_input' | 'permission_blocked';
export type SessionState = 'starting' | 'running' | 'ended' | 'closed';
export type SessionOutcome = 'done' | 'incomplete' | 'failed' | 'limit_hit' | 'crashed' | 'permission_blocked';
export type SessionExitReason = 'exited' | 'timeout' | 'signal' | 'spawn_failed' | 'reaped' | 'killed_cancel' | 'killed_skip' | 'killed_run_cancel';
export type ResultStatus = 'done' | 'blocked' | 'needs_input';
export type Role = 'planner' | 'builder' | 'qa';
/** Claude: sonnet, haiku or opus. Antigravity and Codex: the model id their CLI lists. */
export type Preset = 'strict' | 'standard';
export interface ModelInfo { id: string; label: string }
export interface AccountModels { source: 'cli' | 'builtin' | 'unavailable'; models: ModelInfo[]; message: string | null }
export interface PermissionGroupView { id: string; label: string; description: string; rules: string[]; enabled: boolean }
export interface Permissions { groups: PermissionGroupView[]; custom: string[]; default_preset: 'strict' | 'standard' }
export interface PlannerPrompt { text: string; default_text: string; is_default: boolean; placeholders: string[] }
export type ModelAlias = string;
export type Provider = 'claude_code' | 'antigravity' | 'codex' | 'fake';
export type FindingSeverity = 'info' | 'low' | 'medium' | 'high';
export type Verdict = 'pass' | 'fail';
export type CheckStatus = 'pass' | 'fail' | 'error' | 'timeout' | 'skipped';
export type CheckKind = 'scope' | 'protected' | 'empty_diff' | 'contract' | 'fast_test' | 'final';
export type RateStatus = 'allowed' | 'allowed_warning' | 'rejected';
export type AccountState = 'connected' | 'disconnected' | 'disabled';
export type ProfileState = 'active' | 'disabled';
export type EventKind =
  | 'run.created' | 'run.state_changed' | 'plan.saved' | 'plan.approved' | 'task.state_changed' | 'task.wait_changed'
  | 'session.state_changed' | 'check.recorded' | 'qa.verdict' | 'finding.recorded' | 'merge.result' | 'memory.note_added'
  | 'limit.hit' | 'usage.updated' | 'budget.exhausted' | 'tick.gap' | 'setting.changed' | 'account.changed' | 'profile.changed' | 'error';

export interface ProblemField { field: string; message: string }
export interface Problem {
  type: string; title: string; status: number; code: string; detail: string; retryable: boolean; request_id: string;
  fields?: ProblemField[]; retry_after_s?: number; current_state?: string; current_etag?: string;
}
export interface Page<T> { items: T[]; total: number; limit: number; offset: number }

export interface TaskCounts {
  blocked: number; ready: number; building: number; checking: number; qa: number;
  merging: number; merged: number; needs_you: number; skipped: number; cancelled: number;
}
export interface ScopeRule { allow: string[]; deny: string[] }
export interface CheckExpect { exit?: number; stdout_contains?: string; stdout_regex?: string }
export interface ContractCheck { id: string; label: string; argv: string[]; expect: CheckExpect; timeout_s: number }
export interface ExitContract { scope: ScopeRule; protected: string[]; creates: string[]; allow_empty: boolean; checks: ContractCheck[] }

export interface Run {
  id: string; repo: string; base_branch: string; run_branch: string; goal: string; project_kind: 'existing';
  state: RunState; pause_reason: RunPauseReason | null; ticket: string | null; preset: Preset;
  session_budget: number | null; fast_test: string[] | null; fix_rounds: number; pr_url: string | null;
  created_at: string; updated_at: string; approved_at: string | null; finished_at: string | null;
  task_counts: TaskCounts; sessions_used: number; title?: string | null;
}
export interface Task {
  id: string; run_id: string; n: number; title: string; phase: string; description: string; contract: ExitContract;
  deps: string[]; state: TaskState; wait_reason: TaskWaitReason | null; wait_until: string | null;
  needs_reason: NeedsYouReason | null; attempt: number; infra_attempt: number; conflict_rounds: number; format_retries: number;
  last_failure: string | null; branch: string | null; base_sha: string | null; merged_sha: string | null;
  created_at: string; updated_at: string;
}
export interface Session {
  id: string; run_id: string; task_id: string | null; profile_id: string; role: Role; state: SessionState;
  outcome: SessionOutcome | null; exit_reason: SessionExitReason | null; result_status: ResultStatus | null;
  verdict: Verdict | null; attempt: number; pid: number | null; provider_session_id: string | null;
  model_used: string | null; log_path: string | null; started_at: string; ended_at: string | null;
  tokens_in: number; tokens_out: number;
}
export interface SessionDetail extends Session { log_tail: string }
export interface CheckResult {
  id: number; run_id: string; task_id: string | null; session_id: string | null; attempt: number; kind: CheckKind;
  check_id: string; label: string; status: CheckStatus; exit_code: number | null; duration_ms: number;
  output_tail: string; created_at: string;
}
export interface Finding {
  id: number; run_id: string; task_id: string; session_id: string; severity: FindingSeverity;
  file: string | null; line: number | null; reason: string; created_at: string;
}
export interface MemoryNote { seq: number; session_id: string; task_id: string | null; text: string; created_at: string }
export interface Account {
  id: string; provider: Provider; label: string; config_dir: string; command: string | null; state: AccountState;
  max_sessions_per_5h: number | null; limit_until: string | null;
  five_hour_utilization: number | null; five_hour_resets_at: string | null;
  seven_day_utilization: number | null; seven_day_resets_at: string | null;
  rate_status: RateStatus | null; rate_updated_at: string | null; created_at: string;
}
export interface Profile {
  id: string; account_id: string; label: string; model: ModelAlias; roles: Role[]; max_parallel: number;
  state: ProfileState; created_at: string;
}
export interface Settings {
  disallowed_models: ModelAlias[]; global_max_parallel: number; pause_run_on_limit: boolean; park_threshold: number;
  run_budget_base: number; run_budget_per_task: number; memory_last_n: number; retention_days: number;
  fast_test: string[] | null; git_user_name: string; git_user_email: string;
}
export interface PlanTask {
  n: number; title: string; phase: string; description: string; deps: number[]; owns_shared: string[]; contract: ExitContract;
}
export interface PlanBody { tasks: PlanTask[] }
export interface Plan { id: string; run_id: string; version: number; body: PlanBody; created_at: string; approved_at: string | null }
export interface PlanVersion { id: string; version: number; created_at: string; approved_at: string | null }
export interface PlanDetail { plan: Plan; versions: PlanVersion[]; etag: string }
export interface RepoPolicy { repo: string; require_ticket: boolean; test_argv: string[] | null; updated_at: string | null }
export interface GithubStatus { ok: boolean; message: string; checked_at: string }
export interface EventRow {
  id: number; run_id: string | null; task_id: string | null; session_id: string | null; ts: string; kind: EventKind;
  payload: Record<string, unknown>;
}
export interface EventHistory { items: EventRow[]; newest_id: number }

export interface CreateRunRequest { repo: string; base_branch?: string; goal: string; ticket?: string | null; preset?: Preset }
export interface CreateAccountRequest { provider: Provider; label: string; max_sessions_per_5h?: number | null; command?: string | null }
export interface PatchAccountRequest { label?: string; state?: AccountState; max_sessions_per_5h?: number | null; command?: string | null }
export interface CreateProfileRequest { label: string; model: ModelAlias; roles: Role[]; max_parallel?: number }
export interface PatchProfileRequest { label?: string; model?: ModelAlias; roles?: Role[]; max_parallel?: number; state?: ProfileState }
export type PatchSettingsRequest = Partial<Settings>;
export interface RetryTaskRequest { guidance?: string | null }
