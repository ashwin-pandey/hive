// THE canonical port file (core/src/ports.ts). Every injected port and every cross-package function signature lives here.
// Domain types come from types.ts and enums.ts (imported, never duplicated). Specs describe behavior; this file fixes signatures.
// If a spec and this file disagree on a signature, this file wins and the spec is wrong (see CONSISTENCY.md).
// Conventions: persisted or serialized data uses snake_case; in-process port arguments use camelCase.
// `export declare function` / `export declare class` lines are signatures of functions implemented in the package named in the comment.
import type {
  Account, AccountId, Argv, CheckResult, ContractCheck, EpochMs, EventRow, ExitContract, Finding, FindingInput,
  IdempotencyRecord, MemoryNote, Plan, PlanBody, PlanId, Profile, ProfileId, RepoPolicy, Run, RunId, ScopeRule, Session,
  SessionId, Setting, SettingValues, Task, TaskDep, TaskId, QaVerdict, DeadlineEntry, ExtendInput, ExtendResult,
  BudgetInput, BudgetResult, GraphNode, OverlapConflict, OverlapTask, PickInput, PickResult, ReadyInput, ReadyOutput,
  WindowCountInput,
} from './types';
import type {
  CheckKind, CheckStatus, ModelAlias, RunPauseReason, Preset, Provider, RateStatus, ResultStatus, Role, RunState, SessionExitReason,
  SessionOutcome, SessionState, SettingKey, TaskState, VerdictValue,
} from './enums';

// =====================================================================================================
// 1. Basic ports: Clock, Rng, Fs, Exec, Logger
// =====================================================================================================
export interface Clock {
  /** Wall clock, epoch ms (Date.now in production). */
  now(): EpochMs;
  /** Monotonic ms (performance.now-based in production). Used only for deadlines and tick gaps. */
  mono(): number;
}
export interface Rng {
  /** Uniform integer in [0, maxExclusive). maxExclusive is an integer >= 1. */
  nextInt(maxExclusive: number): number;
}
export interface FsStat { size: number; mtimeMs: number; isDirectory: boolean }
export interface Fs {
  readFile(path: string): Promise<string>;                       // utf8; rejects if missing
  writeFile(path: string, data: string): Promise<void>;          // creates or truncates
  appendFile(path: string, data: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  mkdir(path: string, opts?: { recursive?: boolean }): Promise<void>;
  readdir(path: string): Promise<string[]>;                      // names only, sorted ascending
  rm(path: string, opts?: { recursive?: boolean; force?: boolean }): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  stat(path: string): Promise<FsStat>;                           // rejects if missing
}
export interface ExecOptions {
  cwd?: string;
  env?: Record<string, string>;      // complete environment; nothing is inherited
  stdin?: string;                    // when omitted stdin is closed immediately
  /**
   * The implementation starts every child in its own process group (spawn option `detached: true`).
   * On expiry it signals the WHOLE group: SIGTERM, then SIGKILL after 10000 ms, so grandchildren (test runners) do not survive.
   * After the child closes it also sends SIGKILL to the group once (ESRCH ignored) to remove orphans.
   */
  timeoutMs?: number;
  maxOutputBytes?: number;           // per stream; extra output is dropped and `truncated` is true
}
export interface ExecResult {
  exitCode: number | null;           // null when killed by a signal
  signal: string | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  truncated: boolean;
  durationMs: number;
}
export interface Exec {
  /** Runs argv[0] with argv.slice(1), no shell. Never rejects for a non-zero exit; rejects only if spawn fails. */
  run(argv: Readonly<Argv>, opts?: ExecOptions): Promise<ExecResult>;
}
export type LogFields = Record<string, string | number | boolean | null>;
/** Injected logger. One call writes one logfmt line (engine-spec.md section 17). No logger library is allowed. */
export interface Logger {
  debug(msg: string, fields?: LogFields): void;
  info(msg: string, fields?: LogFields): void;
  warn(msg: string, fields?: LogFields): void;
  error(msg: string, fields?: LogFields): void;
}

// =====================================================================================================
// 2. Constants shared by packages
// =====================================================================================================
/** QA may add only NEW files matching one of these globs (picomatch `{dot:true}`). Single definition; used by exit (qaScopeCheck), policy (QA Edit rules) and prompts (`qa_test_globs`). */
export const QA_TEST_GLOBS: readonly string[] = ['test/**', 'tests/**', '**/__tests__/**', '**/*.test.*', '**/*.spec.*', '**/*_test.go', '**/test_*.py'];
export const RESULT_FILE = '.orch/out/result.json';
export const VERDICT_FILE = '.orch/out/verdict.json';
export const OUT_DIR = '.orch/out';
export const IN_DIR = '.orch/in';

// =====================================================================================================
// 3. Config (config.schema.json / config.defaults.json shape; read by every package that gets a slice of it)
// =====================================================================================================
export interface Config {
  home: string;                                           // '~/.orch', overridden by env ORCH_HOME
  server: { port: number; bind: string };
  log: { level: 'debug' | 'info' | 'warn' | 'error' };
  scheduler: {
    tick_interval_ms: number; sleep_gap_threshold_ms: number; global_max_parallel: number; session_window_ms: number;
    kill_grace_ms: number; park_threshold: number; pause_run_on_limit: boolean;
  };
  caps: {
    quality_attempts: number; infra_attempts: number; conflict_rounds: number; format_retries: number; fix_rounds: number;
    planner_attempts: number; reap_free: number;
  };
  roles: Record<'planner' | 'builder' | 'qa', { timeout_s: number; max_turns: number }>;
  budget: { base: number; per_task: number; resume_extension: number };
  retention: { log_days: number; idempotency_hours: number };
  memory: { note_max_chars: number; last_n: number };
  models: { disallowed: string[] };
  merge: { fast_test: Argv | null };
  exit_check: { default_timeout_s: number; output_tail_lines: number; max_output_bytes: number; final_timeout_s: number; extra_path: string[] };
  git: { user_name: string; user_email: string };
  accounts: { default_max_sessions_per_5h: number | null; default_max_parallel: number };
  limits: { max_active_runs: number; max_sse_streams: number };
}

// =====================================================================================================
// 4. Paths (core/src/make-orch-paths.ts; layout in git-spec.md section 1). All paths are absolute.
// =====================================================================================================
export interface OrchPaths {
  home: string;
  mirrorDir(repo: string): string;                  // <home>/mirrors/<owner>__<name>.git
  runWorkDir(runId: RunId): string;                 // <home>/work/<runId>
  mergeWorktree(runId: RunId): string;              // <home>/work/<runId>/merge   (checked out on orch/<runId>/run)
  taskWorktree(taskId: TaskId): string;             // <home>/work/<runId>/<taskId>
  planWorktree(runId: RunId): string;               // <home>/work/<runId>/plan    (detached, read-only checkout for planner-role sessions)
  runDir(runId: RunId): string;                     // <home>/runs/<runId>
  memoryFile(runId: RunId): string;                 // <home>/runs/<runId>/memory.md
  journalFile(runId: RunId): string;                // <home>/runs/<runId>/merge-journal.json
  policyDir(runId: RunId): string;                  // <home>/runs/<runId>/policy
  settingsFile(runId: RunId, taskId: TaskId | 'plan'): string;   // <policyDir>/<taskId|plan>.settings.json
  planDir(runId: RunId): string;                    // <home>/runs/<runId>/plan   (planner marker files, engine-spec.md section 7)
  resultFile(runId: RunId, n: number, attempt: number): string;  // <home>/runs/<runId>/results/t<n>-a<attempt>.json (copy of a valid builder result.json)
  logDir(runId: RunId): string;                     // <home>/logs/<runId>
  sessionLog(runId: RunId, sessionId: SessionId): string;        // <logDir>/<sessionId>.jsonl     normalized events, lines {"ts":<ms>,"event":<SessionEvent>}; stored in session.log_path
  sessionRaw(runId: RunId, sessionId: SessionId): string;        // <logDir>/<sessionId>.raw.jsonl raw provider stdout (RunRequest.rawLogPath)
  accountConfigDir(accountId: AccountId): string;   // <home>/accounts/<accountId>/claude
  orchestratorLog(): string;                        // <home>/logs/orchestrator.log
  lockFile(): string;                               // <home>/service.lock
  universalFile(): string;                          // <home>/universal.md (optional override of prompts/universal-default.md)
}
export declare function makeOrchPaths(home: string): OrchPaths;                          // core
export declare function runBranch(runId: RunId): string;                                  // core: `orch/${runId}/run`
export declare function taskBranch(taskId: TaskId): string;                               // core: `orch/${runId}/t${n}`
export declare function runIdOf(taskId: TaskId): RunId;                                   // core
export declare function nOf(taskId: TaskId): number;                                      // core

export interface OrchEnvInput { processEnv: Record<string, string | undefined> }
export interface AgentEnvInput {
  processEnv: Record<string, string | undefined>; execDir: string; extraPath: string[];
  claudeConfigDir?: string; identity?: { name: string; email: string };
}
export declare function buildOrchEnv(input: OrchEnvInput): Record<string, string>;      // core: orchestrator's own git/gh calls (git-spec.md section 2)
export declare function buildAgentEnv(input: AgentEnvInput): Record<string, string>;    // core: exit checks and fast test (git-spec.md section 2)

// =====================================================================================================
// 5. GitOps (packages/git; behavior in git-spec.md; one method per spec subsection 5.x)
// =====================================================================================================
export type MergeResult =
  | { kind: 'merged'; sha: string }
  | { kind: 'conflict'; files: string[] }        // sorted ascending
  | { kind: 'red'; output: string };
export type GitErrorKind =
  | 'network' | 'timeout' | 'lock_busy' | 'auth' | 'repo_not_found' | 'ref_missing' | 'push_rejected' | 'disk_full' | 'invalid_input'
  | 'dirty_worktree' | 'no_merge_base' | 'worktree_branch_mismatch' | 'run_branch_diverged' | 'journal_inconsistent'
  | 'unresolved_conflict' | 'merge_failed' | 'fast_test_spawn_failed' | 'spawn_failed' | 'unknown';
export declare class GitError extends Error {
  kind: GitErrorKind; retryable: boolean; argv: Argv; exitCode: number | null; stderrTail: string;   // stderrTail: last 2000 chars
}
export declare function classifyGitError(result: ExecResult, argv: Argv): GitError | null;   // git; null when exitCode === 0
export interface GitOps {
  /** Creates or repairs the bare mirror of `repo` ('owner/name'). Idempotent. */
  ensureBare(repo: string): Promise<{ mirrorPath: string }>;
  /** Fetches only `+refs/heads/<base>:refs/remotes/origin/<base>` (never prune, never mirror). Returns the sha of origin/<base>. */
  fetchBase(repo: string, base: string): Promise<{ sha: string }>;
  /** Creates refs/heads/orch/<runId>/run at baseSha (idempotent; a resumed run keeps its progress), then the merge worktree. */
  createRunBranch(runId: RunId, baseSha: string): Promise<void>;
  /** Ensures the merge worktree <home>/work/<runId>/merge on orch/<runId>/run. Idempotent. */
  prepareMergeWorktree(runId: RunId): Promise<{ path: string }>;
  /** Detached read-only worktree <home>/work/<runId>/plan at fromRef (for planner-role sessions). Idempotent. */
  addPlanWorktree(runId: RunId, fromRef: string): Promise<{ path: string }>;
  /** Task worktree on `branch` (must equal taskBranch(taskId)), created from `fromRef` when the branch does not exist. Idempotent. */
  addWorktree(taskId: TaskId, branch: string, fromRef: string): Promise<{ path: string }>;
  removeWorktree(taskId: TaskId): Promise<void>;          // idempotent; keeps the branch
  deleteTaskBranch(taskId: TaskId): Promise<void>;        // idempotent
  cleanupRun(runId: RunId): Promise<void>;                // removes every worktree under runWorkDir; branches and remote refs are kept
  resolveRef(runId: RunId, ref: string): Promise<string>; // 40-hex sha of `ref^{commit}` in the run's mirror
  /** Changed paths of the task: merge-base(HEAD, run branch)..HEAD, --no-renames, sorted, unique. Throws dirty_worktree if uncommitted changes exist. */
  diffNames(taskId: TaskId): Promise<string[]>;
  /** name-status of sinceSha..HEAD (--no-renames) for the QA new-file rule. */
  diffStatusSince(taskId: TaskId, sinceSha: string): Promise<Array<{ status: string; path: string }>>;
  /** Deletes untracked files of the task worktree that are not in `keep`; returns the paths deleted. Tracked files are never touched. */
  discardUntracked(taskId: TaskId, keep: string[]): Promise<string[]>;
  /** Stages everything, completes an in-progress merge (MERGE_HEAD) and commits with hooks off and --no-verify. `empty` is computed from trees. */
  finalCommit(taskId: TaskId, message: string, allowEmpty: boolean): Promise<{ sha: string; empty: boolean }>;
  /** Commits message `checkpoint: limit hit`; `{sha:null}` when clean or when a half-resolved merge exists. */
  checkpointCommit(taskId: TaskId): Promise<{ sha: string | null }>;
  /** Serial merge with fast test; crash-idempotent through runs/<runId>/merge-journal.json. NO abort signal: callers wait (at most one fast test, 600 s). */
  mergeTask(runId: RunId, taskBranch: string, fastTest: Argv): Promise<MergeResult>;
  /** `a` and `b` are 40-hex shas or ref names; `orch/<runId>/...` names locate the mirror, otherwise `runId` is required (else invalid_input). */
  isAncestor(ancestor: string, descendant: string, runId?: RunId): Promise<boolean>;
  pushRun(runId: RunId): Promise<void>;                   // never forced
  deleteRemoteBranch(branch: string): Promise<void>;
  findPr(runId: RunId): Promise<{ url: string } | null>;
  createPr(runId: RunId, title: string, body: string): Promise<{ url: string }>;
  ghAuthStatus(): Promise<{ ok: boolean; message: string }>;
  /** Throws a GitError when the repository's remote cannot be read with the gh login (ls-remote). */
  checkRepoAccess(repo: string): Promise<void>;
}
export type GitFaultPoint =
  | 'ensureBare.afterInit' | 'ensureBare.afterRemote' | 'fetch.afterFetch' | 'runBranch.afterUpdateRef'
  | 'worktree.afterAdd' | 'finalCommit.afterAdd' | 'finalCommit.afterCommit' | 'checkpoint.afterAdd'
  | 'merge.afterJournal' | 'merge.afterMerge' | 'merge.afterTest' | 'merge.afterReset'
  | 'merge.afterDoneJournal' | 'push.afterPush' | 'pr.afterCreate' | 'removeWorktree.afterRemove';
export interface GitOpsDeps {
  exec: Exec; fs: Fs; clock: Clock; home: string;
  processEnv: Record<string, string | undefined>;
  extraPath: string[];                                   // config exit_check.extra_path
  execDir: string;                                       // dirname(process.execPath)
  getRunInfo(runId: RunId): Promise<{ repo: string; base_branch: string }>;
  getSettings(): Promise<{ git_user_name: string; git_user_email: string }>;
  remoteUrl?(repo: string): string;                      // default https://github.com/<repo>.git
  fault?(point: GitFaultPoint): void;                    // tests only
  sleep?(ms: number): Promise<void>;                     // backoff; default setTimeout
  fastTestTimeoutMs?: number;                            // default 600000
}
export declare function createGitOps(deps: GitOpsDeps): GitOps;                          // git/exec
export declare function renderPrTitle(input: { ticket: string | null; goal: string }): string;   // git
export declare function renderPrBody(input: { runId: RunId; goal: string; ticket: string | null; base_branch: string; tasks: Array<{ n: number; title: string; phase: string; state: TaskState }> }): string;   // git

// =====================================================================================================
// 6. ExitOps (packages/exit; behavior in exit-spec.md)
// =====================================================================================================
export type CheckResultInput = Pick<CheckResult, 'kind' | 'check_id' | 'label' | 'status' | 'exit_code' | 'duration_ms' | 'output_tail'>;
/** The engine adds run_id, task_id, session_id, attempt, created_at when inserting into check_result. */
export interface ExitOps {
  scopeCheck(contract: ExitContract, changed: string[]): CheckResultInput;        // pure; kind 'scope'
  protectedCheck(contract: ExitContract, changed: string[]): CheckResultInput;    // pure; kind 'protected'
  emptyDiffCheck(contract: ExitContract, changed: string[]): CheckResultInput;    // pure; kind 'empty_diff'
  /** Runs every contract check sequentially in the task worktree (no stop at the first failure); one row per check, kind 'contract'. Never rejects. */
  runContract(taskId: TaskId, contract: ExitContract): Promise<CheckResultInput[]>;
  /** Additive: runs one command in `cwd` with the contract-check classification and returns a row with kind 'final', check_id 'final', label 'Full test suite'. */
  runFinalCheck(cwd: string, argv: Argv, timeoutS: number): Promise<CheckResultInput>;
  /** Independence rule, then verdict fail, then any high finding forces 'fail'. */
  classifyQa(verdict: QaVerdict, builderProfileId: ProfileId, qaProfileId: ProfileId): { outcome: 'pass' | 'fail'; reasons: string[] };
  /** Additive: new-test-files-only gate over `GitOps.diffStatusSince` entries; kind 'scope', check_id 'qa_scope'. */
  qaScopeCheck(entries: Array<{ status: string; path: string }>): CheckResultInput;
}
export interface ExitOpsDeps {
  exec: Exec; worktreePath(taskId: TaskId): string;
  processEnv: Record<string, string | undefined>; execDir: string; extraPath: string[];
  defaultTimeoutS?: number;      // 300 (config exit_check.default_timeout_s)
  maxOutputBytes?: number;       // 1048576 (config exit_check.max_output_bytes)
}
export declare class ContractError extends Error { errors: string[] }
export declare class VerdictError extends Error { errors: string[] }
export declare function createExitOps(deps: ExitOpsDeps): ExitOps;                                   // exit
export declare function normalizeContract(raw: unknown): ExitContract;                              // exit; throws ContractError
export declare function normalizeVerdict(raw: unknown): QaVerdict;                                  // exit; throws VerdictError
export declare function validateContractSemantics(contract: ExitContract, ctx: { baseFiles: ReadonlySet<string>; earlierCreates: ReadonlySet<string> }): string[];   // exit
export declare function compileGlobs(globs: string[]): (path: string) => boolean;                  // core (picomatch, dot:true)
export declare function combineOutput(stdout: string, stderr: string, markers: string[]): string;  // core
export declare function tailOutput(text: string, maxLines?: number, maxBytes?: number): string;     // core (defaults 200, 65536)

// =====================================================================================================
// 7. PolicyOps (packages/policy; behavior in policy-spec.md)
// =====================================================================================================
export interface Policy {
  allowedTools: string[]; disallowedTools: string[];
  settingsPath: string;                                                            // <home>/runs/<runId>/policy/<taskId|plan>.settings.json
  settingsJson: { permissions: { allow: string[]; deny: string[] } };
}
export type PolicyErrorCode = 'unknown_preset' | 'invalid_role' | 'invalid_id' | 'unsafe_glob' | 'unsupported_glob' | 'reserved_glob';
export declare class PolicyError extends Error { code: PolicyErrorCode; detail: string }
export interface PolicyOps {
  /** builder/qa: contract and taskId required (else invalid_id). planner: contract null AND taskId null (read-only tools, no Bash writes). Pure and deterministic. */
  generatePolicy(contract: ExitContract | null, preset: Preset, runId: RunId, taskId: TaskId | null, role: Role): Policy;
  /** The Bash commands a builder may run under the preset (the Bash(...) wrapper removed), including the person's Settings. */
  allowedCommands?(preset: Preset): string[];
}
export declare function createPolicyOps(deps: { home: string }): PolicyOps;                         // policy
export declare function buildPolicyFlags(policy: Policy): Argv;                                   // policy: fixed flags + --settings + tool lists
export declare function writePolicyFile(fs: Fs, policy: Policy): Promise<void>;                   // policy: tmp file then rename
export declare function expandBraces(glob: string): string[];                                      // policy

// =====================================================================================================
// 8. MemoryOps (packages/memory; behavior in memory-spec.md)
// =====================================================================================================
export interface MemoryOps {
  sanitizeNote(raw: string): string | null;
  /** Idempotent per (session_id, text). Returns the number of lines appended. Throws Error('invalid_input') for a bad id. */
  appendNotes(runId: RunId, sessionId: SessionId, notes: string[], taskId?: TaskId | null): Promise<number>;
  /** Last memory_last_n notes as lines `- [<session_id>] <text>` (oldest first), or the string `(none)`. */
  readSlice(runId: RunId): Promise<string>;
  /** All valid notes in file order (for GET /v1/runs/{runId}/memory and the memory.note_added seq). */
  listNotes(runId: RunId): Promise<MemoryNote[]>;
}
export interface MemoryOpsDeps { fs: Fs; clock: Clock; memoryFile(runId: RunId): string; getLastN(): Promise<number> }
export declare function createMemoryOps(deps: MemoryOpsDeps): MemoryOps;                           // memory
export declare function parseNotes(fileText: string): MemoryNote[];                               // memory
export declare const NOTE_LINE: RegExp;                                                             // memory

// =====================================================================================================
// 9. UsageOps (packages/usage; behavior in usage-spec.md)
// =====================================================================================================
export interface ParsedLimit {
  kind: 'session' | 'weekly' | 'unknown';
  hour: number | null; minute: number | null; weekday: number | null; month: number | null; day: number | null;
  epoch_ms: number | null; zone: string | null;
}
/** One rate window. Shared by the adapter's `rate_limit` event and by usage (usage only produces finite utilization in 0..1). */
export interface RateWindow { utilization: number | null; resets_at: EpochMs | null; status: RateStatus | null }
export interface RateLimitInfo { five_hour: RateWindow | null; seven_day: RateWindow | null; rate_status: RateStatus | null }
export interface SessionWindowRow { account_id: AccountId; started_at: EpochMs; exit_reason: SessionExitReason | null }
export interface UsageOps {
  parseLimitMessage(text: string): ParsedLimit | null;
  /** Local-timezone reset time strictly after `now`, or null. The engine builds ClassifyInput.limit_message = {resets_at: computeLimitUntil(parsed, now)} from it. */
  computeLimitUntil(parsed: ParsedLimit, now: EpochMs, tzOffsetMinutes?: number): EpochMs | null;
  parseRateLimitEvent(obj: unknown): RateLimitInfo | null;
  sessionsInWindow(sessions: SessionWindowRow[], accountId: AccountId, now: EpochMs, windowMs: number): number;
  /** Reference helper (usage-spec.md section 3). Not called by the v1 engine: ClassifyResult.limit is the single reset-time rule. */
  resolveLimitUntil(input: { rate: RateLimitInfo | null; parsed: ParsedLimit | null; now: EpochMs; tz?: number }): { limit_until: EpochMs; source: 'rate_event' | 'message' | 'fallback' };
}
export declare function createUsageOps(): UsageOps;                                                 // usage

// =====================================================================================================
// 10. PromptOps and prompt helpers (core/src/prompts; behavior in prompt-spec.md)
// =====================================================================================================
export type PromptKind = 'planner' | 'plan_review' | 'plan_revise' | 'builder' | 'qa';
export interface PromptOps {
  /** Throws Error with the messages listed in prompt-spec.md section 4 (unknown kind, missing/unexpected variable, empty, too long). */
  renderPrompt(kind: PromptKind, vars: Record<string, string>): { system: string; user: string };
}
export declare function createPromptOps(): PromptOps;                                              // core
export declare function detectTestCommand(files: string[], packageJson: object | null): { ok: true; argv: string[]; source: string } | { ok: false; error: string };   // core
export declare function mergeConflictInstruction(runId: RunId): string;                            // core: exact text in prompt-spec.md section 6 rule 6
export declare function extractFencedJson(text: string): unknown | null;                           // core: last ```json block, JSON.parse; null on none or parse error

// =====================================================================================================
// 11. Adapters (packages/adapters; behavior in adapter-spec.md)
// =====================================================================================================
export type CancelReason = 'cancel' | 'skip' | 'run_cancel' | 'timeout' | 'shutdown' | 'reap';
/** The part of Policy the adapter needs. settingsJson is written by the engine (writePolicyFile) before the session starts. */
export type AdapterPolicy = Pick<Policy, 'allowedTools' | 'disallowedTools' | 'settingsPath'>;
export interface RunRequest {
  sessionId: SessionId; runId: RunId; taskId: TaskId | null;
  role: Role;
  model: ModelAlias;                       // passed to --model unchanged
  workdir: string;                         // absolute; cwd of the process
  prompt: string;                          // PromptOps.renderPrompt(...).user
  system: string;                          // PromptOps.renderPrompt(...).system ('' allowed)
  limits: { maxTurns: number; timeoutMs: number };
  policy: AdapterPolicy;                   // settingsPath '' only for probe()
  /** account.command: run this executable instead of the adapter's default claude binary. null or absent = default. */
  /** account.command: run this executable instead of the provider's default binary. null or absent = default. (Name kept from the Claude-only version.) */
  claudeCommand?: string | null;
  /** Set when the custom command was an alias: arguments that go before the adapter's own, and environment variables that win over the adapter's. */
  commandArgs?: string[];
  commandEnv?: Record<string, string>;
  accountConfigDir: string;                // account.config_dir -> CLAUDE_CONFIG_DIR (the account's own config folder; loaded through --setting-sources user)
  /** Git identity for the session (builder only): GIT_AUTHOR_* and GIT_COMMITTER_* so a clean `git merge orch/<runId>/run` can create its merge commit. null = none. */
  gitIdentity: { name: string; email: string } | null;
  env: Record<string, string>;             // overrides; keys must match ^(ORCH_[A-Z0-9_]+|TZ|LANG|LC_ALL)$, otherwise spawn_error code bad_env
  rawLogPath: string;                      // absolute; '' disables raw capture (probe)
}
export interface InitEvent { type: 'init'; provider_session_id: string; model: string; cwd: string; permission_mode: string; claude_code_version: string }
export interface TextEvent { type: 'text'; text: string }
export interface ToolUseEvent { type: 'tool_use'; tool_use_id: string; name: string; input_preview: string }
export interface ToolResultEvent { type: 'tool_result'; tool_use_id: string; is_error: boolean; content_preview: string }
export interface PermissionDeniedEvent { type: 'permission_denied'; tool_name: string; tool_use_id: string; reason_type: string; message: string }
export interface RateLimitEvent { type: 'rate_limit'; status: RateStatus; rate_limit_type: string | null; resets_at: EpochMs | null; five_hour: RateWindow | null; seven_day: RateWindow | null }
export interface UsageEvent { type: 'usage'; model: string | null; input_tokens: number; cache_creation_tokens: number; cache_read_tokens: number; output_tokens: number; cost_usd: number | null }
export interface Denial { tool_name: string; tool_use_id: string }
export interface ResultEvent {
  type: 'result'; subtype: string; is_error: boolean; result_text: string; num_turns: number; stop_reason: string | null; terminal_reason: string | null;
  duration_ms: number; permission_denials: Denial[]; api_error_status: number | null; errors: string[];
}
export interface StderrEvent { type: 'stderr'; text: string }
export interface SpawnErrorEvent { type: 'spawn_error'; code: string | null; message: string }
export type SessionEvent = InitEvent | TextEvent | ToolUseEvent | ToolResultEvent | PermissionDeniedEvent | RateLimitEvent | UsageEvent | ResultEvent | StderrEvent | SpawnErrorEvent;
/** One line of session.log_path. */
export interface SessionLogLine { ts: EpochMs; event: SessionEvent }
export interface TokenSummary {
  tokens_in: number; tokens_out: number; input_tokens: number; cache_creation_tokens: number; cache_read_tokens: number; cost_usd: number | null;
}
export interface StreamSummary {
  provider_session_id: string | null; model: string | null; result: ResultEvent | null; usage: UsageEvent | null; latest_rate: RateLimitEvent | null;
  worst_rate_status: RateStatus | null; rejected_resets_at: EpochMs | null; denials: Denial[]; final_text: string | null; tokens: TokenSummary;
}
export interface RunFinish {
  exit_code: number | null; signal: string | null; spawn_failed: boolean; cancel_reason: CancelReason | null; duration_ms: number;
  stderr_tail: string; raw_truncated: boolean; oversize_lines: number; parse_errors: number; summary: StreamSummary;
}
export interface AgentRun {
  readonly pid: number | null;
  readonly finished: Promise<RunFinish>;   // never rejects
  getDeadlineMono(): number;
  setDeadlineMono(v: number): void;
}
export interface ProbeRequest { accountConfigDir: string; model?: ModelAlias; /** account.command */ command?: string | null; commandArgs?: string[]; commandEnv?: Record<string, string> }
export type ProbeResult =
  | { ok: true; version: string; model: string; rate: RateLimitEvent | null }
  | { ok: false; code: 'not_installed' | 'not_logged_in' | 'timeout' | 'error'; message: string };
export interface ModelInfo { id: string; label: string }
/** The models an account can use. source 'cli': the CLI listed them. 'builtin': the CLI has no list command, these are the aliases it accepts. */
export type ListModelsResult =
  | { ok: true; source: 'cli' | 'builtin'; models: ModelInfo[] }
  | { ok: false; code: 'not_installed' | 'not_logged_in' | 'timeout' | 'error'; message: string };
export interface AgentAdapter {
  readonly provider: Provider;
  probe(req: ProbeRequest): Promise<ProbeResult>;          // never throws
  /** The models this account can use. Absent when the CLI cannot say. Read-only, never spends model quota, never throws. */
  listModels?(req: ProbeRequest): Promise<ListModelsResult>;
  run(req: RunRequest, onEvent: (e: SessionEvent) => void): AgentRun;   // returns synchronously after the spawn attempt
  cancel(run: AgentRun, reason: CancelReason): Promise<void>;           // idempotent; first reason wins; resolves when run.finished settled
}
export interface AdapterDeps {
  clock: Clock; fs: Fs; log: Logger;
  sleep(ms: number): Promise<void>;
  every(ms: number, fn: () => void): { stop(): void };
}
export interface ClaudeAdapterConfig {
  claudeBin: string; path: string; home: string; scratchDir: string; killGraceMs: number;
  /** The login user name (USER). Claude Code looks its login up in the macOS Keychain by it, so a child without USER reads "not logged in". */
  user?: string;
  /** Default executables of the other providers (a bare name is looked up on PATH). */
  antigravityBin?: string; codexBin?: string;
}
export interface FileState { state: 'valid' | 'missing' | 'invalid'; result_status: ResultStatus | null; verdict: VerdictValue | null }
export interface ClassifyInput {
  role: Role; now: EpochMs; spawn_failed: boolean; cancel_reason: CancelReason | null; exit_code: number | null; signal: string | null;
  summary: StreamSummary;
  /** Engine: when summary.result.is_error, {resets_at: usage.computeLimitUntil(usage.parseLimitMessage(result_text), now)} (resets_at null when no time could be computed), else null. */
  limit_message: { resets_at: EpochMs | null } | null;
  file: FileState;
}
export interface ClassifyResult {
  outcome: SessionOutcome; exit_reason: SessionExitReason; result_status: ResultStatus | null; verdict: VerdictValue | null;
  limit: { resets_at: EpochMs } | null; rule: string;
}
export declare function createClaudeAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter;   // adapters/claude
export declare function createAntigravityAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter;   // adapters/antigravity
export declare function createCodexAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter;   // adapters/codex
export declare function createFakeAdapter(cfg: { scenariosDir: string }, deps: AdapterDeps): AgentAdapter; // adapters/fake
export declare function buildArgv(req: RunRequest): Argv;                                                  // adapters/claude (args after the executable)
export declare function buildEnv(req: RunRequest, cfg: Pick<ClaudeAdapterConfig, 'path' | 'home'>): Record<string, string>;   // adapters/claude
export declare function classifyOutcome(input: ClassifyInput): ClassifyResult;                              // adapters

// =====================================================================================================
// 12. Core pure functions the engine calls (core/src/scheduler, core/src/select-transition.ts, ...)
// =====================================================================================================
export interface Transition { from: string; event: string; to: string; guard: string | null; effects: string[]; increments: string[] }
export interface Machine { states: string[]; initial: string[]; terminal: string[]; events: string[]; transitions: Transition[] }
export interface GuardFacts {
  attempt: number; infra_attempt: number; conflict_rounds: number; format_retries: number; fix_rounds: number;
  deps_satisfied: boolean; can_dispatch: boolean; plan_valid: boolean;
  planner_sessions: number;          // planner-role sessions of the run whose exit_reason is not 'reaped' (including the one that just ended)
  reaped_sessions: number;           // sessions of the task with exit_reason 'reaped' (including the one that just ended); for run events 0
  pause_on_limit: boolean; has_merged_task: boolean; pause_reason: RunPauseReason | null;
}
export interface Caps {
  quality_attempts: number; infra_attempts: number; conflict_rounds: number; format_retries: number; fix_rounds: number;
  planner_attempts: number; reap_free: number;
}
export declare function evalGuard(guard: string | null, f: GuardFacts, caps: Caps): boolean;
export declare function selectTransition(machine: Machine, from: string, event: string, f: GuardFacts, caps: Caps): Transition | null;
export declare function detectCycles(nodes: ReadonlyArray<GraphNode>): number[][];
export declare function unknownDeps(nodes: ReadonlyArray<GraphNode>): Array<{ n: number; dep: number }>;
export declare function topoWaves(nodes: ReadonlyArray<GraphNode>): { ok: true; waves: number[][] } | { ok: false; cycles: number[][] };
export declare function readyTasks(input: ReadyInput): ReadyOutput;
export declare function globsOverlap(a: string, b: string): boolean;
export declare function overlapCheck(input: { tasks: OverlapTask[] }): OverlapConflict[];
export declare function countSessionsInWindow(input: WindowCountInput): number;
export declare function pickProfile(input: PickInput): PickResult;
export declare function computeBudget(taskCount: number, base?: number, perTask?: number): number;
export declare function budgetCheck(input: BudgetInput): BudgetResult;
export declare function extendDeadlines(input: ExtendInput): ExtendResult;
export declare function generateId(prefix: string, length: number, rng: Rng): string;
export type { DeadlineEntry };

// =====================================================================================================
// 13. Database port (packages/store implements; better-sqlite3 is synchronous)
// =====================================================================================================
export interface PageArgs { limit: number; offset: number }
export interface Page<T> { items: T[]; total: number; limit: number; offset: number }
export interface Reads {
  // engine
  getRun(id: RunId): Run | null; listRuns(states: RunState[]): Run[];
  getTask(id: TaskId): Task | null; listTasks(runId: RunId): Task[];             // ordered by n
  listTaskDeps(runId: RunId): TaskDep[];
  getSession(id: SessionId): Session | null;
  listSessions(f: { run_id?: RunId; task_id?: TaskId; states?: SessionState[]; role?: Role }): Session[];   // ordered by started_at, id
  listSessionsForScheduling(): Array<Pick<Session, 'profile_id' | 'state' | 'started_at' | 'exit_reason'>>;   // all sessions, all runs
  getAccount(id: AccountId): Account | null; listAccounts(): Account[];
  getProfile(id: ProfileId): Profile | null; listProfiles(): Profile[];
  getSettings(): SettingValues; getRepoPolicy(repo: string): RepoPolicy | null;
  getLatestPlan(runId: RunId): Plan | null; listChecks(taskId: TaskId, attempt: number): CheckResult[]; listFindings(taskId: TaskId): Finding[];
  // api (paging orders: runs created_at desc; tasks n asc; checks and findings id asc; sessions started_at desc; accounts created_at asc; profiles created_at asc)
  pageRuns(a: PageArgs & { state?: RunState }): Page<Run>;
  pageTasks(runId: RunId, a: PageArgs): Page<Task>;
  pageChecks(taskId: TaskId, a: PageArgs): Page<CheckResult>;
  pageFindings(taskId: TaskId, a: PageArgs): Page<Finding>;
  pageSessions(runId: RunId, a: PageArgs & { task_id?: TaskId }): Page<Session>;
  pageAccounts(a: PageArgs): Page<Account>;
  pageProfiles(accountId: AccountId, a: PageArgs): Page<Profile>;
  listPlans(runId: RunId): Plan[];                                                  // version ascending
  getPlanByVersion(runId: RunId, version: number): Plan | null;
  listEventsAfter(a: { after: number; run_id?: RunId; limit: number }): EventRow[]; // id ascending
  newestEventId(): number;                                                          // 0 when no events
  taskCounts(runId: RunId): Record<TaskState, number>;
  sessionsUsed(runId: RunId): number;                                               // builder and qa sessions that are not spawn_failed
  countActiveRuns(): number;                                                        // runs in planning, awaiting_approval, running, paused, finishing
  getIdempotency(key: string): IdempotencyRecord | null;
}
export interface Tx extends Reads {
  /** CAS: UPDATE ... WHERE id = ? AND state = <expected>; returns true when exactly one row changed. */
  updateTask(id: TaskId, expected: TaskState, patch: Partial<Task>): boolean;
  updateRun(id: RunId, expected: RunState, patch: Partial<Run>): boolean;
  updateSession(id: SessionId, expected: SessionState, patch: Partial<Session>): boolean;
  updateAccount(id: AccountId, patch: Partial<Account>): void;
  insertRun(row: Run): void; insertSession(row: Session): void; insertPlan(row: Plan): void;
  insertTasks(rows: Task[]): void; insertTaskDeps(rows: TaskDep[]): void;
  insertCheckResult(row: Omit<CheckResult, 'id'>): number; insertFinding(row: Omit<Finding, 'id'>): number;
  insertEvent(row: Omit<EventRow, 'id'>): number;
  insertIdempotency(row: IdempotencyRecord): void; deleteIdempotencyBefore(createdBefore: EpochMs): number;
  upsertSetting(key: SettingKey, value: unknown, now: EpochMs): void;
  upsertRepoPolicy(row: RepoPolicy): void;
  insertAccount(row: Account): void; deleteAccount(id: AccountId): void;
  insertProfile(row: Profile): void; updateProfile(id: ProfileId, patch: Partial<Profile>): void; deleteProfile(id: ProfileId): void;
  afterCommit(fn: () => void): void;                                                // used by the SSE broadcaster only
}
export interface Db {
  /** BEGIN IMMEDIATE; commit when fn returns; rollback and rethrow when it throws. fn MUST be synchronous (a returned Promise throws TypeError). */
  tx<T>(fn: (t: Tx) => T): T;
  read: Reads;
}
export type { Setting };

// =====================================================================================================
// 14. Engine (packages/engine; behavior in engine-spec.md)
// =====================================================================================================
export interface Timers { setTimeout(fn: () => void, ms: number): { clear(): void } }   // tick scheduling; tests drive it by hand
export interface EngineDeps {
  db: Db; clock: Clock; rng: Rng; fs: Fs; exec: Exec; log: Logger; timers: Timers;
  config: Config; paths: OrchPaths;
  claudeBin: string;                         // absolute path used by the claude adapter; reconcile matches its basename in `ps`
  universalDefault: string;                  // contents of prompts/universal-default.md (used when paths.universalFile() does not exist)
  adapters: Record<Provider, AgentAdapter>;
  git: GitOps; exit: ExitOps; policy: PolicyOps; memory: MemoryOps; usage: UsageOps; prompts: PromptOps;
}
export type ControlResult =
  | { ok: true }
  | { ok: false; code: 'conflict_state' | 'not_found' | 'plan_invalid' | 'no_test_command' | 'git_error'; message: string; errors?: string[] };
/** What apps/api calls. The API reads the database through Db.read and writes through Db.tx only for run creation, plan edits and CRUD of accounts, profiles, settings, repo policy; every state-machine, git, adapter and memory access goes through this interface. */
export interface EngineApi {
  start(): Promise<void>;            // reconcile (engine-spec.md section 16), then the tick loop
  stop(): Promise<void>;             // graceful shutdown (section 18)
  kick(): void;                      // schedule one immediate tick
  approvePlan(runId: RunId, planId: PlanId): Promise<ControlResult>;
  rejectPlan(runId: RunId, guidance: string | null): Promise<ControlResult>;   // API POST /plan/revise: body.instruction is the guidance
  pauseRun(runId: RunId): Promise<ControlResult>;
  resumeRun(runId: RunId): Promise<ControlResult>;
  cancelRun(runId: RunId): Promise<ControlResult>;
  cancelTask(taskId: TaskId): Promise<ControlResult>;
  skipTask(taskId: TaskId): Promise<ControlResult>;
  retryTask(taskId: TaskId, guidance: string | null): Promise<ControlResult>;
  openPullRequest(runId: RunId): Promise<ControlResult & { url?: string }>;
  githubStatus(): Promise<{ ok: boolean; message: string }>;                   // GitOps.ghAuthStatus
  /** Reads the repository's remote refs with the gh login; `{ok:false, message}` says why it cannot be read (not found, no access, offline). */
  checkRepoAccess(repo: string): Promise<{ ok: true } | { ok: false; kind: string; message: string }>;
  listMemoryNotes(runId: RunId): Promise<MemoryNote[]>;                         // MemoryOps.listNotes
  /** Models an account can use, from its adapter; cached for a few minutes. */
  listAccountModels(accountId: AccountId): Promise<ListModelsResult | { ok: false; code: 'unknown_account' | 'unsupported'; message: string }>;
  readSessionLogTail(sessionId: SessionId, tailLines: number): Promise<string>; // last lines of session.log_path, at most 65536 bytes; '' when the file is missing
}
export declare function createEngine(deps: EngineDeps): EngineApi;                                      // engine
export type { PlanBody, ScopeRule, ContractCheck, FindingInput, CheckKind, CheckStatus };
