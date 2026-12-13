# Adapter spec (`packages/adapters/`)

Binding for the `AgentAdapter` port, the Claude Code adapter (`adapters/src/claude/`) and the fake adapter (`adapters/src/fake/`). Names in `enums.ts`, `types.ts`, `transitions.json` and `config.defaults.json` are binding. Reference implementation of every PURE part: `foundation/lib/claude-reference.mjs` (events, summary, argv, env, outcome classification, fake step interpreter). Everything is checked by `node foundation/validate-adapter.mjs` (prints `OK`).

Style rule used in this file: data that is persisted or serialized (events, summaries, results) uses snake_case; in-process port arguments (`RunRequest`, `AdapterPolicy`) use camelCase, matching `PolicyOps` (`allowedTools`, `settingsPath`).

## 1. Constants

| Name | Value | Meaning |
| --- | --- | --- |
| `KILL_GRACE_MS` | `10000` (config `scheduler.kill_grace_ms`) | SIGTERM to SIGKILL delay |
| `TIMEOUT_POLL_MS` | `1000` | how often the deadline is compared with `clock.mono()` |
| `RAW_CAP_BYTES` | `8388608` (8 MiB) | maximum raw stdout kept in `rawLogPath` |
| `LINE_MAX_BYTES` | `1048576` (1 MiB) | longest stdout line that is parsed; longer lines are dropped |
| `STDERR_TAIL_BYTES` | `16384` | stderr tail kept in `RunFinish.stderr_tail` |
| `STDERR_EVENT_MAX` | `200` | stderr lines emitted as `stderr` events per session |
| `STDERR_LINE_MAX` | `2000` | characters per stderr event (longer: cut and `…` appended) |
| `PREVIEW_MAX` | `500` | characters of `input_preview`, `content_preview`, `message` (longer: first 500 plus `…`, so at most 501) |
| `RESULT_TEXT_MAX` | `2000` | characters of `result` event `result_text` (same cut rule) |
| `FINAL_TEXT_MAX` | `1048576` | characters of `StreamSummary.final_text` (hard cut, no suffix) |
| `PROMPT_MAX_BYTES` | `200000` | `RunRequest.prompt` plus `system` larger than this: `spawn_error` code `prompt_too_large`, no process |
| `PROBE_TIMEOUT_MS` | `60000` | probe session timeout |

## 2. Ports

```ts
// ALL types of this section are defined in foundation/ports.ts (Logger, AdapterDeps, ClaudeAdapterConfig, RunRequest, RunFinish, AgentRun,
// AgentAdapter, ProbeRequest, ProbeResult, CancelReason, AdapterPolicy, TokenSummary, StreamSummary, SessionEvent and its members, RateWindow). ports.ts wins on any difference.
// Shown here for reading; policy is AdapterPolicy = Pick<Policy,'allowedTools'|'disallowedTools'|'settingsPath'> (PolicyOps returns Policy; the engine writes settingsJson).
export interface AdapterDeps {
  clock: Clock;
  fs: Fs;                                   // used only to append the raw capture file
  log: Logger;
  /** Resolves after ms of CLOCK time (production: setTimeout; tests: advances a fake clock). */
  sleep(ms: number): Promise<void>;
  /** Calls fn every ms until stop() (production: setInterval; tests: manual). */
  every(ms: number, fn: () => void): { stop(): void };
}

export interface ClaudeAdapterConfig {
  claudeBin: string;       // absolute path of the `claude` executable (resolved once at startup; never searched via PATH at spawn)
  path: string;            // PATH value for the child: unique dirs of [dirname(claudeBin), dirname(process.execPath), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'] joined with ':'
  home: string;            // HOME for the child (the user's HOME, unchanged)
  scratchDir: string;      // empty directory used as cwd by probe()
  killGraceMs: number;     // 10000
}

// AdapterPolicy (ports.ts): { allowedTools: string[]; disallowedTools: string[]; settingsPath: string }   // settingsPath '' only for probe()

export interface RunRequest {
  sessionId: SessionId; runId: RunId; taskId: TaskId | null;
  role: Role;
  model: ModelAlias;                       // 'sonnet' | 'haiku' | 'opus'; passed to --model unchanged
  workdir: string;                         // absolute; cwd of the process
  prompt: string;                          // PromptOps.renderPrompt(...).user
  system: string;                          // PromptOps.renderPrompt(...).system ('' allowed)
  limits: { maxTurns: number; timeoutMs: number };   // from config roles.<role>.max_turns and timeout_s * 1000
  policy: AdapterPolicy;
  gitIdentity: { name: string; email: string } | null;   // builder: GIT_AUTHOR_*/GIT_COMMITTER_* in the child env (a clean `git merge orch/<runId>/run` needs it); else null
  accountConfigDir: string;                // account.config_dir -> CLAUDE_CONFIG_DIR
  env: Record<string, string>;             // overrides; keys must match ^(ORCH_[A-Z0-9_]+|TZ|LANG|LC_ALL)$, otherwise spawn_error code bad_env
  rawLogPath: string;                      // absolute; raw stdout capture (section 6)
}

export type CancelReason = 'cancel' | 'skip' | 'run_cancel' | 'timeout' | 'shutdown' | 'reap';

export interface RunFinish {
  exit_code: number | null;                // null when killed by a signal or when the process never started
  signal: string | null;                   // e.g. 'SIGTERM', 'SIGKILL', 'SIGSEGV'
  spawn_failed: boolean;                   // spawn threw or emitted 'error' before a pid, or the request was rejected (bad_env, prompt_too_large)
  cancel_reason: CancelReason | null;      // first reason passed to cancel(), or 'timeout' when the deadline fired
  duration_ms: number;                     // clock.mono() difference, start of spawn to close
  stderr_tail: string;                     // last STDERR_TAIL_BYTES of stderr, utf8
  raw_truncated: boolean;                  // the 8 MiB raw cap was hit
  oversize_lines: number;                  // stdout lines longer than LINE_MAX_BYTES that were dropped
  parse_errors: number;                    // stdout lines that were not JSON
  summary: StreamSummary;
}

export interface AgentRun {
  readonly pid: number | null;             // set before run() returns; null if spawn failed
  readonly finished: Promise<RunFinish>;   // never rejects
  /** Current deadline in clock.mono() units. */
  getDeadlineMono(): number;
  /** Replace the deadline (the engine applies extendDeadlines results). */
  setDeadlineMono(v: number): void;
}

export interface ProbeRequest { accountConfigDir: string; model?: ModelAlias }   // default model 'haiku'
export type ProbeResult =
  | { ok: true; version: string; model: string; rate: RateLimitEvent | null }
  | { ok: false; code: 'not_installed' | 'not_logged_in' | 'timeout' | 'error'; message: string };

export interface AgentAdapter {
  readonly provider: 'claude_code' | 'fake';
  /** Cheap health check of one account. Section 9. Never throws. */
  probe(req: ProbeRequest): Promise<ProbeResult>;
  /** Starts a session. Returns synchronously after the spawn attempt. Events go to onEvent in stream order; onEvent must not throw (the adapter catches and logs if it does). */
  run(req: RunRequest, onEvent: (e: SessionEvent) => void): AgentRun;
  /** Idempotent. First call wins the reason. SIGTERM to the process group, SIGKILL after killGraceMs. Resolves when `run.finished` has settled. */
  cancel(run: AgentRun, reason: CancelReason): Promise<void>;
}

export interface TokenSummary {
  tokens_in: number;            // input_tokens + cache_creation_tokens + cache_read_tokens (all prompt tokens); stored in session.tokens_in
  tokens_out: number;           // output_tokens; stored in session.tokens_out
  input_tokens: number; cache_creation_tokens: number; cache_read_tokens: number;
  cost_usd: number | null;      // result.total_cost_usd; null when no result line arrived
}

export interface StreamSummary {
  provider_session_id: string | null;        // init.provider_session_id
  model: string | null;                      // init.model (the model the CLI says it runs); session.model_used = usage.model ?? this
  result: ResultEvent | null;
  usage: UsageEvent | null;
  latest_rate: RateLimitEvent | null;
  worst_rate_status: RateStatus | null;      // maximum of all rate_limit event statuses (allowed < allowed_warning < rejected); null if none seen
  rejected_resets_at: EpochMs | null;        // max resets_at among windows (or the overall status) with status 'rejected'; null if none
  denials: Array<{ tool_name: string; tool_use_id: string }>;   // union of permission_denied events and result.permission_denials, unique by tool_use_id
  final_text: string | null;                 // result.result when a result line arrived (cut at FINAL_TEXT_MAX), else the last text event
  tokens: TokenSummary;
}
```

Factories: `createClaudeAdapter(cfg: ClaudeAdapterConfig, deps: AdapterDeps): AgentAdapter` and `createFakeAdapter(cfg: { scenariosDir: string }, deps: AdapterDeps): AgentAdapter`. The pure functions are exported from separate files, one per file: `buildArgv(req: RunRequest): Argv`, `buildEnv(req: RunRequest, cfg: Pick<ClaudeAdapterConfig,'path'|'home'>): Record<string,string>`, `normalizeLine(o: unknown, sum: SummaryAccumulator): SessionEvent[]`, `classifyOutcome(input: ClassifyInput): ClassifyResult` (section 7).

## 3. SessionEvent (normalized)

Schema: `foundation/schemas/session-event.schema.json` (discriminator `type`, `additionalProperties: false`). Events carry no timestamp; the session manager stamps them. Timestamps in events that are provider times are epoch MILLISECONDS (the CLI sends seconds; multiply by 1000 and round).

```ts
export type SessionEvent = InitEvent | TextEvent | ToolUseEvent | ToolResultEvent | PermissionDeniedEvent | RateLimitEvent | UsageEvent | ResultEvent | StderrEvent | SpawnErrorEvent;
export interface InitEvent { type: 'init'; provider_session_id: string; model: string; cwd: string; permission_mode: string; claude_code_version: string }
export interface TextEvent { type: 'text'; text: string }                                   // non-blank assistant text block, full text
export interface ToolUseEvent { type: 'tool_use'; tool_use_id: string; name: string; input_preview: string }   // JSON.stringify(input), cut at PREVIEW_MAX
export interface ToolResultEvent { type: 'tool_result'; tool_use_id: string; is_error: boolean; content_preview: string }
export interface PermissionDeniedEvent { type: 'permission_denied'; tool_name: string; tool_use_id: string; reason_type: string; message: string }
export interface RateWindow { utilization: number | null; resets_at: EpochMs | null; status: RateStatus | null }
export interface RateLimitEvent { type: 'rate_limit'; status: RateStatus; rate_limit_type: string | null; resets_at: EpochMs | null; five_hour: RateWindow | null; seven_day: RateWindow | null }
export interface UsageEvent { type: 'usage'; model: string | null; input_tokens: number; cache_creation_tokens: number; cache_read_tokens: number; output_tokens: number; cost_usd: number | null }
export interface ResultEvent { type: 'result'; subtype: string; is_error: boolean; result_text: string; num_turns: number; stop_reason: string | null; terminal_reason: string | null; duration_ms: number; permission_denials: Array<{ tool_name: string; tool_use_id: string }>; api_error_status: number | null; errors: string[] }
export interface StderrEvent { type: 'stderr'; text: string }
export interface SpawnErrorEvent { type: 'spawn_error'; code: string | null; message: string }
```

### Event table (`type` -> source line in the `stream-json` output)

| `type` | Emitted when | Fields from the CLI line |
| --- | --- | --- |
| `init` | line `{"type":"system","subtype":"init"}` | `provider_session_id` = `session_id`; `model`; `cwd`; `permission_mode` = `permissionMode`; `claude_code_version` |
| `text` | each block `{"type":"text","text"}` of an `assistant` line whose text is not blank (`trim() !== ''`) | `text` unchanged |
| `tool_use` | each block `{"type":"tool_use"}` of an `assistant` line | `tool_use_id` = `id`, `name`, `input_preview` = `JSON.stringify(input ?? {})` cut |
| `tool_result` | each block `{"type":"tool_result"}` of a `user` line | `tool_use_id`, `is_error` = `is_error === true`, `content_preview` = content string, or the `text` blocks of a content array joined with `\n`, cut |
| `permission_denied` | line `{"type":"system","subtype":"permission_denied"}` | `tool_name`, `tool_use_id`, `reason_type` = `decision_reason_type`, `message` cut |
| `rate_limit` | line `{"type":"rate_limit_event"}` | see below |
| `usage` | line `{"type":"result"}`, immediately BEFORE the `result` event | tokens from the top-level `usage` object (never from `modelUsage`, which is empty for a bad model); `model` = first key of `modelUsage`, else the init model, else null; `cost_usd` = `total_cost_usd` or null |
| `result` | line `{"type":"result"}` | `subtype`, `is_error` (`=== true`), `result_text` = `result` string (or '') cut at `RESULT_TEXT_MAX`, `num_turns`, `stop_reason`, `terminal_reason`, `duration_ms`, `permission_denials` (`tool_name`, `tool_use_id` only), `api_error_status` (or null), `errors` (strings, or `[]`) |
| `stderr` | each complete stderr line (non-blank), at most `STDERR_EVENT_MAX` per session; also each non-JSON stdout line as `[stdout non-json] <line>` | `text` cut at `STDERR_LINE_MAX` |
| `spawn_error` | spawn threw or the child emitted `error`, or the request was rejected | `code` = Node error code (`ENOENT`, `EACCES`) or `bad_env` or `prompt_too_large`, else null; `message` = error message |

Ignored lines (no event): `system` lines with any other `subtype` (`hook_started`, `hook_response`, `thinking_tokens`, ...), `thinking` content blocks, `stream_event`, and any unknown `type`.

`rate_limit` mapping (input `rate_limit_info` = `i`):
- `five_hour` / `seven_day` = `{utilization: i.unifiedWindows.<w>.utilization, resets_at: resetsAt * 1000, status}` or `null` when the window is absent.
- A status string outside `allowed | allowed_warning | rejected` becomes `allowed_warning`; a missing status is `null` (window) or `allowed` (overall).
- `status` = the worst of `i.status` and the two window statuses (`allowed` < `allowed_warning` < `rejected`). `overageStatus` is NEVER used (the fixtures show `overageStatus: "rejected"` while `status` is `allowed_warning`).
- `rate_limit_type` = `i.rateLimitType` or null; `resets_at` = `i.resetsAt * 1000` or null.

### Order guarantees
Events are emitted in stdout line order; blocks of one `assistant` line in block order. Stderr events are interleaved by arrival time (never reordered relative to each other). The last stdout event of a normal session is `usage` followed by `result`.

### Golden examples (derived by hand from the recordings; `fixtures/claude/<name>.expected.json` holds the full arrays)

| Fixture | Event types in order | Notes |
| --- | --- | --- |
| `ok.stream.jsonl` | `init, text, rate_limit, usage, result` | tokens_in 25734 (2 + 7255 + 18477), tokens_out 4, cost 0.00163797 |
| `permission-denied.stream.jsonl` | `init, tool_use, permission_denied, tool_result, rate_limit, text, usage, result` | thinking blocks skipped; `result.permission_denials` has 1 entry; `message` and `content_preview` cut to 500 chars plus `…` |
| `max-turns.stream.jsonl` | `init, tool_use, tool_result, tool_use, tool_result, tool_use, tool_result, tool_use, rate_limit, tool_result, usage, result` | `subtype error_max_turns`, `is_error true`, `result_text ''`, `errors ["Reached maximum number of turns (1)"]` |
| `bad-model.stream.jsonl` | `init, text, usage, result` | `is_error true`, `subtype success`, `api_error_status 404`, usage model = init model `not-a-real-model-xyz` (empty `modelUsage`), all token counts 0, cost 0 |

Each expected file also lists `stderr_events` (from the `.stderr` file; the "no stdin data" warning exists only because the spike did not close stdin; a correct run never shows it), a `summary` (tokens, worst rate status, denials) and `outcomes` (section 7 inputs and expected results).

## 4. The `claude` command line

`buildArgv(req)` returns the argv AFTER the executable (the executable is `cfg.claudeBin`). Order is fixed (the prompt comes first because `--allowedTools` and `--disallowedTools` are variadic and would swallow a later positional argument).

```
-p <prompt>
--model <req.model>
--output-format stream-json --verbose
--permission-mode dontAsk --permission-prompts none
[--append-system-prompt <req.system>]            only when req.system !== ''
--setting-sources user                            the account's own config folder (CLAUDE_CONFIG_DIR); never `project` (repository content is untrusted)
[--settings <req.policy.settingsPath>]           only when settingsPath !== ''
--disable-slash-commands --strict-mcp-config
--max-turns <req.limits.maxTurns>
[--allowedTools <each of req.policy.allowedTools as its own argv element>]       only when the list is non-empty
[--disallowedTools <each of req.policy.disallowedTools as its own argv element>] only when the list is non-empty
```
Rules.
1. `<prompt>` is `req.prompt`; if it starts with `-`, a single `\n` is prepended so the CLI cannot read it as a flag.
2. The model alias is passed through unchanged (`sonnet`, `haiku`, `opus`). The engine has already rejected aliases in `setting.disallowed_models`.
3. The allow and deny lists are exactly what `PolicyOps.generatePolicy(contract, 'strict', runId, taskId, role)` returned (`Policy`) for the role; the adapter never edits them. The adapter never adds `--dangerously-skip-permissions`, `--bare`, `--plugin-dir`, `--mcp-config`, `--add-dir` or `--resume`.
4. `--output-format stream-json` requires `--verbose`; both are always present.
5. Roles do not change the flag set. They change only: `model`, `system`, `limits.maxTurns`, the policy lists, `workdir` and the result file the engine reads afterwards (section 7). Role table:

| Role | `limits.maxTurns` / `timeoutMs` (config) | Policy | workdir | Output the engine reads |
| --- | --- | --- | --- | --- |
| `planner` (also plan reviewer and reviser) | `roles.planner` 40 / 900 s | read-only tools, no Bash writes | planner worktree (read-only checkout) | last fenced `json` block of `summary.final_text` |
| `builder` | `roles.builder` 60 / 1200 s | scope-limited Edit/Write, contract commands, no git writes | task worktree | `.orch/out/result.json` |
| `qa` | `roles.qa` 40 / 900 s | read, new test files only, contract commands | task worktree | `.orch/out/verdict.json` |

`fixtures/claude/argv.golden.json` holds three exact cases (builder, qa, planner with a dash prompt and empty system); `validate-adapter.mjs` rebuilds them.

### Environment
`buildEnv(req, cfg)` returns the COMPLETE child environment (nothing is inherited):
`PATH=cfg.path`, `HOME=cfg.home`, `CLAUDE_CONFIG_DIR=req.accountConfigDir`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_SYSTEM=/dev/null`, `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS=/usr/bin/false`, `NO_COLOR=1`, then (only when `req.gitIdentity` is not null) `GIT_AUTHOR_NAME`, `GIT_COMMITTER_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_EMAIL`, then the keys of `req.env`. This is the session environment; exit checks and the fast test use core `buildAgentEnv` (git-spec.md section 2). A key of `req.env` that does not match `^(ORCH_[A-Z0-9_]+|TZ|LANG|LC_ALL)$` makes `run()` fail with `spawn_error` code `bad_env` (so `GH_TOKEN`, `GITHUB_TOKEN`, `ANTHROPIC_API_KEY` can never be passed). There is no `GH_TOKEN`/`GITHUB_TOKEN` in the child environment.

## 5. Spawn rules

1. Validate: env keys (above), `Buffer.byteLength(prompt) + Buffer.byteLength(system) <= PROMPT_MAX_BYTES`. On failure emit `spawn_error`, resolve `finished` with `spawn_failed: true`, `pid: null`.
2. `spawn(cfg.claudeBin, argv, { cwd: req.workdir, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })`. `stdin` is ignored (the spike showed a 3 s stall and a warning otherwise). `detached: true` makes the child a process group leader (`pgid === pid`); the adapter never calls `unref()`.
3. If `spawn` throws or the child emits `error` before `pid` is set: emit `spawn_error` (`code` = error code), `spawn_failed: true`.
4. `run.pid` is the child pid, set before `run()` returns.
5. Deadline: `deadline_mono = clock.mono() + limits.timeoutMs` at spawn. A `deps.every(TIMEOUT_POLL_MS, ...)` poll compares `clock.mono() >= deadline_mono`; on expiry it calls `cancel(run, 'timeout')` once. `clock.mono()` does not advance while the machine sleeps (monotonic active time). The engine additionally extends deadlines after a tick gap (engine-spec.md section 14) through `setDeadlineMono(getDeadlineMono() + gap_ms)`.
6. `cancel(run, reason)`: if already finished or already cancelling, return the same promise. Otherwise store `cancel_reason = reason` (first wins), `process.kill(-pid, 'SIGTERM')` (negative pid: the whole group; `ESRCH` ignored), and start a timer of `killGraceMs`; when it fires and the child has not closed, `process.kill(-pid, 'SIGKILL')`. The returned promise resolves after `finished` settles.
7. Completion is the child `close` event (all stdio drained), never `exit`. On `close`: flush the partial stdout line, stop the poll and timers, then ALWAYS `process.kill(-pid, 'SIGKILL')` once (`ESRCH` ignored) to remove orphaned grandchildren, compute `RunFinish`.
8. `exit_code` is the `close` code (null if killed by a signal); `signal` the close signal.

## 6. Stdout framing, capture and stderr

1. Decode with one `TextDecoder('utf-8')` per stream used with `{ stream: true }` (multi-byte characters can straddle chunks). Maintain `pending` (string). For each chunk: `pending += decoded`; split on `\n`; keep the last element as the new `pending`; every complete line is processed. A trailing `\r` is removed.
2. A line that is blank is skipped. If `pending` grows beyond `LINE_MAX_BYTES` without a newline, discard it, set a drop-until-newline flag, and count one `oversize_lines`. A complete line longer than `LINE_MAX_BYTES` is dropped and counted.
3. At `close`, a non-empty `pending` is processed as a final line (a partial last line is parsed; if it is not valid JSON it counts as a parse error).
4. Each line is `JSON.parse`d; failure increments `parse_errors` and emits a `stderr` event `[stdout non-json] <line>` (cut at `STDERR_LINE_MAX`). Never throw.
5. Raw capture: every complete stdout line (with its `\n`) is appended to `req.rawLogPath` through `deps.fs.appendFile`, until the total reaches `RAW_CAP_BYTES` (8 MiB). The first line that would exceed it is not written; instead the line `{"type":"orch_marker","truncated":true,"limit_bytes":8388608}\n` is appended once, `raw_truncated` is set, and capture stops. Parsing and event emission CONTINUE after the cap (so the final `result` line is never lost). Write errors are logged and capture stops; they never fail the session.
6. Stderr: decode as above, keep the last `STDERR_TAIL_BYTES` bytes in `stderr_tail`, emit one `stderr` event per complete non-blank line (first `STDERR_EVENT_MAX` lines only). Stderr never changes the outcome except through section 7 rule 5 (provider error text) and probe.

## 7. Outcome classification

`SessionOutcome` values and the session exit reasons are in `enums.ts`. The classification is a pure function; the engine reads the output file and calls it when `RunFinish` arrives.

```ts
export interface FileState { state: 'valid' | 'missing' | 'invalid'; result_status: ResultStatus | null; verdict: VerdictValue | null }
export interface ClassifyInput {
  role: Role; now: EpochMs;
  spawn_failed: boolean; cancel_reason: CancelReason | null; exit_code: number | null; signal: string | null;
  summary: StreamSummary;
  limit_message: { resets_at: EpochMs | null } | null;   // engine: when result.is_error, {resets_at: UsageOps.computeLimitUntil(UsageOps.parseLimitMessage(result_text), now)}, else null
  file: FileState;
}
export interface ClassifyResult {
  outcome: SessionOutcome; exit_reason: SessionExitReason;
  result_status: ResultStatus | null;      // set only for outcome done and role builder
  verdict: VerdictValue | null;            // set only for outcome done and role qa
  limit: { resets_at: EpochMs } | null;    // set only for outcome limit_hit
  rule: string;                            // 'R0a'..'R7', for logs
}
export function classifyOutcome(input: ClassifyInput): ClassifyResult;
```

`FileState` meaning. builder: `.orch/out/result.json` parsed and valid against `schemas/result.schema.json` -> `valid` with `result_status = status`; file absent -> `missing`; unparsable or schema-invalid -> `invalid`. qa: `.orch/out/verdict.json` against `schemas/verdict.schema.json` -> `valid` with `verdict`. planner: `valid` when the last fenced `json` block of `summary.final_text` parses and passes the schema the engine expects for that planner-role kind (plan schema for planner and reviser, `{gaps, ok}` for the reviewer); statuses are null. The engine deletes both out files before every spawn, so a stale file can never be read.

Rules, evaluated in order; the first that matches decides. R0 rules are checked before the table of `transitions.json outcome_classification` (they are the process-level facts); R1 to R7 are that table, with one refinement in R3 (see `fix-requests.md`).

| Rule | When | outcome | exit_reason |
| --- | --- | --- | --- |
| R0a | `spawn_failed` | `crashed` | `spawn_failed` |
| R0b | `cancel_reason === 'timeout'` | `crashed` | `timeout` |
| R0c | `cancel_reason` is `cancel`, `skip` or `run_cancel` | `crashed` | `killed_cancel`, `killed_skip`, `killed_run_cancel` (the engine ignores the outcome) |
| R0d | `cancel_reason` is `shutdown` or `reap` | `crashed` | `reaped` |
| R1 | `summary.worst_rate_status === 'rejected'`, OR (`summary.result.is_error` AND `limit_message !== null`) | `limit_hit` | `signal` if `signal !== null` else `exited` |
| R2 | `summary.denials.length > 0` AND NOT a valid done file (builder: valid and `result_status === 'done'`; qa: valid; planner: valid) | `permission_blocked` | as R1 |
| R3 | NOT valid file AND (`signal !== null` OR (`exit_code !== 0` AND `summary.result === null`)) | `crashed` | as R1 |
| R4 | `summary.result.subtype === 'error_max_turns'` | `incomplete` | as R1 |
| R5 | `summary.result.is_error === true` | `failed` | as R1 |
| R6 | file is not `valid` | `incomplete` | as R1 |
| R7 | otherwise (valid file) | `done`; `result_status`/`verdict` from the file as above | as R1 |

Limit reset time (`limit.resets_at`, epoch ms), first available: `limit_message.resets_at`; `summary.rejected_resets_at`; `summary.latest_rate.five_hour.resets_at`; `now + 18000000` (5 hours).

Why R3 differs from the sentence in `transitions.json`: "exited non-zero and no valid result file" would classify a bad model (exit code probably 1, a `result` line exists) as `crashed`, but the table itself says `failed` for it. R3 therefore requires that no `result` line arrived when only the exit code is non-zero. An error result with exit code 0 or 1 behaves identically.

Worked outcomes from the recordings (`expected.json` files contain these): `ok` with a valid done file -> `done/exited/done`; `ok` with a missing file -> `incomplete` (R6); `permission-denied` with no file -> `permission_blocked` (R2), with a valid done file -> `done` (R7); `max-turns` exit 0 or 1 -> `incomplete` (R4); `bad-model` exit 0 or 1 -> `failed` (R5).

### Tokens and cost
`tokens_in = input_tokens + cache_creation_tokens + cache_read_tokens`, `tokens_out = output_tokens`, taken from the `usage` event (the top-level `usage` of the `result` line). If the session ended without a `result` line (killed), the fallback sums the last `message.usage` per distinct assistant `message.id` (`input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`) and `cost_usd` is null. The engine stores `tokens_in`, `tokens_out`, `model_used = usage.model ?? init.model`, `provider_session_id` on the session row.

## 8. Fake adapter and scenarios

`createFakeAdapter` implements `AgentAdapter` with `provider: 'fake'`. `run()` loads `<scenariosDir>/<name>.jsonl` where `name = req.env.ORCH_FAKE_SCENARIO ?? 'success'`; an unknown name gives `spawn_error` code `no_scenario`. It then interprets the steps in order, asynchronously, using `deps.sleep` and `deps.clock`. It spawns no process. `pid` is the integer `1000000 + n` (n = a per-adapter counter starting at 1), which the engine records in `session.pid`; the engine never signals a pid itself (only `adapter.cancel` does), and startup reconcile treats a pid with no matching `claude` command line as dead, so fake pids are always reaped.

Scenario file: JSON Lines, one step per line, schema `schemas/fake-step.schema.json`.

| `op` | Fields | Behavior |
| --- | --- | --- |
| `emit` | `event: SessionEvent` | pass `event` to `onEvent` and fold it into the summary exactly like a real event (`result.result_text` becomes `final_text`) |
| `write_file` | `path` (relative to `req.workdir`, no leading `/`, no `..`), `content` (object or array: written as `JSON.stringify(content, null, 2)`; string: written raw) | `deps.fs.writeFile` after creating parent directories |
| `sleep` | `ms >= 1` | `await deps.sleep(ms)`; before and after, if `clock.mono() >= deadline` the run is cancelled with `timeout` (steps stop) |
| `exit` | `code` (integer or null), optional `signal` | ends the run with that `exit_code` and `signal`; must be the last step; a scenario without `exit` ends with code 0 |

Strings inside steps may contain `${SESSION_ID}`, `${TASK_ID}`, `${RUN_ID}`, replaced from the request. Cancellation (`cancel()` or timeout) stops interpreting at the next step boundary and finishes with `exit_code: null`, `signal: 'SIGTERM'`, `cancel_reason` set. `RunFinish` is computed exactly as for Claude (same summary and classification code), `raw_truncated: false`.

Scenarios in `foundation/fake-scenarios/` and expected adapter-level outcomes (`fake-scenarios/expected.json`; request: role builder, `maxTurns 20`, `timeoutMs 60000`, `now = 1800000000000`, `limit_message = null`):

| Scenario | What it does | File state | Expected outcome | Engine event chain |
| --- | --- | --- | --- | --- |
| `success` | writes `src/hello.ts` and a done result | valid | `done`, `exited`, `result_status done` | `build_done`, `checks_pass`, `qa_pass`, `merge_ok` |
| `quality_failure` | writes `src/ok.ts` and edits `package.json` (a protected file), result done | valid | `done`, `exited`, `done` | `build_done`, `checks_fail` (protected check) |
| `crash` | stderr line then killed by `SIGSEGV`, no result line | missing | `crashed`, `signal` | `build_crashed` |
| `timeout` | `sleep 120000` with `timeoutMs 60000` | missing | `crashed`, `timeout` | `build_crashed` |
| `limit_hit_reset` | `rate_limit` rejected (five_hour resets `1800003600000`), error result, exit 1 | missing | `limit_hit`, `exited`, `limit.resets_at 1800003600000` | `build_limit` |
| `permission_denied` | Bash denied, model explains, exit 0 | missing | `permission_blocked`, `exited` | `build_permission_blocked` |
| `invalid_result` | result file `{"status":"finished"}`, exit 0 | invalid | `incomplete`, `exited` | `build_incomplete` (format retry) |
| `needs_input` | valid result with `status needs_input` and one open question | valid | `done`, `exited`, `result_status needs_input` | `result_needs_input` |

## 9. Probe

`probe({accountConfigDir, model = 'haiku'})`:
1. Run `<claudeBin> --version` with the section 4 environment (`CLAUDE_CONFIG_DIR` = the account dir), no shell, timeout 10 s. `ENOENT` or `EACCES` -> `{ok:false, code:'not_installed'}`. Version = first match of `\d+\.\d+\.\d+` in stdout, else `error`.
2. Run one session with `RunRequest`: `role 'planner'`, `prompt 'Reply with the single word OK.'`, `system ''`, `limits {maxTurns: 1, timeoutMs: 60000}`, `policy {allowedTools: [], disallowedTools: [], settingsPath: ''}`, `gitIdentity null, `workdir cfg.scratchDir`, `rawLogPath ''` (capture disabled when empty).
3. `ok` when a `result` event arrived with `is_error false` and non-blank `result_text`: `{ok:true, version, model: init.model, rate: summary.latest_rate}`.
4. Timeout -> `code 'timeout'`. `is_error true` with `api_error_status === 401` or result/stderr text matching `/not logged in|log in|login|authenticat|credential|unauthori[sz]ed|api key/i` -> `not_logged_in`. Anything else -> `error` with the first 200 characters of the result text or stderr tail.
The engine applies `rate` to the account (engine-spec.md section 11) when `ok`.

## 10. Result file schema

`schemas/result.schema.json` (matches `ResultFile` in `types.ts`; path `.orch/out/result.json`, NOT `.orch/result.json`): all six fields required, no extra keys; `status` in `done|blocked|needs_input`; `summary` non-empty; arrays of strings; `needs_input` requires at least one `open_questions` entry. It is looser than the prompt budgets on purpose: overlong items are truncated by the orchestrator, never failed. Examples: `schemas/examples/result-valid-1..3.json`, `result-invalid-1..4.json` (bad enum, missing summary, `needs_input` without a question, wrong type plus extra key). `schemas/verdict.schema.json` (QA, `.orch/out/verdict.json`) has two valid and two invalid examples.

## 11. Test obligations for the implementing cards

1. `buildArgv`/`buildEnv` against `fixtures/claude/argv.golden.json` (exact arrays).
2. `normalizeLine` over each `fixtures/claude/<name>.stream.jsonl` equals `<name>.expected.json` `events`; `tokenSummary` equals `summary.tokens`.
3. `classifyOutcome` for every `outcomes` entry of the four expected files and the eight fake scenarios.
4. Framing: a stream split at every byte offset yields the same events; a final line without `\n` is parsed; a 2 MiB line is dropped and counted; 9 MiB of lines yields exactly one `orch_marker` and the `result` event still arrives.
5. Process tests with a tiny node script standing in for `claude`: stdin is not a pipe (`process.stdin` ends immediately); a script that ignores SIGTERM is killed at `killGraceMs`; a grandchild is killed with the group; a script that sleeps past `timeoutMs` ends with `cancel_reason 'timeout'`; `setDeadlineMono(+gap)` delays that kill.
