# Engine spec (`packages/engine/`)

Binding for the tick loop, reconcile, session manager, merge queue, controls and run completion. Inputs that are binding and not repeated here: `transitions.json` (every state, event, guard, increment, effect), `scheduler-spec.md` (pure scheduler functions), `adapter-spec.md` (adapter port, events, outcome classification), `schema.sql`, `types.ts`, `enums.ts`, `config.defaults.json`, `prompt-spec.md` (prompt variables), `events.schema.json` (event payloads), `00-v1-decisions.md` sections B, C, E.

Files (one exported function per file, name = file name in kebab-case, 300-line cap): `tick.ts`, `reconcile.ts`, `shutdown.ts`, `apply-task-event.ts`, `apply-run-event.ts`, `apply-session-event.ts`, `select-transition.ts` and `eval-guard.ts` (in `core`), `effects/<effect>.ts`, `begin-session.ts`, `launch-session.ts`, `process-ended.ts`, `run-checks-job.ts`, `run-merge-job.ts`, `run-final-check-job.ts`, `plan-stage.ts`, `controls/*.ts`, `engine.ts` (`createEngine`).

## 1. Constants

| Name | Value |
| --- | --- |
| `EVENT_BATCH_MS` | `250` (session event flush interval) |
| `FAILURE_TAIL_CHARS` | `4000` (cap of `task.last_failure` text built from outputs) |
| `FINAL_CHECK_TIMEOUT_S` | `config.exit_check.final_timeout_s` (default 1800) |
| `PR_RETRY_DELAYS_MS` | `[30000, 120000, 600000, 600000, 600000]` (5 attempts) |
| `MERGE_ERROR_RETRY_MS` | `10000` |
| `SHUTDOWN_WAIT_MS` | `20000` |
| `REAP_WAIT_MS` | `10000` |
| `CHECKS_COMMIT_RETRIES` | `3` |
| `QA_TEST_GLOBS` | exported by `ports.ts` (single definition) |

Caps come from `config.caps` (3, 3, 2, 1, 2, 3), tick and thresholds from `config.scheduler`.

## 2. Ports injected into the engine

Engine code never touches `Date`, `Math.random`, `fs` or `child_process` directly except where section 16 says so (`process.kill`, `ps`). Everything else is injected.

All port signatures (`EngineDeps`, `Db`, `Reads`, `Tx`, `GitOps`, `ExitOps`, `PolicyOps`, `MemoryOps`, `UsageOps`, `PromptOps`, `AgentAdapter`, `OrchPaths`, `Logger`, `EngineApi`) are defined ONLY in `foundation/ports.ts` (`core/src/ports.ts`); `CheckResultInput` replaces the former `CheckOutcome`. This file uses them as declared there. Paths come from `deps.paths` (`OrchPaths`, git-spec.md section 0 and 1). Planner and reviewer policies are `settingsFile(runId, 'plan')`; the engine writes a policy with `writePolicyFile(fs, policy)` and never builds a settings path itself.

Behavior contracts of the ports that the engine relies on (signatures: ports.ts):
- `GitOps.mergeTask(runId, taskBranch, fastTest)` is crash-idempotent through `runs/<runId>/merge-journal.json` (git-spec.md section 6), has no abort signal and runs at most one fast test (600 s). `abort_merge` and `reset_to_pre` of `transitions.json` are already done inside `mergeTask`; the engine effects are markers. A run cancel does not interrupt a merge: the job finishes, its `merge_ok` is refused by compare-and-set and the merge commit stays on the (kept) run branch.
- `GitOps.finalCommit` completes an in-progress merge (`MERGE_HEAD`) with `git add -A` and `git commit` (merge-conflict build attempt, `prompt-spec.md` section 6 rule 6); the policy allows exactly the one `git merge orch/<runId>/run` command for that session.
- `.orch/` and `.claude/` are excluded through `$GIT_COMMON_DIR/info/exclude` by `ensureBare`.
- `MemoryOps.readSlice` returns lines only; `renderPrompt` adds the "untrusted" label.
- `ExitOps.runContract(taskId, contract)` runs every check (no stop at the first failure) and returns one `CheckResultInput` per check; `ExitOps.classifyQa(verdict, builderProfileId, qaProfileId)` returns `{outcome, reasons}`; the findings stored come from the verdict file.
- Neither `runContract` nor `mergeTask` accepts an abort signal. Cancel and shutdown never kill them: a job whose task or run changed meanwhile has its result refused by compare-and-set (`cas`) and dropped.
- Time limit values `config.exit_check.final_timeout_s` (1800) is used for `FINAL_CHECK_TIMEOUT_S`.

## 3. Process model and concurrency

1. One Node process, one event loop, one SQLite connection. Every database write is a synchronous `db.tx` call; nothing awaits inside a transaction. Two code paths can therefore never interleave inside a transaction.
2. The only awaits are git, filesystem, process and provider calls. A path that reads state, awaits, and then writes MUST write through `applyTaskEvent`/`applyRunEvent`/`applySessionEvent` with `expected_from` set to the state it observed; the transaction compares and refuses (compare-and-set, section 4).
3. In-memory registries (lost on restart, rebuilt by reconcile): `live: Map<SessionId, LiveSession>` (`{run: AgentRun, adapter, taskId, runId, role, buffer: SessionEvent[], flushTimer, startedMono}`), `jobs: Map<string, Promise<void>>` with keys `checks:<taskId>`, `merge:<runId>`, `final:<runId>`, `cancelling: Set<RunId>`, `shuttingDown: boolean`, `lastTickMs: EpochMs | null`, `commitRetries: Map<TaskId, number>`, `prRetries: Map<RunId, {n: number; next_mono: number}>`.
4. Jobs (`run-checks-job`, `run-merge-job`, `run-final-check-job`) and session launches are fire-and-forget async functions started by the tick (or by `kick`); each catches every error, logs it, writes an `error` event (`scope` = job key) and never rejects. A job finishes by calling an `apply*Event` function, never by writing rows directly.
5. `kick()` schedules one immediate tick via `timers.setTimeout(tick, 0)` unless a tick is running or already scheduled. Callers: finished sessions, finished jobs, controls.
6. Tick scheduling: after a tick finishes, the next is scheduled `config.scheduler.tick_interval_ms` (1000) later. Ticks never overlap.

## 4. Transactions, compare-and-set and events

Rules (every function in this spec obeys them).
- **T1** A state change is ONE transaction that contains: the compare-and-set update of the state column, the counter increments, every DB-only effect, and exactly one `*.state_changed` event row (`task.state_changed`, `run.state_changed`, `session.state_changed`). Nothing else may change a `state` column.
- **T2** Effects that touch git, files or processes are never inside a transaction. They run after commit (POST), or before it (PRE, when the transition must not happen if the effect fails). Every POST effect is idempotent and re-derivable from the database so reconcile can redo it.
- **T3** compare-and-set: the caller names the state it observed (`expected_from`). The transaction re-reads the row; if the state differs it returns `{applied:false, reason:'cas'}` and nothing changed, and the caller drops its POST effects. SQL-level CAS (`UPDATE ... WHERE id = ? AND state = ?`, one row changed) is the final guard; a zero-row update throws `CasFailure`, which rolls the whole transaction back and is reported as `cas`.
- **T4** Plain field updates that are not transitions (`wait_reason`/`wait_until` by the tick, account usage fields, `session.tokens_*`) use `updateTask`/`updateAccount`/`updateSession` with the unchanged state as expected, and write their own event (`task.wait_changed`, `usage.updated`) in the same transaction.
- **T5** Events are never deleted or updated. Broadcast happens only through `afterCommit`.
- **T6** Timestamps: `clock.now()` read once per transaction and used for every `updated_at`, `ts`, `ended_at` inside it.

```ts
export type ApplyResult =
  | { applied: true; from: string; to: string; post: Array<() => Promise<void>> }
  | { applied: false; reason: 'cas' | 'no_transition' | 'missing' };
export interface EffectParams {          // everything an effect may need; callers fill only what the event needs
  session_id?: SessionId; profile_id?: ProfileId; failure_text?: string; findings?: FindingInput[]; verdict_summary?: string;
  checks?: CheckResultInput[]; denials?: Array<{ tool_name: string; tool_use_id: string }>; question?: string;
  limit?: { resets_at: EpochMs; account_id: AccountId }; merged_sha?: string; format_cause?: string;
  plan_valid?: boolean; can_dispatch?: boolean; notes?: string[]; fix_failure_text?: string; plan_body?: PlanBody;
}
export function applyTaskEvent(deps: EngineDeps, taskId: TaskId, event: string, o: { expected_from: TaskState; params?: EffectParams }): ApplyResult;
export function applyRunEvent(deps: EngineDeps, runId: RunId, event: string, o: { expected_from: RunState; params?: EffectParams }): ApplyResult;
export function applySessionEvent(deps: EngineDeps, sessionId: SessionId, event: string, o: { expected_from: SessionState; params?: EffectParams & { exit_code?: number | null; classification?: ClassifyResult; finish?: RunFinish } }): ApplyResult;
```
These three are synchronous; the caller awaits the returned `post` closures after the call. Nested application (an effect that fires another event, for example `cancel_all_tasks`) runs inside the same transaction by calling the same function with the open `Tx` (each of the three accepts `deps` whose `db.tx` re-enters: implement with an internal `applyIn(t: Tx, ...)` and the public function wraps it in `db.tx`).

Pseudo-code of `applyTaskEvent` (the run and session versions differ only in the machine, the facts and the event kind):

```
function applyTaskEvent(deps, taskId, event, o):
  r = deps.db.tx(t =>
    task = t.getTask(taskId);            if !task: return {applied:false, reason:'missing'}
    if task.state != o.expected_from:    return {applied:false, reason:'cas'}
    run = t.getRun(task.run_id)
    facts = buildGuardFacts(t, task, run, o.params)
    tr = selectTransition(transitions.machines.task, task.state, event, facts, config.caps)   // first transition for (from,event) whose guard holds
    if tr == null:                       return {applied:false, reason:'no_transition'}
    now = deps.clock.now()
    patch = { state: tr.to, updated_at: now }
    for c in tr.increments: patch[c] = task[c] + 1
    ctx = { t, deps, task, run, patch, params: o.params ?? {}, now, post: [] }
    for e in tr.effects:                 runEffect(e, ctx)           // section 5: DB effects edit patch/rows now, POST effects push closures
    if !t.updateTask(task.id, task.state, patch): throw new CasFailure()
    t.insertEvent({ run_id: task.run_id, task_id: task.id, session_id: null, ts: now, kind: 'task.state_changed',
                    payload: { from: task.state, to: tr.to, event, attempt: patch.attempt ?? task.attempt, infra_attempt: ..., conflict_rounds: ..., format_retries: ... } })
    return { applied:true, from: task.state, to: tr.to, post: ctx.post }
  ) catch CasFailure -> {applied:false, reason:'cas'}
  if r.applied: for p of r.post: await p()      // POST effects, each wrapped in try/catch that logs and writes an `error` event
  log 'task.transition' ...
  return r
```
`session.state_changed` events carry `task_id` of the session and `session_id`; `task.state_changed` events carry `session_id: null`.

### 4.1 `selectTransition` and `evalGuard` (in `core`, pure)

```ts
export interface GuardFacts {
  attempt: number; infra_attempt: number; conflict_rounds: number; format_retries: number; fix_rounds: number;
  deps_satisfied: boolean; can_dispatch: boolean; plan_valid: boolean; planner_sessions: number;
  pause_on_limit: boolean; has_merged_task: boolean; pause_reason: RunPauseReason | null;
}
export interface Caps { quality_attempts: number; infra_attempts: number; conflict_rounds: number; format_retries: number; fix_rounds: number; planner_attempts: number }
export function evalGuard(guard: string | null, f: GuardFacts, caps: Caps): boolean;
export function selectTransition(machine: Machine, from: string, event: string, f: GuardFacts, caps: Caps): Transition | null;
```
`selectTransition` scans `machine.transitions` in file order, keeps entries with `from` and `event` equal, returns the first whose `evalGuard` is true, else `null`. `evalGuard(null) = true`; an unknown guard name throws. Exact guards (names from `transitions.json`):

| Guard | Formula |
| --- | --- |
| `deps_satisfied` | `f.deps_satisfied` |
| `can_dispatch` | `f.can_dispatch` |
| `quality_attempts_left` | `f.attempt + 1 < caps.quality_attempts` |
| `infra_attempts_left` | `f.infra_attempt + 1 < caps.infra_attempts` |
| `conflict_rounds_left` | `f.conflict_rounds < caps.conflict_rounds` |
| `format_retry_available` | `f.format_retries < caps.format_retries` |
| `plan_valid` | `f.plan_valid` |
| `plan_attempts_left` | `f.planner_sessions < caps.planner_attempts` |
| `pause_on_limit_enabled` | `f.pause_on_limit` |
| `has_merged_task` | `f.has_merged_task` |
| `paused_for_final_check` | `f.pause_reason === 'final_check_failed'` |
| `fix_rounds_left` | `f.fix_rounds < caps.fix_rounds` |

`buildGuardFacts` computes: counters from the row; `deps_satisfied` = every `task_dep` target has state `merged` or `skipped`; `can_dispatch` = `params.can_dispatch ?? false` (the tick has already checked run state, budget, `wait_until`, `pickProfile`); `plan_valid` = `params.plan_valid ?? false`; `planner_sessions` = count of the run's sessions with role `planner` (every row, any state, including the one that just ended); `pause_on_limit` = `settings.pause_run_on_limit`; `has_merged_task` = some task of the run is `merged`; `pause_reason`/`fix_rounds` from the run.

## 5. Effects: every effect, its phase and its function

Phases: **TX** = inside the transition transaction; **PRE** = awaited before the transaction, failure aborts the transition (nothing is changed); **POST** = after commit, idempotent. "Param" names are `EffectParams` fields. Effects with a `:` suffix take that suffix as parameter (`set_needs_reason:attempts_exhausted`).

| Effect (as in `transitions.json`) | Phase | Function | Exact behavior |
| --- | --- | --- | --- |
| `clear_wait_reason` | TX | `clearWaitReason` | patch `wait_reason = null`, `wait_until = null`; when the old value was not null write `task.wait_changed` `{wait_reason:null, wait_until:null}` |
| `set_wait_reason` | TX | `setWaitReason` | patch `wait_reason = <suffix>`; `wait_until = params.limit.resets_at` for `limit`, else null; write `task.wait_changed` |
| `clear_needs_reason` | TX | `clearNeedsReason` | patch `needs_reason = null` |
| `set_needs_reason` | TX | `setNeedsReason` | patch `needs_reason = <suffix>` and `last_failure` = the one-line message of section 5.1 |
| `create_worktree` | POST | `ensureTaskWorktree` | `git.addWorktree(taskId, 'orch/<runId>/t<n>', 'orch/<runId>/run')`; `base_sha` = `git.resolveRef(runId, 'orch/<runId>/run')` read before the call; then one small tx sets `task.branch` and, when null, `task.base_sha`. Also called by `launchSession` before spawn (section 8) |
| `insert_session_builder` | TX | `insertSessionRow` | insert `session` `{id: generateId('s_',8,rng), run_id, task_id, profile_id: params.profile_id, role:'builder', state:'starting', attempt: task.attempt, started_at: now, tokens 0}` and a `session.state_changed` `{from:null,to:'starting',outcome:null,exit_reason:null}`. The QA dispatch uses the same function with role `qa` (no task transition) |
| `insert_session_planner` | TX | `noopPlannerMarker` | no database change. Planner-role sessions are created by tick step 4 (section 7); the effect only documents that a new planner session is due |
| `close_session` | TX | `settleSession` | nested `applyIn(t, 'session', params.session_id, 'settle', expected 'ended')` (session `ended` to `closed`, one `session.state_changed`) |
| `orchestrator_commit` | POST | `commitTaskWork` | first step of the checks job (section 9): `git.finalCommit(taskId, 't<n>: <title>', contract.allow_empty)` (identity comes from the settings inside the git package) |
| `append_memory_notes` | POST | `appendSessionNotes` | `memory.appendNotes(runId, sessionId, notes, taskId)` with `notes` = `notes_for_memory` of the session's valid result file (builder) or none (qa); one `memory.note_added` event per appended note is written by `appendNotes` callers: the engine writes them with `seq` = running count after the call |
| `run_exit_check` | POST | `kick` | no work here: the checks job is started by tick step 7 for every task in state `checking` without a job (section 9). The effect only calls `kick()` |
| `record_check_results` | TX | `recordCheckResults` | insert one `check_result` row per `params.checks` entry (attempt = `task.attempt`, `session_id` = latest builder session) and a `check.recorded` event each |
| `append_format_reminder` | TX | `appendFormatReminder` | patch `last_failure` per `params.format_cause` (section 5.2) |
| `attach_failure_output` | TX | `attachFailureOutput` | patch `last_failure = tail(params.failure_text, FAILURE_TAIL_CHARS)` |
| `attach_findings` | TX | `attachFindings` | patch `last_failure` = `QA review failed. Fix these findings:` then one line per finding `- [<severity>] <file>:<line> <reason>` (file/line omitted when null), cut to `FAILURE_TAIL_CHARS` |
| `record_findings` | TX | `recordFindings` | insert one `finding` row per `params.findings` entry (session = `params.session_id`), a `finding.recorded` event each, and one `qa.verdict` event `{verdict, summary: params.verdict_summary, finding_count, attempt: task.attempt}` (written for both pass and fail) |
| `checkpoint_commit` | POST | `checkpointTask` | `git.checkpointCommit(taskId)`; errors are logged, never fatal |
| `record_limit_reset` | TX | `recordLimitReset` | `updateAccount(params.limit.account_id, {limit_until: max(existing, resets_at)})`, patch `wait_until = resets_at`, write `limit.hit` `{account_id, resets_at}` (run and task ids filled) |
| `pause_run_if_setting` | TX | `pauseRunIfSetting` | when `settings.pause_run_on_limit`: nested `applyIn(t,'run', runId, 'limit_hit', expected 'running')` (the run guard `pause_on_limit_enabled` agrees); if the run is not `running` nothing happens |
| `record_denials` | TX | `recordDenials` | patch `last_failure = 'Permission denied for: ' + unique tool names joined by ', ' + '. Adjust the task or retry.'` |
| `record_question` | TX | `recordQuestion` | patch `last_failure = params.question` (`summary` plus `open_questions` joined by `\n`, cut to `FAILURE_TAIL_CHARS`) |
| `verify_ancestor` | PRE | `verifyMerged` | `git.isAncestor(taskBranch, 'orch/<runId>/run', runId)` must be true after `mergeTask` returned `merged`; false is treated as `merge_error`. On success the TX part patches `merged_sha = params.merged_sha` |
| `remove_worktree` | POST | `removeTaskWorktree` | `git.removeWorktree(taskId)`; idempotent |
| `delete_task_branch` | POST | `deleteTaskBranch` | `git.removeWorktree(taskId)` then `git.deleteTaskBranch(taskId)` (idempotent) |
| `reset_to_pre` | POST | `noopMergeCleanup` | already done inside `mergeTask` (contract in section 2); the engine only logs |
| `abort_merge` | POST | `abortMergeJob` | no-op marker (`mergeTask` cannot be aborted; an in-flight merge job finishes and its result is refused by compare-and-set) |
| `kill_session` | TX+POST | `killTaskSession` | for the task's live session (state `starting` or `running`): nested session event `kill_cancel` (for task event `cancel`), `kill_skip` (`skip`) or `kill_run_cancel` (`run_cancel`) in the same transaction; POST: `adapter.cancel(run, 'cancel'|'skip'|'run_cancel')` then `settle` |
| `reset_counters` | TX | `resetCounters` | patch `attempt = infra_attempt = conflict_rounds = format_retries = 0` |
| `save_plan` | TX | `savePlan` | uses `params.plan_body` (the validated PlanBody read from `<planDir>/candidate.json` by `dispatchPlannerSession`); insert `plan` `{id: '<runId>.v<n>', version: max+1, body, created_at: now, approved_at: null}` and `plan.saved` `{plan_id, version, task_count}` |
| `create_run_branch` | PRE | `ensureRunBranch` | `git.ensureBare(repo)`, `git.fetchBase(repo, base)` (gives `baseSha`), `git.createRunBranch(runId, baseSha)` (all idempotent), run by `approvePlan` before the transaction; a rejection aborts the approval with the git error |
| `create_tasks` | TX | `createTasks` | from the approved plan insert one `task` row per `PlanTask` (`id '<runId>.t<n>'`, `contract_json = JSON.stringify(contract)`, state `ready` when `deps` is empty else `blocked`, counters 0) and `task_dep` rows; patch the plan `approved_at`; write `plan.approved` `{plan_id, version, task_count, session_budget}` |
| `set_session_budget` | TX | `setSessionBudget` | patch run `session_budget = computeBudget(taskCount, settings.run_budget_base, settings.run_budget_per_task)`, `approved_at = now` |
| `set_fast_test` | TX | `setFastTest` | patch run `fast_test` = repo policy `test_argv`, else setting `fast_test`, else `detectTestCommand(...)` result (computed by `approvePlan` before the transaction and passed in `params`; failure aborts the approval with `no_test_command`) |
| `promote_ready_tasks` | TX | `promoteReadyTasks` | for each blocked task whose dependencies are satisfied, nested `applyIn(t,'task', id,'deps_met', expected 'blocked')`. After `create_tasks` this is normally a no-op |
| `set_pause_reason` | TX | `setPauseReason` | patch run `pause_reason = <suffix>` |
| `clear_pause_reason` | TX | `clearPauseReason` | patch run `pause_reason = null` |
| `bump_budget_if_budget_pause` | TX | `bumpBudget` | when run `pause_reason === 'budget'`: patch `session_budget = session_budget + config.budget.resume_extension` |
| `run_final_check` | POST | `kick` | no work here: tick step 7 starts the final-check job for runs in `finishing` without a job (section 15) |
| `create_fix_task` | TX | `createFixTask` | insert task `{n: max(n)+1, phase:'fix', title:'Fix failing final check (round <fix_rounds+1>)', description: tail(params.fix_failure_text), state:'ready', contract}` with the fix contract of section 15.3, no `task_dep` rows; patch run `session_budget += settings.run_budget_per_task` |
| `open_pull_request` | PRE | `openPullRequest` | run by `run-final-check-job` before it fires `final_check_pass` (section 15.2) |
| `set_finished_at` | TX | `setFinishedAt` | patch run `finished_at = now` |
| `cancel_all_tasks` | TX | `cancelAllTasks` | for every non-terminal task of the run, nested `applyIn(t,'task', id, 'run_cancel', expected = its state)` (this also fires `kill_session`, so every live session gets its `kill_run_cancel` event) |
| `kill_all_sessions` | TX+POST | `killAllSessions` | for every live session of the run: nested session event `kill_run_cancel`; POST `adapter.cancel(run,'run_cancel')` |
| `record_pid` | TX | `recordPid` | patch session `pid = <finish pid>` (a `starting` session becomes `running`) |
| `kill_process_group` | POST | `killProcessGroup` | `adapter.cancel(live.run, <reason>)` (SIGTERM, then SIGKILL after 10 s) |
| `set_outcome` | TX | `setOutcome` | patch session `outcome = <suffix>`, `ended_at = now` |
| `set_exit_reason` | TX | `setExitReason` | patch session `exit_reason = <suffix>` |
| `classify_outcome` | TX | `classifyOutcomeEffect` | uses `params.classification` (computed by `launchSession` with `classifyOutcome`, adapter-spec section 7, before the transaction): patch session `outcome`, `exit_reason`, `result_status`, `verdict`, `ended_at`, `tokens_in`, `tokens_out`, `model_used`, `provider_session_id`, `pid = null`; a `limit_hit` outcome also stores nothing else (the limit is applied by the task transition) |

Events fired by the engine (who calls what): `deps_met` (tick step 5), `dispatch_build` (tick step 6, builder), `build_done|build_incomplete|build_failed|build_crashed|build_limit|build_permission_blocked|result_blocked|result_needs_input` (processEnded for builder sessions, section 8.5), `checks_pass|checks_fail` (checks job), `qa_pass|qa_fail|qa_incomplete|qa_failed|qa_crashed|qa_limit|qa_permission_blocked` (processEnded for qa sessions), `merge_ok|merge_red|merge_conflict|merge_error` (merge job), `retry|skip|cancel` (controls), `run_cancel` (`cancel_all_tasks`). Session machine: `spawn_ok` (after spawn), `spawn_fail` (spawn failure), `process_exit` (adapter finished normally or by a foreign signal), `timeout` (finished with `cancel_reason timeout`), `reaped` (reconcile or shutdown), `kill_cancel|kill_skip|kill_run_cancel` (controls), `settle` (`close_session`). Run machine: `plan_ready|plan_failed` (planning phase), `approve|reject_plan|pause|resume|cancel` (controls), `budget_exhausted` (tick), `limit_hit` (`pause_run_if_setting`), `all_tasks_terminal` (tick step 9), `final_check_pass|final_check_fail` (final-check job), `fatal_error` (section 5.3).

### 5.1 `needs_you` messages (`last_failure`, one line, at most 300 characters)

| `needs_reason` | Message |
| --- | --- |
| `attempts_exhausted` | `Gave up after 3 quality failures. Last failure: <first line of the previous last_failure, at most 150 chars>` |
| `infra_exhausted` | `Infrastructure failed 3 times (last: <exit_reason or error>).` |
| `conflicts_exhausted` | `Merge conflicts persisted after 2 resolution rounds.` |
| `blocked` | `Blocked: <first 200 chars of the result summary>` |
| `needs_input` | `Needs input: <first open question, at most 200 chars>` |
| `permission_blocked` | `Permission denied for: <tool names>.` |

### 5.2 `format_cause` texts for `append_format_reminder` and incomplete builds

Builder `last_failure` for a free format retry or an attempt: invalid file: `Your result file was invalid: <first 3 validation errors joined by "; ">` (exactly the text `prompt-spec.md` expects); missing file: `You did not write .orch/out/result.json. Write it as your last step, exactly as the output contract says.`; `error_max_turns`: `You ran out of turns (limit <maxTurns>). Do less per step and write .orch/out/result.json before the limit.`. For `qa_incomplete`, the same causes with `.orch/out/verdict.json`.

### 5.3 `fatal_error`
The engine fires run `fatal_error` (expected = current state) in two cases: (1) `git.ensureBare` or `git.fetchBase` rejects with a `GitError` whose `kind` is `repo_not_found` or `auth` while approving or creating a planner worktree; (2) five `error` events with scope `tick:<runId>` in the last 600000 ms for the run. Effects: `kill_all_sessions`, `set_finished_at`, run `failed`.

## 6. Tick algorithm

`tick()` runs the steps in this order. Each step is wrapped in `try/catch`: an exception is logged (`tick.error`), written as an `error` event `{code:'tick_step', message, scope:'tick:<step>'}`, and the tick continues with the next step. A tick never throws.

```
async function tick():
  if shuttingDown: return
  now = clock.now()
  // 1. sleep gap (section 14)
  gap = extendDeadlines({ last_tick_ms: lastTickMs, now_ms: now, threshold_ms: config.scheduler.sleep_gap_threshold_ms,
                          deadlines: [...live.values()].map(l => ({ session_id: l.id, deadline_mono: l.run.getDeadlineMono() })) })
  if gap.extended: for d of gap.deadlines: live.get(d.session_id).run.setDeadlineMono(d.deadline_mono);
                   event tick.gap {gap_ms: gap.gap_ms, extended: true}; log tick.gap
  lastTickMs = now
  // 2. expire waits and auto-resume (section 11.4)
  expireLimitWaits(now)            // task.wait_reason 'limit' with wait_until <= now -> clear (task.wait_changed)
  autoResumeLimitPausedRuns(now)   // run paused with pause_reason 'limit' and no task with an unexpired limit wait -> applyRunEvent 'resume'
  // 3. settle ended sessions
  for s of db.read.listSessions({states:['ended']}): await processEnded(s.id)              // idempotent (section 8.5)
  // 4. planning runs (section 7); slots are computed once here and shared with step 6
  settings = db.read.getSettings(); slots = settings.global_max_parallel - (count of sessions in starting|running)
  for run of listRuns(['planning']) sorted by created_at: if slots > 0 and await dispatchPlannerSession(run): slots--
  // 5. promote
  input = readyInput(runs in 'running')                                                    // all their tasks, task_deps, live sessions, now
  r = readyTasks(input)
  for id of r.promote: applyTaskEvent(id, 'deps_met', {expected_from:'blocked'})
  // 6. dispatch (two-phase: beginSession is synchronous, launchSession is fire-and-forget)
  sched = db.read.listSessionsForScheduling()                       // mutable copy
  budgetBlocked = new Set<RunId>()
  for item of r.dispatch:
    if slots <= 0: break
    task = getTask(item.task_id); expected = item.role == 'builder' ? 'ready' : 'qa'
    if !task or task.state != expected or cancelling.has(task.run_id) or jobs/live conflict (qa: no live session): continue
    run = getRun(task.run_id)
    b = budgetCheck({ session_budget: run.session_budget, sessions: runSessions(run.id).filter(role in builder|qa) })   // section 12
    if !b.allowed: budgetBlocked.add(run.id); continue
    pick = pickProfile({ role: item.role, builder_profile_id: item.role=='qa' ? latestBuilderProfile(task.id) : null, profiles: listProfiles(),
                         accounts: listAccounts(), sessions: sched, disallowed_models: settings.disallowed_models,
                         park_threshold: settings.park_threshold, window_ms: config.scheduler.session_window_ms, now })
    if !pick.ok: setWait(task, pick.reason, pick.until); continue                         // plain update + task.wait_changed, only when changed
    h = beginSession(task, item.role, pick.profile_id)                                   // synchronous tx; returns null on cas
    if h: sched.push({profile_id: pick.profile_id, state:'running', started_at: now, exit_reason: null}); slots--; void launchSession(h)
  // 7. jobs
  for task of tasks(state 'checking') in runs with state in running|paused|finishing: if !jobs.has('checks:'+id) start runChecksJob(id)
  for run of runs 'running' (not paused, not cancelling) with a task in 'merging' and !jobs.has('merge:'+run.id): start runMergeJob(run.id)
  for run of runs 'finishing' and !jobs.has('final:'+run.id): start runFinalCheckJob(run.id)
  // 8. budget
  for run of runs 'running': b = budgetCheck(...); if !b.allowed and (exists task 'ready', or task 'qa' without live session):
       applyRunEvent(run.id, 'budget_exhausted', {expected_from:'running'}) and, in the same transaction, event budget.exhausted {session_budget, used}
  // 9. completion
  for run of runs 'running' (not cancelling): tasks = listTasks(run.id)
       if tasks.length > 0 and every task state in (merged, skipped, cancelled) and no live session of the run and no job keyed to the run:
            applyRunEvent(run.id, 'all_tasks_terminal', {expected_from:'running'})        // -> finishing (has_merged_task) or failed
  schedule next tick after tick_interval_ms
```
Notes.
- Step 3 runs before dispatch so freed profile slots and counters are visible. Step 5 runs before step 6 so a task promoted this tick is dispatched next tick (`readyTasks` rule).
- `setWait` writes only when `(wait_reason, wait_until)` changed; it is allowed only for tasks in `ready` or `qa` (schema `CHECK`).
- A run in `paused` still has its step 3 and step 7 (checks) processed; no step 6 dispatch and no merge job (section 13).
- `dispatchPlannerSession` returns true when it started a session (it then consumed one slot).

## 7. Planning phase (run state `planning`)

Planner-role sessions produce output as the last fenced `json` block of `summary.final_text` (`extractFencedJson(text)`: the last match of ```` /```json\s*\n([\s\S]*?)\n```/g ````, `JSON.parse`d; none or a parse error means file state `invalid`). Marker files in `planDir(runId)`: `candidate.json` (validated PlanBody), `review.json` (`{gaps: string[], ok: boolean, skipped?: true}`), `revised.flag` (empty), `kind-<sessionId>` (contains the prompt kind the session was started with).

`planStage(run)` (pure over the file listing and the latest plan) returns the next action for a `planning` run without an open (`starting|running|ended`) planner-role session:

| Condition (first match) | Action |
| --- | --- |
| `candidate.json` missing and a latest plan exists (user rejected it) | start `plan_revise` (vars `gaps` = `(none)`, `user_guidance` = `run.guidance` or `(none)`, `plan_json` = latest plan body) |
| `candidate.json` missing | start `planner` (`user_guidance` = `run.guidance` or `(none)`) |
| `candidate.json` present, `review.json` missing, `revised.flag` missing | start `plan_review` |
| `candidate.json` present, `revised.flag` missing, `review.json.gaps` non-empty | start `plan_revise` (`gaps` = the gaps, `user_guidance` = `(none)`) |
| otherwise | fire run `plan_ready` with `plan_body` = `candidate.json` (effect `save_plan`), then delete the marker files and set `run.guidance = null` |

`dispatchPlannerSession(run)`: compute `planStage`; for a start action call `pickProfile({role:'planner', ...})`; on `ok:false` do nothing (the run stays `planning`; the UI derives the reason from profiles); on ok: `beginSession` inserts the planner session (`task_id` null, `attempt` 0), writes `kind-<sessionId>`, `launchSession` runs it in the read-only planner worktree (`git.addPlanWorktree(runId, 'refs/remotes/origin/<base_branch>')` after `git.ensureBare` and `git.fetchBase`). Prompt variables: the rows of `prompt-spec.md` section 3 whose `used_by` contains the kind; sources as listed there (`repo_files`, `readme_excerpt`, `fast_test` via `detectTestCommand`/policy). `PolicyOps.generatePolicy(null, 'strict', runId, null, 'planner')`.

`processPlannerEnded(session)` by the kind in `kind-<sessionId>`:
- `planner` or `plan_revise`, outcome `done`, file valid against `plan.schema.json` AND semantic checks pass (`detectCycles` empty, `unknownDeps` empty, `overlapCheck` empty, task numbers unique and contiguous): write `candidate.json` (and `revised.flag` for `plan_revise`), set `run.guidance = null`, settle the session (`settle`), no run event. The next tick sees the new stage.
- `planner`, any other result: set `run.guidance` = `Your previous plan was invalid: <first 5 errors, or the outcome name>`; settle; fire run `plan_failed` (`expected_from 'planning'`). Guard `plan_attempts_left` (planner-role sessions < 3) keeps the run in `planning` (tick step 4 starts a new `planner`), otherwise the run becomes `failed`. A `limit_hit` also applies the account limit (section 11.1).
- `plan_revise`, any other result: keep the previous plan: when `candidate.json` is missing copy the latest plan body into it; write `revised.flag`; settle. No run event.
- `plan_review`, `done` with a valid `{gaps: string[], ok: boolean}` object: write `review.json`; any other result: write `{"gaps":[],"ok":true,"skipped":true}`. Settle. No run event.

Approval and rejection (called by the API through `EngineApi`, section 13; run events `approve` and `reject_plan`):
- `approvePlan(runId, planId)`: (1) load the plan (`approved_at` must be null and it must be the latest version); (2) compute `plan_valid` = schema valid, no cycles, no unknown deps, `overlapCheck` empty, at least one active profile on a connected account whose model is not disallowed for each of `builder` and `qa`, a QA-capable profile different from some builder-capable profile exists (independence), `fast_test` resolvable (`repo_policy.test_argv`, else setting `fast_test`, else `detectTestCommand` on the base branch), and a non-empty `run.ticket` when `repo_policy.require_ticket`; (3) when invalid return `{ok:false, code:'plan_invalid', errors}` without any change; (4) PRE `ensureRunBranch` (effect `create_run_branch`); (5) `applyRunEvent(runId, 'approve', {expected_from:'awaiting_approval', params:{plan_valid:true, ...}})`.
- `rejectPlan(runId, guidance)`: set `run.guidance` (when non-empty, in the same transaction as the event), delete `candidate.json`, `review.json`, `revised.flag`, then `applyRunEvent(runId,'reject_plan',{expected_from:'awaiting_approval'})`.

## 8. Session manager lifecycle

### 8.1 `beginSession` (synchronous, tick step 6 and 4)
One `db.tx`: for a builder: `applyIn(task 'dispatch_build', expected 'ready', params {can_dispatch:true, profile_id})` (effects `clear_wait_reason`, `create_worktree` (POST, deferred to launch), `insert_session_builder`); for QA: `insertSessionRow(role 'qa')` plus `clear_wait_reason`, with an unchanged task state (CAS on `qa`); for planner-role: `insertSessionRow(role 'planner', task_id null)`. Returns a handle `{session, task, run, profile, account}` or `null` when the CAS failed. The state `starting` row and its `session.state_changed` event are committed before any process exists, so a crash always leaves an observable row (reconcile R1/R2).

### 8.2 `launchSession(handle)` (asynchronous; steps in this order; any throw in steps 1 to 7 becomes step 11 with `spawn_fail`)
1. Worktree. Builder and QA: `ensureTaskWorktree` (effect `create_worktree`); the path is `paths.taskWorktree(taskId)`. Planner-role: `git.addPlanWorktree`.
2. Out files. `fs.rm('<workdir>/.orch/out', {recursive, force})`, then `fs.mkdir('<workdir>/.orch/out')` and `fs.mkdir('<workdir>/.orch/in')`. Stale `result.json`/`verdict.json` can never survive into a new session.
3. Context pack in `<workdir>/.orch/in/`: `task.json` (`{id, n, title, phase, description, contract, attempt, run_branch, task_branch, base_sha}`), `memory.md` (`memory.readSlice(runId)`), `previous-failure.md` (only when `task.last_failure` is not null). These are conveniences for the agent; the prompt variables are authoritative.
4. Prompt. `prompts.renderPrompt(kind, buildPromptVars(kind, ctx))`: the vars are EXACTLY the placeholder rows of `prompt-spec.md` section 3 whose `used_by` contains `kind` (an extra or missing key throws, so no others). Sources: `universal_instructions` = `<home>/universal.md` if it exists else the packaged default; `previous_failure` = `task.last_failure` or `(none)`; `merge_instruction` = `mergeConflictInstruction(runId)` when `task.wait_reason` was `merge_conflict` at dispatch (read from the handle, since dispatch cleared it), else `(none)`; `user_guidance` for builders = `task.guidance` or `(none)` (written by `retryTask`; set to null in the transaction of the next `dispatch_build`); QA vars `check_results`, `changed_files`, `builder_summary` from the task's latest `check_result` rows, `git.diffNames(taskId)`, and the builder's `result.json` (kept by the engine as `paths.resultFile(runId, n, attempt)` when the builder session was processed, section 8.5).
5. Policy. `policy.generatePolicy(contract, 'strict', runId, taskId, role)`; `writePolicyFile(fs, policy)` (settings path from `policy.settingsPath`). For planner-role sessions: `generatePolicy(null, 'strict', runId, null, 'planner')`.
6. Request. `RunRequest` per `adapter-spec.md` section 2: `model = profile.model`, `limits = {maxTurns: config.roles[role].max_turns, timeoutMs: config.roles[role].timeout_s * 1000}`, `accountConfigDir = account.config_dir`, `env = {}` for `claude_code`; for provider `fake`, `env = {ORCH_FAKE_SCENARIO: <first line of '<account.config_dir>/scenario.txt', trimmed, or 'success' when the file is missing>}`, `rawLogPath = paths.sessionRaw(runId, sessionId)`, `gitIdentity = {name, email}` from settings `git_user_name`/`git_user_email` for builder sessions, else `null`. `session.log_path = paths.sessionLog(runId, sessionId)` is set at `beginSession`.
7. Spawn. `run = adapter.run(req, onEvent)`. `live.set(sessionId, {...})`. If `run.pid !== null`: tx `applySessionEvent('spawn_ok', expected 'starting')` (effect `record_pid`), logging `session.running`.
8. Streaming. `onEvent(e)` pushes `{ts: clock.now(), event: e}` to `live.buffer`; every `EVENT_BATCH_MS` (250 ms) a timer flushes the buffer: `fs.appendFile(sessionLog, lines.map(JSON.stringify).join('\n') + '\n')`, one JSON object per line `{"ts":<epoch ms>,"event":<SessionEvent>}` (the API serves the tail of this file as the session log). `rate_limit` events are also applied at once to the account (section 11.2). Events are NOT individual rows of the `event` table (that table has no kind for them); only state changes, checks, findings and usage are.
9. Finish. `finish = await run.finished`. Stop the flush timer and flush the buffer. `live.delete(sessionId)`.
10. Result file. Read and validate the out file for the role (adapter-spec section 7 `FileState`): builder `.orch/out/result.json` with `result.schema.json`, qa `.orch/out/verdict.json` with `verdict.schema.json`, planner-role the fenced JSON in `finish.summary.final_text`. Copy a valid builder result to `paths.resultFile(runId, n, attempt)` (used by QA prompts and dependency summaries). Compute `limit_message`: when `result.is_error`, `parsed = usage.parseLimitMessage(result_text)`; `parsed ? {resets_at: usage.computeLimitUntil(parsed, now)} : null`; else `null`.
11. Classify and end. `c = classifyOutcome({...})`. One `db.tx`: `applySessionEvent` with event `spawn_fail` (when `finish.spawn_failed`), `timeout` (`cancel_reason 'timeout'`), `kill_cancel|kill_skip|kill_run_cancel` (when the control already ended the row, this is a `cas` no-op and the engine only awaits process exit), `reaped` (`shutdown` or `reap`; `exit_reason reaped`), else `process_exit` (effect `classify_outcome`), `expected_from` = `'running'` (or `'starting'` for a spawn failure). The same transaction updates the session tokens. Then `await processEnded(sessionId)` and `kick()`.

### 8.3 `settle` and closing
A session leaves `ended` only through `settle`, always inside the transaction of the task or run event it caused (effect `close_session`), or alone when the event is ignored or stale.

### 8.4 Rate-limit events during a session
Handled in 8.2 step 8 (section 11.2); they never change task state.

### 8.5 `processEnded(sessionId)` (idempotent; called from 8.2 step 11, tick step 3, reconcile)
```
s = getSession(id); if !s or s.state != 'ended': return
if s.exit_reason in [killed_cancel, killed_skip, killed_run_cancel]: applySessionEvent settle; return        // controls already moved the task
if s.role == 'planner': return processPlannerEnded(s)                                                          // section 7
task = getTask(s.task_id); want = (s.role == 'builder') ? 'building' : 'qa'
if task.state != want: applySessionEvent settle; return                                                       // stale session (task was cancelled, skipped, retried)
ev, params = eventFor(s, task)                                                                                // table below
r = applyTaskEvent(task.id, ev, {expected_from: want, params: {...params, session_id: s.id}})              // includes close_session
if !r.applied: applySessionEvent settle (expected 'ended') ; return
kick()
```
If `s.exit_reason == 'reaped'` the outcome table is skipped: builder fires `build_reaped` (`failure_text` = `Session was interrupted by a service restart.`), qa fires `qa_reaped`; planner-role sessions are only settled (no run event; the stage restarts on the next tick). `build_reaped`/`qa_reaped` use guard `reaps_free_left` (reaped sessions of the task, including this one, `<= caps.reap_free` = 5: no counter changes), then `infra_attempts_left` (`infra_attempt + 1`), else `needs_you infra_exhausted`. Exact rule: a restart never costs an infra attempt for the first 5 reaped sessions of a task.

`eventFor` (the exact mapping of `transitions.json session_outcome_mapping`):

| role | outcome | result_status / verdict | task event | params |
| --- | --- | --- | --- | --- |
| builder | `done` | `done` | `build_done` | `notes` = `notes_for_memory` (post effect `append_memory_notes` after commit); `files_changed` ignored |
| builder | `done` | `blocked` | `result_blocked` | `question` = `summary` + open questions |
| builder | `done` | `needs_input` | `result_needs_input` | `question` |
| builder | `incomplete` | | `build_incomplete` | `format_cause` (section 5.2); `failure_text` = same text |
| builder | `failed` | | `build_failed` | `failure_text` = `Provider error: <result_text first 300 chars>` |
| builder | `limit_hit` | | `build_limit` | `limit` = `{resets_at, account_id}` from the classification |
| builder | `crashed` | | `build_crashed` | `failure_text` = `Session ended abnormally (<exit_reason>). stderr: <last 800 chars of the stderr tail>` |
| builder | `permission_blocked` | | `build_permission_blocked` | `denials` |
| qa | `done` | `pass` (after `classifyQa`; QA scope gate passed) | `qa_pass` | `findings`, `verdict_summary`, `notes` none |
| qa | `done` | `fail`, or `pass` with a high finding, or QA scope gate failed | `qa_fail` | `findings` (for a gate failure one synthetic finding `{severity:'high', file:<path>, line:null, reason:'QA changed a file outside the allowed test globs'}`) |
| qa | `incomplete` | | `qa_incomplete` | `format_cause` |
| qa | `failed` | | `qa_failed` | |
| qa | `crashed` | | `qa_crashed` | |
| qa | `limit_hit` | | `qa_limit` | `limit` |
| qa | `permission_blocked` | | `qa_permission_blocked` | `denials` |

QA pre-step for `done`: before choosing `qa_pass`, run `git.finalCommit({message:'qa: add tests for t<n>'})` (captures `tests_added`), then `git.diffStatusSince(taskId, <builder tip sha recorded at checks_pass>)`; `exit.qaScopeCheck(entries)` must pass (every entry status `A` and a match of `QA_TEST_GLOBS`). A violation makes the event `qa_fail`. The builder tip sha is stored in the `check.recorded` row of the `scope` check as `output_tail` = `tip:<sha>`; reconcile finds it there.

After `build_done`/`qa_*` commit, POST effects run in the order of the transition's effect list.

## 9. Pipeline per task: build, exit check, QA, merge

Order and who commits:
1. Builder session ends `done` with result `done` (`build_done`): task `building -> checking`. The AGENT never commits (policy denies it). The ORCHESTRATOR commits in the checks job (effect `orchestrator_commit`).
2. `run-checks-job(taskId)` (started by tick step 7; key `checks:<taskId>`):
   a. `ensureTaskWorktree` (recreates from the branch if the directory is missing).
   b. `git.finalCommit(taskId, 't<n>: <title>', contract.allow_empty)`. A throw is counted in `commitRetries`; below `CHECKS_COMMIT_RETRIES` (3) the job ends and the tick retries it next second; at 3 the job fires `checks_fail` with `failure_text = 'Commit failed: <error>'` (counts as an attempt).
   c. `paths = git.diffNames(taskId)` (merge-base diff).
   d. In order: `exit.scopeCheck(contract, paths)`, `exit.protectedCheck(contract, paths)`, `exit.emptyDiffCheck(contract, paths)`. If all pass: `exit.runContract(taskId, contract)` (every check runs; one row each). If any of the first three fails, the contract checks are recorded with status `skipped` (one row per contract check, `exit_code` null, empty output) and not run.
   e. The `scope` check row's `output_tail` is `tip:<sha of HEAD>` plus the check output on following lines (QA uses it as the base for its added-files gate).
   f. One transaction: `applyTaskEvent(checks_pass | checks_fail, {expected_from:'checking', params:{checks, failure_text}})`. `failure_text` = for each non-pass outcome `<kind>/<check_id>: <status> (exit <code>)` then the last 40 lines of its `output_tail`, cut to `FAILURE_TAIL_CHARS`. A `checks_pass` moves the task to `qa`.
   g. If the apply returns `cas` (task cancelled or skipped meanwhile) the results are discarded.
3. QA: tick step 6 dispatches a QA session for a `qa` task without a live session (profile independence via `pickProfile`; none free: `waiting_qa` or `waiting_slot`). QA runs in the same task worktree at the committed tip. On `qa_pass` the task is `merging`.
4. Merge: section 10. On `merge_ok` the task is `merged`; its dependents are promoted by the next tick.
5. A failing path returns the task to `ready` with `attempt + 1` (checks fail, QA fail, merge red), to `ready` with `wait_reason merge_conflict` (conflict), or to `needs_you` when the cap is reached. The next builder attempt reuses the same worktree and branch (nothing is reset) and is told `previous_failure`.

## 10. Merge queue (serial per run)

- Exactly one merge job per run (`jobs` key `merge:<runId>`), one run branch writer. It starts only when the run is `running` (not `paused`, not `cancelling`) and some task is `merging`. Order: oldest `updated_at` first, then smaller `n`.
- `run-merge-job(runId)`:
  1. `task` = chosen task; ``mergeTask` itself ensures the merge worktree (`prepareMergeWorktree`).
  2. `res = await git.mergeTask(runId, task.branch, run.fast_test)`. The git package performs: record `pre`, `git merge --no-ff --no-edit <taskBranch>`, run `fast_test`, keep or `reset --hard pre` (decisions B7).
  3. `merged` -> PRE `verifyMerged` (`isAncestor`); false -> treat as `error`. Then `applyTaskEvent(merge_ok, {expected_from:'merging', params:{merged_sha: res.sha}})` and `merge.result` `{result:'ok', merged_sha, message:''}` in the same transaction. POST: `remove_worktree`, `delete_task_branch`.
  4. `red` -> `merge_red` with `failure_text = 'fast_test failed after merge:\n' + tail(res.output)`; `merge.result` `{result:'red', merged_sha:null, message: first 200 chars}`.
  5. `conflict` -> `merge_conflict` (guard `conflict_rounds_left`); `merge.result` `{result:'conflict', merged_sha:null, message:'conflicts: ' + files.slice(0,10).join(', ')}`. The ready task has `wait_reason merge_conflict`, `wait_until` null, so it is dispatchable at once; the next builder prompt carries `merge_instruction`.
  6. thrown error or `verifyMerged` false -> `merge_error` (guard `infra_attempts_left` keeps `merging`; the job key is held off for `MERGE_ERROR_RETRY_MS`); `merge.result` `{result:'error', merged_sha:null, message}`.
  7. Run cancel or shutdown during the merge: the job still finishes; a refused (`cas`) event is dropped, no other effect.
- Scope diff after a conflict-resolution rebuild is unchanged: `merge-base(HEAD, run branch)..HEAD` (decisions B7).

## 11. Limit handling and usage

### 11.1 limit hit (outcome `limit_hit`)
Builder `build_limit` (task stays eligible, state `ready`), QA `qa_limit` (state `qa`), planner-role `plan_failed`/skipped. The classification gives `limit.resets_at` (message time, else rejected window reset, else five-hour reset, else now + 5 h). The transition effects run in this order: `close_session`, `checkpoint_commit` (builder only, POST), `record_limit_reset` (account `limit_until = max(existing, resets_at)`, task `wait_until = resets_at`, `limit.hit` event), `set_wait_reason:limit`, `pause_run_if_setting`. No counter increments. The session still counts for the budget. Other tasks of the same account are parked by `pickProfile` through `limit_until`.

### 11.2 rate_limit events (`applyRateLimit(accountId, e: RateLimitEvent)`)
One short transaction per event: patch the account `five_hour_utilization`, `five_hour_resets_at`, `seven_day_utilization`, `seven_day_resets_at` from `e.five_hour`/`e.seven_day` (keep the old value when the window is null), `rate_status = e.status`, `rate_updated_at = now`; when any value changed write `usage.updated` `{account_id, five_hour_utilization, seven_day_utilization, rate_status}`. Parking at `park_threshold` (0.9) is done by `pickProfile` from these fields; running sessions are never killed for utilization. A `rejected` status does not itself change task state; the session outcome (`limit_hit`) does.

### 11.3 manual cap
`account.max_sessions_per_5h` is enforced by `pickProfile` (`countSessionsInWindow`).

### 11.4 auto-resume
- `expireLimitWaits(now)`: tasks with `wait_reason = 'limit'` and `wait_until <= now` get `wait_reason`/`wait_until` cleared (`task.wait_changed`).
- `autoResumeLimitPausedRuns(now)`: a run with `state paused` and `pause_reason 'limit'` for which no task has `wait_reason = 'limit'` after the expiry above gets run event `resume` (`expected_from 'paused'`). `account.limit_until` in the past is ignored by `pickProfile` and left in place.

## 12. Budget accounting

`session_budget = computeBudget(taskCount, settings.run_budget_base, settings.run_budget_per_task)` at approval (default `10 + 3 * taskCount`, effect `set_session_budget`). `budgetCheck` (scheduler-spec section 6) counts the run's `builder` and `qa` sessions whose `exit_reason` is not `spawn_failed`, whatever their outcome; planner-role sessions are not counted. It is evaluated: before every builder dispatch and every QA dispatch (tick step 6) and in tick step 8. Step 8 fires `budget_exhausted` only when something is dispatchable (a `ready` task, or a `qa` task without a live session): run `running -> paused` with `pause_reason budget`, plus the `budget.exhausted` `{session_budget, used}` event. Running sessions finish normally; nothing new starts. `resume` adds `config.budget.resume_extension` (10) to `session_budget` (effect `bump_budget_if_budget_pause`). A fix task adds `settings.run_budget_per_task` (effect `create_fix_task`).

## 13. Controls (`EngineApi`)

```ts
// ControlResult and EngineApi are defined in ports.ts (start, stop, kick, approvePlan, rejectPlan, pauseRun, resumeRun, cancelRun,
// cancelTask, skipTask, retryTask, openPullRequest, githubStatus, listMemoryNotes, readSessionLogTail).
```
Each control reads the row, calls the matching `apply*Event` with `expected_from` = the observed state, and maps `{applied:false}` to `{ok:false, code:'conflict_state'}` (HTTP 409 by the API layer).

- **Pause** (`pauseRun`): run event `pause`, allowed from `running`. Live sessions are NOT killed; they finish and their outcomes are processed normally (checks run, QA outcomes apply). While `paused`: no session is started (steps 4 and 6 skip non-`running` runs; planner dispatch applies to `planning` only), no merge job starts, `ready` tasks stay `ready`, exit-check jobs continue. A merge already in progress completes.
- **Resume** (`resumeRun`): run event `resume` from `paused`. `pause_reason budget`: `session_budget += 10`, back to `running`. `final_check_failed`: back to `finishing` and the final check runs again. `user` and `limit`: back to `running`.
- **Cancel task** (`cancelTask`): allowed in `blocked, ready, building, checking, qa, needs_you`; `merging` returns `conflict_state` (the merge finishes first). One transaction: nested session event `kill_cancel` for the live session (`exit_reason killed_cancel`, its outcome is ignored) plus task event `cancel`. POST: `adapter.cancel(run, 'cancel')`, then `remove_worktree` (a running checks job is not interrupted: its result is refused by `cas`). The run's merged work is untouched. Dependents stay `blocked` (a cancelled task does not satisfy dependencies).
- **Skip** (`skipTask`): same states and kill as cancel with `kill_skip`/`skip`; a skipped task satisfies its dependents, which the next tick promotes.
- **Retry** (`retryTask`): only from `needs_you`; event `retry` (`reset_counters`, `clear_wait_reason`, `clear_needs_reason`) to `ready`; worktree and branch are kept. When `guidance` is non-empty it is stored in `task.guidance` in the same transaction as the event (consumed by the next builder prompt). `retry` of a running task is refused with `conflict_state`.
- **Cancel run** (`cancelRun`): (1) add to `cancelling` (blocks dispatch and new jobs for the run); (2) nothing is aborted; (3) one transaction: run event `cancel` whose effects `cancel_all_tasks` (each non-terminal task gets `run_cancel`, including `merging`, with the `abort_merge` marker) and `kill_all_sessions` mark sessions `killed_run_cancel`, then `set_finished_at`; (4) POST (in the background, the control returns after step 3): `adapter.cancel(run,'run_cancel')` for every live session, wait for exit and for every `jobs` entry of the run to finish, then `git.cleanupRun(runId)`; the run branch and any pushed branch are kept for inspection; (5) leave `cancelling`. Allowed in every non-terminal run state.

## 14. Sleep-gap detection and deadline extension

Each tick computes `extendDeadlines` (scheduler-spec section 7): the gap is `clock.now() - lastTickMs` in wall-clock time; deadlines are in `clock.mono()` units. A gap above `config.scheduler.sleep_gap_threshold_ms` (15000) adds the gap to every live session deadline (`run.setDeadlineMono`) and writes `tick.gap` `{gap_ms, extended: true}` (events with `extended false` are not written). The first tick after start has `lastTickMs = null` and extends nothing. `clock.mono()` does not advance during sleep on macOS, so this is a second guard (clock jumps, NTP steps, VM pauses). Wall-clock based waits (`wait_until`, `limit_until`) are correct as they are.

## 15. Run completion, final check, fix rounds, pull request

### 15.1 Completion
Tick step 9: a `running` run whose tasks are all `merged`, `skipped` or `cancelled`, with no live session and no job, fires `all_tasks_terminal`: `finishing` when at least one task is `merged` (guard `has_merged_task`), else `failed`. A `needs_you` task keeps the run `running` (waiting for the user).

### 15.2 Final-check job (`run-final-check-job`, key `final:<runId>`, run state `finishing`)
1. `git.prepareMergeWorktree(runId)` (idempotent); `cwd` = its path.
2. `exit.runFinalCheck(mergeWorktreePath, run.fast_test, FINAL_CHECK_TIMEOUT_S)`. In v1 the final check runs the same argv as `fast_test` (the repo's test command) with a 1800 s timeout. Insert one `check_result` row with `kind 'final'`, `task_id` null, and a `check.recorded` event.
3. Pass: PRE `openPullRequest` (pull request creation, idempotent): (a) `git.findPr(runId)` FIRST; found: store `pr_url`; (b) `git.pushRun(runId)` (never forced; updates the remote branch when a PR exists); (c) not found: `git.createPr(runId, renderPrTitle(...), renderPrBody(...))`; an "already exists" failure is answered by one more `findPr`. Store `run.pr_url` (plain update) as soon as known. Failure (network, auth): retry up to 5 times with `PR_RETRY_DELAYS_MS` (tracked in `prRetries`, the run stays `finishing`); after the fifth failure write an `error` event `{code:'pr_failed', message, scope:'run:<id>'}` and continue with `pr_url` null (the user can call `openPullRequest` later). Then `applyRunEvent('final_check_pass')` (`finishing -> done`, effects `open_pull_request` already done, `set_finished_at`).
4. Fail (`fail`, `error` or `timeout`): `applyRunEvent('final_check_fail', params:{fix_failure_text})` with `fix_failure_text` = last 60 lines of the output. Guard `fix_rounds_left` (`fix_rounds < 2`): back to `running` with a new fix task (`fix_rounds + 1`); otherwise `paused` with `pause_reason final_check_failed` (user retries by resuming, which reruns the check).

### 15.3 Fix rounds: the fix task contract
The fix contract allows `**` and denies the reserved paths (`.git/**`, `.orch/**`, `.claude/**`, plus `.github/**`); the policy accepts an allow glob that hits a reserved probe path only when `scope.deny` covers that path.

`{scope: {allow: ['**'], deny: ['.github/**', '.orch/**', '.claude/**', '.git/**']}, protected: [], creates: [], allow_empty: false, checks: [{id: 'fast_test', label: 'Repository tests', argv: run.fast_test, expect: {exit: 0}, timeout_s: 900}]}`; title `Fix failing final check (round N)`; description = the failing output tail (cut to 2000 chars) preceded by `The full test suite failed on the integrated run branch. Make it pass without weakening tests.`; no dependencies; it merges through the normal pipeline.

## 16. Startup reconcile

`engine.start()` runs reconcile once, before the first tick, then starts the tick loop. All database changes go through the same `apply*Event` functions. Steps:

0. Open the database, apply migrations, verify `PRAGMA foreign_keys = ON`. Take the lock `lockFile()` (create exclusively; if it exists with a live pid whose command line contains the service name, exit with code 1 and a message; else replace it with the current pid).
1. For every session in state `starting` or `running` (rows R1 to R4, R15, R16, R19 below).
2. For every session in state `ended` (rows R3, R7, R14): `processEnded`.
3. For tasks and runs, rows R5 to R13, R17, R18.
4. Housekeeping: delete `idempotency` rows older than `config.retention.idempotency_hours`; delete session log files older than `config.retention.log_days`; remove `<runDir>/wt/*` directories of terminal tasks (R12, R13).
5. `lastTickMs = null`; start the tick loop; log `engine.start`.

A session pid is "alive and ours" when `process.kill(pid, 0)` does not throw AND `ps -o command= -p <pid>` (via `exec`) contains `stream-json` and the configured `claudeBin` basename. Anything else is dead. "Reap" = if alive and ours: `process.kill(-pid, 'SIGTERM')`, wait up to `REAP_WAIT_MS`, then `process.kill(-pid, 'SIGKILL')`; then session event `reaped` (expected `starting`/`running`): outcome `crashed`, `exit_reason reaped`, then `processEnded`.

| # | Task state | Session state (latest session of the task) | Git / file state | Action |
| --- | --- | --- | --- | --- |
| R1 | `building` | `starting` or `running`, pid alive and ours | any | reap, then `processEnded` -> `build_reaped` (free while `reaps_free_left`, see section 8.5; `last_failure` = `Session was interrupted by a service restart.`); worktree kept |
| R2 | `building` | `starting` or `running`, pid null or dead | any | session `reaped`, `processEnded` -> `build_reaped` as R1 |
| R3 | `building` | `ended` | any | `processEnded` (normal outcome mapping) |
| R4 | `building` | none open (all `closed`) | any | defensive: `applyTaskEvent('build_crashed', params.failure_text 'Orphaned task state at startup.')` |
| R5 | `checking` | closed builder | worktree present | nothing to change: tick step 7 starts the checks job; `finalCommit` is idempotent |
| R6 | `checking` | closed builder | worktree missing, branch present | tick step 7 job recreates the worktree (`addWorktree` from the branch), then continues as R5 |
| R7 | `qa` | `ended` | any | `processEnded` |
| R8 | `qa` | `starting` or `running` (alive or dead) | any | reap/`reaped`, `processEnded` -> `qa_reaped` (free while `reaps_free_left`; task stays `qa`, redispatched by the tick) |
| R9 | `qa` | none open | any | nothing: tick step 6 dispatches QA |
| R10 | `merging` | none | merge worktree clean, mid-merge, or merge commit unverified (any); `merge-journal.json` present or absent | nothing in the database: tick step 7 starts the merge job; `mergeTask` restores from its journal (section 2). `isAncestor` alone is NEVER taken as proof of a verified merge |
| R11 | `merging` | none | task branch missing, `merged_sha` null | the merge job gets a throw: `merge_error` (`infra_attempt + 1`); at the cap `needs_you infra_exhausted` |
| R12 | `merged` | none | worktree or branch still present | POST `remove_worktree`, `delete_task_branch` |
| R13 | `skipped` or `cancelled` | none | worktree present | POST `remove_worktree` |
| R14 | `ready` or `blocked` or `needs_you` | `ended` for a stale session | any | `processEnded` settles it (state mismatch means settle only) |
| R15 | `ready`, `blocked`, `needs_you`, `skipped`, `cancelled`, `merged` | `starting` or `running` | any | reap the process, session `reaped`, settle (the state mismatch makes `processEnded` settle only) |
| R16 | any run `planning` | planner-role `starting` or `running` | any | reap/`reaped`, `processEnded` settles only (no run event; `planner_sessions` ignores reaped sessions; the stage restarts) |
| R17 | run `finishing` | none | `pr_url` set or not | nothing: tick step 7 restarts the final-check job (PR creation starts with `findPr`, so it is idempotent) |
| R18 | run `running` or `paused` or `awaiting_approval` | none | any | nothing |
| R19 | run `done`, `failed` or `cancelled` | `starting` or `running` | any | reap, session `reaped`, settle |

Reconcile never changes counters except through the transitions above, and never deletes a worktree of a task that can still run. Each action logs `reconcile.step n=<R-number> ...`.

## 17. Logging lines

Format: one line per call, `logfmt`: `<ISO-8601 UTC ms> <LEVEL> <msg> key=value key=value`. Values with spaces are double-quoted; ids and enums are unquoted. Never log prompts, environment values, tokens, file contents or full command lines. Messages (exactly these strings):

| Message | Level | Fields |
| --- | --- | --- |
| `engine.start` | info | `home`, `tick_ms`, `version` |
| `engine.stop` | info | `reason`, `live_sessions` |
| `reconcile.step` | info | `n` (R-number), `task`, `session`, `action` |
| `tick.gap` | warn | `gap_ms`, `sessions` |
| `tick.error` | error | `step`, `error` |
| `run.transition` | info | `run`, `from`, `to`, `event`, `pause_reason` |
| `task.transition` | info | `task`, `from`, `to`, `event`, `attempt`, `infra`, `conflicts`, `fmt` |
| `task.wait` | info | `task`, `reason`, `until` |
| `session.begin` | info | `session`, `role`, `task`, `profile`, `model` |
| `session.running` | info | `session`, `pid` |
| `session.end` | info | `session`, `outcome`, `exit_reason`, `rule`, `exit_code`, `dur_ms`, `tokens_in`, `tokens_out`, `cost_usd` |
| `session.kill` | warn | `session`, `reason` |
| `session.spawn_failed` | error | `session`, `error` |
| `check.result` | info | `task`, `kind`, `check_id`, `status`, `dur_ms` |
| `merge.start` | info | `run`, `task` |
| `merge.result` | info | `run`, `task`, `result`, `sha` |
| `limit.hit` | warn | `account`, `resets_at` |
| `usage.updated` | info | `account`, `five_hour`, `seven_day`, `status` |
| `budget.exhausted` | warn | `run`, `used`, `budget` |
| `final.check` | info | `run`, `status` |
| `pr.found`, `pr.created`, `pr.failed` | info/info/error | `run`, `url` or `error`, `attempt` |
| `job.error` | error | `job`, `error` |

## 18. Graceful shutdown (`engine.stop()`, on SIGTERM and SIGINT)

1. `shuttingDown = true`: the tick loop stops scheduling; no session, job or merge starts.
2. The API stops accepting requests (owned by the API package; it calls `engine.stop()` after closing the listener).
3. `adapter.cancel(run, 'shutdown')` for every live session (SIGTERM, SIGKILL after 10 s); jobs are not aborted (they finish or are cut by the process exit; the merge journal and idempotent steps recover them). Session rows are NOT changed: they stay `running` in the database and the next start reaps them (R1/R2, R8), exactly as after a crash. Task state is also untouched, and worktrees are kept.
4. Flush every session event buffer to its log file.
5. Wait for all `jobs` promises and `finished` promises, at most `SHUTDOWN_WAIT_MS` (20000).
6. Release the lock file, close the database, log `engine.stop`. The process exits 0 (hard exit after 30 s).

## 19. Worked scenarios

Notation: `ev` = event row; `tx` = one transaction; counters written `a/i/c/f` = `attempt/infra_attempt/conflict_rounds/format_retries`. Settings: `global_max_parallel 4`; accounts `A1`, `A2` connected; profiles `pf_a` (A1, haiku, builder+qa, `max_parallel 2`), `pf_b` (A2, sonnet, builder+qa, `max_parallel 1`); planner profile exists. Task ids written `T1`, `T2`, `T3`.

### Scenario 1: two independent tasks in parallel
Plan: T1, T2 without deps; budget `10 + 3*2 = 16`.
1. approve: tx run `awaiting_approval -> running` (`create_tasks` both `ready`, `session_budget 16`, ev `plan.approved`, ev `run.state_changed`).
2. tick: `readyTasks` dispatch `[T1 builder, T2 builder]`. T1: `pickProfile` -> `pf_a` (tie, smaller id). tx: T1 `ready -> building` (`dispatch_build`), session `s1` `starting`, ev `task.state_changed`, ev `session.state_changed {from:null,to:'starting'}`. T2: `sched` now has one running `pf_a`; fewest running is `pf_b` -> session `s2`. `launchSession` runs for both in parallel (`slots 4 -> 2`).
3. s1 ends `done` first: tx session `running -> ended` (`process_exit`, `classify_outcome`), then `processEnded`: tx T1 `building -> checking` (`build_done`) + session `ended -> closed`. Checks job: commit, scope/protected/empty/contract pass; tx T1 `checking -> qa` (`checks_pass`, 4+ `check.recorded` events).
4. tick: T1 role `qa`, builder profile `pf_a`: eligible QA profiles exclude `pf_a`; `pf_b` is running s2 (`max_parallel 1`): `pickProfile` returns `waiting_slot`; `setWait(T1,'waiting_slot',null)` (ev `task.wait_changed`).
5. s2 ends: slot frees; next tick dispatches T1 QA on `pf_b` (`clear_wait_reason`), session `s3`. QA `pass`: T1 `qa -> merging` (`qa_pass`, `record_findings` writes `qa.verdict`). Merge job: `merged`; tx T1 `merging -> merged` (`merge_ok`), ev `merge.result {result:'ok'}`.
6. T2 goes the same way, QA on `pf_a`. All merged: tick step 9 `all_tasks_terminal` -> `finishing`; final check passes; PR created; run `done`.

### Scenario 2: dependency chain
T1 (ready), T2 deps [T1] (blocked), T3 deps [T2] (blocked).
1. tick: `promote []`, dispatch T1. T2 and T3 stay `blocked`.
2. T1 `merged` (tx in merge job). Next tick: `readyTasks` promote `[T2]`: tx T2 `blocked -> ready` (`deps_met`, guard `deps_satisfied`), ev `task.state_changed`. The tick after: dispatch T2 builder (a promoted task is never dispatched in the same tick).
3. T2 is built from the run branch tip that already contains T1 (`addWorktree startPoint orch/<runId>/run`).
4. T3 likewise after T2 merges. If T2 is `skipped` instead, `deps_satisfied` is true and T3 is promoted; if T2 is `cancelled`, T3 stays `blocked` forever (the run waits; the user cancels or skips T3).

### Scenario 3: builder fails the exit check twice, then passes
T1 `a/i/c/f = 0/0/0/0`.
1. Attempt 1: `build_done`; checks job: scope fails (file outside scope). tx T1 `checking -> ready` (`checks_fail`, guard `quality_attempts_left`: `0+1 < 3`; increment `attempt` -> 1; `record_check_results`, `attach_failure_output`). ev `task.state_changed {event:'checks_fail', attempt:1}`.
2. Tick dispatches a new builder session (`attempt 1`), prompt `previous_failure` = the scope failure text, same worktree.
3. Attempt 2: contract check `test` fails (exit 1). `checks_fail`: `1+1 < 3` true -> `ready`, `attempt 2`.
4. Attempt 3: all checks pass: `checks_pass` -> `qa` (counters `2/0/0/0`). If attempt 3 had failed: guard `2+1 < 3` false -> `needs_you` (`attempts_exhausted`, `attempt 3`, `last_failure` message of 5.1); user `retryTask` resets the counters to 0.

### Scenario 4: QA fails, then passes
1. T1 in `qa`, QA session returns verdict `fail` with a medium finding. `processEnded`: tx T1 `qa -> ready` (`qa_fail`; `quality_attempts_left` true; `attempt 1`; `record_findings` inserts the finding and `qa.verdict {verdict:'fail', finding_count:1, attempt:0}`; `attach_findings` sets `last_failure` = `QA review failed. Fix these findings:\n- [medium] src/a.ts:12 ...`).
2. Builder attempt 2 sees the findings in `previous_failure`; checks pass; QA again (new session, profile independence again); verdict `pass`: `qa -> merging`.
3. A QA `pass` carrying a `high` finding is turned into `fail` by `exit.classifyQa` before the event is chosen.

### Scenario 5: merge conflict, then resolved
1. T1 `merging`; `mergeTask` returns `{kind:'conflict', files:['src/shared.ts']}` (it already ran `git merge --abort`). tx T1 `merging -> ready` (`merge_conflict`; guard `conflict_rounds_left`: `0 < 2`; `conflict_rounds 1`; `set_wait_reason:merge_conflict`), ev `merge.result {result:'conflict'}`.
2. Tick dispatches a builder at once (`wait_until` null). `beginSession` records `wait_reason merge_conflict` in the handle before `clear_wait_reason`; `merge_instruction` = `mergeConflictInstruction(runId)`. The builder runs `git merge orch/<runId>/run`, resolves the files, finishes `done`.
3. Checks job: `finalCommit` sees `MERGE_HEAD`, runs `git add -A` and `git commit --no-edit` (completes the merge); the diff `merge-base..HEAD` now contains only T1's own changes; checks pass; QA; merge succeeds. Counters `0/0/1/0` (attempt not incremented).
4. A second conflict gives `conflict_rounds 2`; a third: guard `2 < 2` false -> `needs_you conflicts_exhausted`.

### Scenario 6: red fast test at merge
1. `mergeTask` merges, runs `fast_test`, it fails; `mergeTask` resets the run branch to `pre` and returns `{kind:'red', output}`.
2. tx T1 `merging -> ready` (`merge_red`, `attempt 1`, `attach_failure_output` = `fast_test failed after merge:` + tail), ev `merge.result {result:'red'}`. The run branch is exactly as before.
3. Next builder attempt is told the failing output (it conflicts with something merged meanwhile); after the third quality failure `needs_you attempts_exhausted`.

### Scenario 7: limit hit mid-task
1. Builder s1 on `pf_a` runs; the stream shows `rate_limit {status:'rejected', five_hour.resets_at 1800003600000}`; the result is an error and the process exits 1. Classification R1: `limit_hit`, `limit.resets_at = 1800003600000`.
2. tx T1 `building -> ready` (`build_limit`): `close_session`, `record_limit_reset` (`A1.limit_until = 1800003600000`, `T1.wait_until` same, ev `limit.hit`), `set_wait_reason:limit`; POST `checkpoint_commit` (`checkpoint: limit hit`). Counters unchanged. If `pause_run_on_limit` is true: run `running -> paused (limit)`.
3. While `now < 1800003600000`: `readyTasks` excludes T1 (`wait_until` in the future); `pickProfile` parks A1 (`limit_until`), other tasks use `pf_b`.
4. Tick with `now >= 1800003600000`: `expireLimitWaits` clears the wait (ev `task.wait_changed`), a paused-for-limit run gets `resume`, T1 is dispatched as a fresh session (no resume by provider session id in v1), the worktree still has the checkpoint.

### Scenario 8: crash during merging
1. Service killed while `mergeTask` was running `fast_test`: DB shows T1 `merging`; the run branch in the merge worktree already has the unverified merge commit; `<runDir>/merge-journal.json` has `pre_sha`.
2. Restart reconcile R10: no database change. Tick step 7 starts `run-merge-job`; `mergeTask` finds the journal, resets the merge worktree to `pre_sha`, merges again, runs `fast_test`. Green: `merged`, journal deleted; tx `merge_ok`. Red: `merge_red` as scenario 6.
3. If `isAncestor(taskTip, runBranch)` had been used to mark it merged at restart, an untested merge could have been accepted; the engine never does that.

### Scenario 9: crash during building
1. DB: T1 `building`, session `s1` `running`, pid 4242 alive (orphan of the dead service). Restart R1: `ps` shows `claude ... stream-json`; `kill(-4242, SIGTERM)`, wait, `SIGKILL`.
2. tx session `running -> ended` (`reaped`: outcome `crashed`, exit `reaped`). `processEnded`: tx T1 `building -> ready` (`build_reaped`, guard `reaps_free_left`: 1 reaped session `<= 5`, no counter changes, `last_failure` = `Session was interrupted by a service restart.`), session closed.
3. Tick dispatches a new builder in the existing worktree (partial edits stay). If pid 4242 was dead (R2) the result is identical without the kill.
4. Sixth interruption of the same task: `reaps_free_left` false (6 > 5), `infra_attempts_left` true -> `infra_attempt + 1`; only when `infra_attempt` is already 2 does it go to `needs_you infra_exhausted`.

### Scenario 10: budget exhausted, then resume
Run with `session_budget 2` (forced for the example).
1. s1 builder (used 1) fails checks: `ready`. s2 builder (used 2) passes checks: T1 `qa`.
2. tick step 6: T1 role `qa`: `budgetCheck` -> `{allowed:false, used:2, remaining:0}`; skipped. Step 8: run `running`, task `qa` without live session: tx run `running -> paused (budget)` (`budget_exhausted`), ev `budget.exhausted {session_budget:2, used:2}`.
3. `resumeRun`: tx run `paused -> running` (`resume`, `bump_budget_if_budget_pause`: `session_budget 12`, `clear_pause_reason`). Next tick dispatches the QA session (used 3).

### Scenario 11: cancel while running
a) Task cancel: T1 `building` with live session s1. `cancelTask`: one tx: session `running -> ended` (`kill_cancel`, outcome `crashed`, exit `killed_cancel`), T1 `building -> cancelled` (`cancel`: effects `kill_session`, `remove_worktree`). POST: `adapter.cancel(run,'cancel')` (SIGTERM, SIGKILL after 10 s), worktree removed (a running checks job is refused by `cas`). When `finished` arrives, `processEnded` sees `exit_reason killed_cancel`: settle only, no task event. T2 (depends on T1) stays `blocked`.
b) Run cancel with T1 `building`, T2 `merging` (merge job running), T3 `needs_you`: `cancelRun`: `cancelling.add`; the merge job is not interrupted (its later `merge_ok` is refused by `cas`); one tx: run `running -> cancelled` with `cancel_all_tasks` (T1 `run_cancel` + `kill_all_sessions`, T2 `run_cancel` with `abort_merge`, T3 `run_cancel`), `set_finished_at`; POST kill processes, remove worktrees. All tasks `cancelled`.

### Scenario 12: process restart in each state
Rows are the reconcile outcomes of section 16: (1) `building` with a live orphan -> reap and `build_reaped` (R1); (2) `building` with a dead pid -> `build_reaped` (R2); (3) `building` with an `ended` unsettled session -> its real outcome applies (R3); (4) `checking` -> checks job restarts, `finalCommit` is a no-op if already committed (R5); (5) `qa` with a running session -> `qa_reaped`, task stays `qa`, QA redispatched (R8); (6) `qa` with an `ended` session -> outcome applies (R7); (7) `merging` -> merge job restarts, journal recovery (R10); (8) `ready` / `blocked` / `needs_you` -> nothing; (9) run `finishing` -> final job restarts, `findPr` first (R17); (10) run `planning` with a running planner -> reaped and settled, the stage restarts (R16); (11) run `paused` -> stays paused; (12) merged task with leftover worktree -> cleaned (R12).

### Scenario 13: three timeouts, then retry
1. s1 builder exceeds `timeoutMs 1200000`: adapter cancels with `timeout`; finish `cancel_reason 'timeout'`. Session event `timeout` (outcome `crashed`, exit `timeout`). `build_crashed`: `infra_attempt 1`, `ready`.
2. s2, s3 the same: `infra_attempt 2`, then guard `2+1 < 3` false: `needs_you infra_exhausted`, `last_failure` `Infrastructure failed 3 times (last: timeout).`
3. The user calls `retryTask(T1, 'Use a smaller change')`: `reset_counters`; guidance file written; state `ready`; next builder prompt has `user_guidance`.

### Scenario 14: final check fails, fix round, PR created idempotently
1. All tasks merged -> `finishing`. Final job: `runContract` fails (exit 1). `final_check_fail`: guard `fix_rounds_left` (`0 < 2`): tx run `finishing -> running`, `fix_rounds 1`, fix task `T4` (phase `fix`, state `ready`), `session_budget += 3`.
2. T4 goes through build, checks (`fast_test`), QA, merge. Completion again: `finishing`; final check passes.
3. PR: `findPr(head 'orch/<runId>/run', base 'main')` returns null; `pushRun`; `createPr` returns the URL; `pr_url` stored; `final_check_pass`: run `done`. If the service dies after `createPr` but before the transaction, restart R17 reruns the job: `findPr` now finds the PR (no duplicate), `pushRun` is a no-op, run `done`.
4. A second failing final check after fix round 2: guard `2 < 2` false: run `paused (final_check_failed)`; `resumeRun` runs the check again.

### Scenario 15: invalid result, free format retry
1. Builder exits 0 but `.orch/out/result.json` has `{"status":"finished"}`: `FileState invalid`, outcome `incomplete` (R6). Event `build_incomplete`: first transition guard `format_retry_available` (`0 < 1`) -> `ready`, `format_retries 1`, no attempt used, `append_format_reminder` (`last_failure` = `Your result file was invalid: $.status: not in enum ...`).
2. Next builder repeats the mistake: `format_retries 1`, guard false; next transition guard `quality_attempts_left` (`0+1 < 3`): `ready`, `attempt 1`, `attach_failure_output`. After three more such failures: `needs_you attempts_exhausted`.

### Scenario 16: permission blocked
1. Builder tries a denied command and writes no result: R2 `permission_blocked`. `build_permission_blocked`: `building -> needs_you` (`record_denials`, `set_needs_reason:permission_blocked`, no counters).
2. Dependents stay `blocked`; the run waits. The user changes the task or retries (`retryTask`), which resets counters.

### Scenario 17: laptop sleeps for 20 minutes
1. s1 running with `deadline_mono = m0 + 1200000`. The machine sleeps 20 minutes; `clock.mono()` does not advance, wall clock does. First tick after wake: `gap_ms = 1200000 + ~1000`, strictly above 15000 -> `extended`.
2. Every live deadline is increased by `gap_ms`; ev `tick.gap {gap_ms, extended:true}`. The session is not killed; the stream continues. A gap of 15000 exactly extends nothing.

### Scenario 18: planning with a review gap
1. Run `planning`; tick step 4: `planStage` -> start `planner`; session `s1` (`kind-s1 = planner`). It ends `done`, valid plan; `processPlannerEnded`: `candidate.json` written, settle.
2. Next tick: stage `plan_review`; reviewer returns `{"gaps":["t2: check passes without the behavior"],"ok":false}`; `review.json` written.
3. Stage `plan_revise` (gaps given); reviser returns a plan; `candidate.json` replaced, `revised.flag` written.
4. Stage "otherwise": tx run `planning -> awaiting_approval` (`plan_ready`, `save_plan` version 1, ev `plan.saved`); marker files removed. Planner-role sessions used: 3 (cap 3 only matters on failure).

## Smoke test (end of run)

After the full test suite passes in the final check, the engine reads `.hive/smoke.json` from the merge worktree (`{"argv": [...], "timeout_s": 1..3600}`, no shell; `timeout_s` is capped at `exit_check.final_timeout_s`). When the file is absent nothing changes. When present, `argv` runs once through `runFinalCheck` and is stored as a `final` check row with `check_id` `smoke`. A failure, or a file that is not valid, fires `final_check_fail` with the output tail; the fix task (`create_fix_task`) then has two checks, `fast_test` and `smoke`, so it is not done until the smoke test passes too. A passing smoke test goes on to the pull request as before. The planner is told to create the file in its last Integration task.
