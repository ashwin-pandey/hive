# Coverage: engine package (EN)

Every card builds one function or behavior of `packages/engine`. Test files are under `tests/packages/engine/test/` (103 files). Cards EN-101 to EN-111 build the test doubles (fake database, clock, adapter, git, and so on) that every other engine test uses.

## Spec map (engine-spec.md and COMPONENTS.md)

| Spec item | Exported function or behavior | Card(s) |
| --- | --- | --- |
| 1 Constants | EVENT_BATCH_MS, FAILURE_TAIL_CHARS, PR_RETRY_DELAYS_MS, MERGE_ERROR_RETRY_MS, SHUTDOWN_WAIT_MS, REAP_WAIT_MS, CHECKS_COMMIT_RETRIES | EN-100 |
| 1 FINAL_CHECK_TIMEOUT_S | config.exit_check.final_timeout_s read where used | EN-186 |
| 2 Ports | test doubles for Db, Clock, Rng, Fs, Exec, Logger, Timers, AgentAdapter, GitOps, ExitOps, PolicyOps, MemoryOps, UsageOps, PromptOps, ProcessOps; createTestEnv, makeEffectCtx, makeHandle, seed helpers | EN-101 to EN-111 |
| 3 Process model | registries, startJob (fire-and-forget, never rejects), kick | EN-100, EN-177, EN-180 |
| 4 T1 to T6, compare-and-set, afterCommit | applyTaskIn, applyRunIn, applySessionIn, CasFailure, runEffects, runPosts | EN-112, EN-114, EN-115, EN-116 |
| 4 applyTaskEvent, applyRunEvent, applySessionEvent | public wrappers (first argument is EngineCtx, see FIX-REQUESTS.md) | EN-140, EN-141, EN-142 |
| 4 nested application with the open Tx | makeNestedApply, makeLaterApply, applyLater | EN-117, EN-138 |
| 4 same-transaction extra rows (merge.result, budget.exhausted) | applyTaskWithEvent, applyRunWithEvent | EN-181 |
| 4.1 buildGuardFacts | guard facts from rows | EN-113 |
| 4.1 selectTransition, evalGuard | in core (CO group); called by EN-114 to EN-116 | not here |
| 5 clear_wait_reason, set_wait_reason | clearWaitReason, setWaitReason | EN-118 |
| 5 set_needs_reason, 5.1 messages | needsMessage, setNeedsReason | EN-119 |
| 5 clear_needs_reason, clear_pause_reason, set_finished_at | simple patches | EN-120 |
| 5 set_pause_reason, reset_counters, bump_budget_if_budget_pause | patches | EN-121 |
| 5 attach_failure_output, append_format_reminder | tailChars and two effects | EN-122 |
| 5 attach_findings, record_findings | QA effects | EN-123 |
| 5 record_check_results, record_denials, record_question | recording effects | EN-124 |
| 5 record_limit_reset, pause_run_if_setting | limit effects | EN-125 |
| 5 insert_session_builder, close_session | insertSessionOfRole, insertSessionRow, settleSession | EN-126 |
| 5 create_worktree, append_memory_notes | ensureTaskWorktree, createWorktreeEffect, appendSessionNotes | EN-127 |
| 5 kill_session, cancel_all_tasks, kill_all_sessions | nested kill and cancel effects | EN-128 |
| 5 remove_worktree, delete_task_branch, checkpoint_commit | git POST effects | EN-129 |
| 5 insert_session_planner, reset_to_pre, abort_merge | marker effects | EN-130 |
| 5 run_exit_check, run_final_check, orchestrator_commit, create_run_branch (TX), open_pull_request (TX) | kickEffect and marker effects | EN-131 |
| 5 verify_ancestor | verifyMerged (PRE), recordMergedSha (TX) | EN-132 |
| 5 save_plan, create_tasks | plan effects | EN-133 |
| 5 set_session_budget, set_fast_test | approval effects | EN-134 |
| 5 promote_ready_tasks, create_fix_task, 15.3 fix contract | promoteReadyTasks, createFixTask, buildFixContract | EN-135 |
| 5 record_pid, set_outcome, set_exit_reason | session patch effects | EN-136 |
| 5 kill_process_group, classify_outcome | killProcessGroup, classifyOutcomeEffect | EN-137 |
| 5 effect name table (all 48 names) | EFFECT_REGISTRY | EN-138 |
| 5.2 format_cause texts | formatCause | EN-167 |
| 5.3 fatal_error case (1) | in dispatchPlannerSession and approvePlan | EN-174, EN-188 |
| 5.3 fatal_error case (2) | NOT BUILT (see Not covered) | none |
| 6 tick steps 1 to 9 | sleepGapStep, expireLimitWaits, autoResumeLimitPausedRuns, settleEndedStep, planningStep, readyInput and promoteStep, dispatchStep, jobsStep, budgetStep, completionStep, tick, freeSlots, setWait | EN-143, EN-144, EN-175, EN-146, EN-176, EN-177, EN-178, EN-179, EN-145 |
| 6 tick loop and kick | requestTick, startTickLoop | EN-180 |
| 7 planStage | planStage | EN-172 |
| 7 dispatchPlannerSession | dispatchPlannerSession | EN-174 |
| 7 processPlannerEnded | processPlannerEnded | EN-173 |
| 7 plan checks | validatePlanBody, validateReviewJson | EN-152 |
| 7 approvePlan, rejectPlan | approvePlan, ensureRunBranch, checkPlanProfiles, rejectPlan | EN-188, EN-187, EN-189 |
| 8.1 beginSession | beginSession | EN-147 |
| 8.2 launchSession steps 1 to 11 | launchSession and its step helpers | EN-166, EN-159, EN-160, EN-162, EN-163, EN-165, EN-158 |
| 8.2 step 4 prompt variables | buildBuilderVars, buildQaVars, buildPlannerVars, buildSessionVars, loadUniversal, readRepoInfo, resolveFastTest, formatList, orNone, readLatestResult, PROMPT_VAR_NAMES | EN-154, EN-155, EN-157, EN-158, EN-156, EN-148, EN-149, EN-153 |
| 8.2 step 10 result files | validateResultFile, validateVerdictFile, readSessionFiles, computeLimitMessage | EN-150, EN-151, EN-163 |
| 8.3 settle | settleSession effect, settle inside processEnded | EN-126, EN-171 |
| 8.4 and 11.2 rate_limit events | applyRateLimit | EN-161 |
| 8.5 processEnded, eventFor tables | processEnded, eventForBuilder, eventForQa, runQaGate, session end file | EN-171, EN-168, EN-169, EN-170, EN-164 |
| 8.5 reaped sessions (build_reaped, qa_reaped) | inside processEnded | EN-171, EN-195 |
| 9 checks job | runChecksJob, buildChecksFailureText, tailLines | EN-183, EN-182 |
| 10 merge job | runMergeJob | EN-184 |
| 11.1 limit hit | recordLimitReset, setWaitReason, pauseRunIfSetting, checkpointTask | EN-125, EN-118, EN-129 |
| 11.3 manual cap | pickProfile (core), used by dispatchStep | EN-176 |
| 11.4 auto-resume | expireLimitWaits, autoResumeLimitPausedRuns | EN-144 |
| 12 budget accounting | budgetStep, setSessionBudget, bumpBudget, createFixTask | EN-178, EN-134, EN-121, EN-135 |
| 13 controls | approvePlan, rejectPlan, pauseRun, resumeRun, cancelTask, skipTask, retryTask, cancelRun, openPullRequest, githubStatus, listMemoryNotes, readSessionLogTail | EN-188 to EN-194 |
| 14 sleep gap | sleepGapStep | EN-143 |
| 15.1 completion | completionStep | EN-178 |
| 15.2 final check job, PR retries | runFinalCheckJob, createPullRequest | EN-186, EN-185 |
| 16 reconcile steps 0 to 5 | acquireLock, reconcileSessions, reconcileTasks, housekeeping, reconcile | EN-198, EN-196, EN-197, EN-199 |
| 16 alive-and-ours, reap | isAliveAndOurs, reapSession | EN-195 |
| 17 log lines | engine.start, engine.stop, reconcile.step, tick.gap, tick.error, run.transition, task.transition, task.wait, session.begin, session.running, session.end, session.spawn_failed, session.kill, merge.start, merge.result, usage.updated, budget.exhausted, final.check, pr.found, pr.created, pr.failed, job.error | EN-199, EN-200, EN-196, EN-143, EN-179, EN-139, EN-145, EN-147, EN-166, EN-137, EN-184, EN-161, EN-178, EN-186, EN-185, EN-177 |
| 17 limit.hit, usage.updated events | limit.hit written by recordLimitReset, usage.updated by applyRateLimit | EN-125, EN-161 |
| 18 graceful shutdown | shutdown | EN-200 |
| COMPONENTS createEngine | createEngine, EngineApi | EN-201 |
| COMPONENTS prompts/*.md and universal-default.md | packaged files are copied by seed-map.json; EN-153 checks them against the placeholder table and the variable builders | EN-153 |

## Scenarios of engine-spec.md section 19 and where they are tested

| Scenario | Test files |
| --- | --- |
| 1 two independent tasks in parallel | steps/dispatch-step.test.ts, controls/approve-plan.test.ts |
| 2 dependency chain | promote-step.test.ts, effects/fix-promote-effects.test.ts |
| 3 exit check fails twice | jobs/run-checks-job.test.ts, apply-task-event.test.ts |
| 4 QA fails then passes | session/process-ended.test.ts, effects/findings-effects.test.ts |
| 5 merge conflict | jobs/run-merge-job.test.ts |
| 6 red fast test at merge | jobs/run-merge-job.test.ts |
| 7 limit hit | apply-task-event.test.ts, session/end-session.test.ts, limit-waits.test.ts |
| 8 crash during merging | reconcile/reconcile-tasks.test.ts (task left in merging), steps/jobs-step.test.ts (merge job restarts); journal recovery is inside GitOps.mergeTask (git package) |
| 9 crash during building | reconcile/reap-session.test.ts, session/process-ended.test.ts |
| 10 budget exhausted and resume | steps/budget-completion-steps.test.ts, controls/reject-pause-resume.test.ts |
| 11 cancel (task and run) | controls/cancel-skip-task.test.ts, controls/cancel-run.test.ts, apply-run-event.test.ts |
| 12 restart in each state | reconcile/reconcile-sessions.test.ts, reconcile/reconcile-tasks.test.ts, reconcile/reconcile.test.ts |
| 13 three timeouts then retry | session/end-session.test.ts, controls/retry-task.test.ts |
| 14 final check fails, fix round, PR | jobs/run-final-check-job.test.ts, jobs/create-pull-request.test.ts |
| 15 invalid result, free format retry | validate-result-file.test.ts, session/process-ended.test.ts |
| 16 permission blocked | session/process-ended.test.ts |
| 17 laptop sleeps | sleep-gap-step.test.ts |
| 18 planning with a review gap | session/plan-stage.test.ts, session/process-planner-ended.test.ts, session/dispatch-planner-session.test.ts |

## Not covered

- engine-spec.md 5.3 case (2): five `error` events with scope `tick:<runId>` within 600000 ms fire run `fatal_error`. No tick step is run-scoped in these cards, so there is nothing to count (proposal in FIX-REQUESTS.md).
- engine-spec.md 16 step 0: opening the database, applying migrations and checking `PRAGMA foreign_keys` belong to the store package (`createDb`); the engine receives an open `Db`.
- `selectTransition` and `evalGuard` (section 4.1) are core functions (CO group), only called by EN-114 to EN-116.
- The `check.result` log line of section 17 has no card; check rows and `check.recorded` events are written by EN-124.
- Scenario 8: journal recovery is inside `GitOps.mergeTask` (git package); the engine part is EN-197 and EN-177.
- End-to-end runs with the real git, store and adapter packages are integration cards (IN group).

## Cards

| Card | Title | Files | Covers |
| --- | --- | --- | --- |
| EN-100 | Engine shared types: EngineState, EngineCtx, effect types, constants | `src/engine-state.ts`, `src/effect-types.ts`, `src/engine-constants.ts` | createEngineState, ProcessOps, LiveSession, SessionHandle, EngineCtx, ApplyResult, EffectParams, EffectCtx, NestedApply, constants |
| EN-101 | Test harness: in-memory tables with snapshot and restore | `src/testing/fake-tables.ts` | test harness: FakeTables |
| EN-102 | Test harness: Reads over FakeTables | `src/testing/fake-reads.ts` | test harness: fake Reads |
| EN-103 | Test harness: FakeDb with transactions and compare-and-set | `src/testing/fake-db.ts` | test harness: FakeDb |
| EN-104 | Test harness: FakeClock, FakeRng, FakeLog | `src/testing/fake-clock.ts`, `src/testing/fake-rng.ts`, `src/testing/fake-log.ts` | test harness: clock, rng, log fakes |
| EN-105 | Test harness: FakeFs, FakeTimers, FakeProc | `src/testing/fake-fs.ts`, `src/testing/fake-timers.ts`, `src/testing/fake-proc.ts` | test harness: fs, timers, process fakes |
| EN-106 | Test harness: FakeAdapter and run-finish builders | `src/testing/fake-adapter.ts`, `src/testing/fake-finish.ts` | test harness: fake adapter |
| EN-107 | Test harness: FakeGit | `src/testing/fake-git.ts` | test harness: fake git |
| EN-108 | Test harness: FakeExit, FakePolicy, FakeMemory | `src/testing/fake-exit.ts`, `src/testing/fake-policy.ts`, `src/testing/fake-memory.ts` | test harness: fake exit, policy, memory |
| EN-109 | Test harness: FakeUsage, FakePrompts, FakeExec | `src/testing/fake-usage.ts`, `src/testing/fake-prompts.ts`, `src/testing/fake-exec.ts` | test harness: fake usage, prompts, exec |
| EN-110 | Test harness: seed helpers (seedRun, seedTask, seedSession, seedWorld) | `src/testing/seed.ts` | test harness: seed helpers |
| EN-111 | Test harness: createTestEnv, makeEffectCtx and makeHandle | `src/testing/test-env.ts`, `src/testing/make-effect-ctx.ts`, `src/testing/make-handle.ts` | test harness: createTestEnv, makeEffectCtx |
| EN-112 | run-effects, run-posts and CasFailure | `src/run-effects.ts`, `src/run-posts.ts`, `src/cas-failure.ts` | runEffect dispatch; POST closures wrapped in try/catch with error event; CasFailure |
| EN-113 | buildGuardFacts: facts for transition guards | `src/build-guard-facts.ts` | buildGuardFacts |
| EN-114 | applyTaskIn: one task transition inside an open transaction | `src/apply-task-in.ts` | applyTaskEvent core (task machine); T1 T3 compare-and-set |
| EN-115 | applyRunIn: one run transition inside an open transaction | `src/apply-run-in.ts` | applyRunEvent core (run machine) |
| EN-116 | applySessionIn: one session transition inside an open transaction | `src/apply-session-in.ts` | applySessionEvent core (session machine) |
| EN-117 | makeNestedApply and makeLaterApply | `src/make-nested-apply.ts`, `src/make-later-apply.ts` | NestedApply (same-transaction nested events); applyLater (own transaction + POST closures) |
| EN-118 | Effects clear_wait_reason and set_wait_reason | `src/effects/clear-wait-reason.ts`, `src/effects/set-wait-reason.ts` | effect clear_wait_reason; effect set_wait_reason |
| EN-119 | needsMessage and effect set_needs_reason | `src/needs-message.ts`, `src/effects/set-needs-reason.ts` | effect set_needs_reason; needs_you messages |
| EN-120 | Effects clear_needs_reason, clear_pause_reason, set_finished_at | `src/effects/clear-needs-reason.ts`, `src/effects/clear-pause-reason.ts`, `src/effects/set-finished-at.ts` | effect clear_needs_reason; effect clear_pause_reason; effect set_finished_at |
| EN-121 | Effects set_pause_reason, reset_counters, bump_budget_if_budget_pause | `src/effects/set-pause-reason.ts`, `src/effects/reset-counters.ts`, `src/effects/bump-budget.ts` | effect set_pause_reason; effect reset_counters; effect bump_budget_if_budget_pause |
| EN-122 | tailChars and effects attach_failure_output, append_format_reminder | `src/tail-chars.ts`, `src/effects/attach-failure-output.ts`, `src/effects/append-format-reminder.ts` | effect attach_failure_output; effect append_format_reminder |
| EN-123 | Effects attach_findings and record_findings | `src/effects/attach-findings.ts`, `src/effects/record-findings.ts` | effect attach_findings; effect record_findings |
| EN-124 | Effects record_check_results, record_denials, record_question | `src/effects/record-check-results.ts`, `src/effects/record-denials.ts`, `src/effects/record-question.ts` | effect record_check_results; effect record_denials; effect record_question |
| EN-125 | Effects record_limit_reset and pause_run_if_setting | `src/effects/record-limit-reset.ts`, `src/effects/pause-run-if-setting.ts` | effect record_limit_reset; effect pause_run_if_setting |
| EN-126 | insertSessionOfRole, effect insert_session_builder, effect close_session | `src/effects/insert-session-row.ts`, `src/effects/settle-session.ts` | effect insert_session_builder; effect close_session |
| EN-127 | ensureTaskWorktree (effect create_worktree) and effect append_memory_notes | `src/effects/ensure-task-worktree.ts`, `src/effects/append-session-notes.ts` | effect create_worktree; effect append_memory_notes |
| EN-128 | Effects kill_session, cancel_all_tasks, kill_all_sessions | `src/effects/kill-task-session.ts`, `src/effects/cancel-all-tasks.ts`, `src/effects/kill-all-sessions.ts` | effect kill_session; effect cancel_all_tasks; effect kill_all_sessions |
| EN-129 | Effects remove_worktree, delete_task_branch, checkpoint_commit | `src/effects/remove-task-worktree.ts`, `src/effects/delete-task-branch.ts`, `src/effects/checkpoint-task.ts` | effect remove_worktree; effect delete_task_branch; effect checkpoint_commit |
| EN-130 | Marker effects insert_session_planner, reset_to_pre, abort_merge | `src/effects/noop-planner-marker.ts`, `src/effects/noop-merge-cleanup.ts`, `src/effects/abort-merge-job.ts` | effect insert_session_planner (marker); effect reset_to_pre (marker); effect abort_merge (marker) |
| EN-131 | Effects run_exit_check, run_final_check, orchestrator_commit, create_run_branch, open_pull_request | `src/effects/kick-effect.ts`, `src/effects/commit-task-work.ts`, `src/effects/noop-pre-effect.ts` | effect run_exit_check; effect run_final_check; effect orchestrator_commit (marker); effects create_run_branch and open_pull_request (TX marker) |
| EN-132 | verifyMerged and effect verify_ancestor | `src/effects/verify-merged.ts`, `src/effects/record-merged-sha.ts` | effect verify_ancestor (PRE verifyMerged and TX merged_sha) |
| EN-133 | Effects save_plan and create_tasks | `src/effects/save-plan.ts`, `src/effects/create-tasks.ts` | effect save_plan; effect create_tasks |
| EN-134 | Effects set_session_budget and set_fast_test | `src/effects/set-session-budget.ts`, `src/effects/set-fast-test.ts` | effect set_session_budget; effect set_fast_test |
| EN-135 | Effects promote_ready_tasks and create_fix_task, buildFixContract | `src/effects/promote-ready-tasks.ts`, `src/build-fix-contract.ts`, `src/effects/create-fix-task.ts` | effect promote_ready_tasks; effect create_fix_task; fix task contract |
| EN-136 | Effects record_pid, set_outcome, set_exit_reason | `src/effects/record-pid.ts`, `src/effects/set-outcome.ts`, `src/effects/set-exit-reason.ts` | effect record_pid; effect set_outcome; effect set_exit_reason |
| EN-137 | Effects kill_process_group and classify_outcome | `src/effects/kill-process-group.ts`, `src/effects/classify-outcome-effect.ts` | effect kill_process_group; effect classify_outcome |
| EN-138 | EFFECT_REGISTRY and applyLater | `src/effects/effect-registry.ts`, `src/apply-later.ts` | effect registry (all 48 effect names); applyLater |
| EN-139 | logTransition: log lines after a committed transition | `src/log-transition.ts` | logging: task.transition, run.transition, session.running, session.end |
| EN-140 | applyTaskEvent: public task transition (synchronous) | `src/apply-task-event.ts` | applyTaskEvent |
| EN-141 | applyRunEvent: public run transition (synchronous) | `src/apply-run-event.ts` | applyRunEvent |
| EN-142 | applySessionEvent: public session transition (synchronous) | `src/apply-session-event.ts` | applySessionEvent |
| EN-143 | sleepGapStep: tick step 1, extend deadlines after a sleep | `src/sleep-gap-step.ts` | sleep-gap detection (tick step 1) |
| EN-144 | expireLimitWaits and autoResumeLimitPausedRuns (tick step 2) | `src/expire-limit-waits.ts`, `src/auto-resume-limit-paused-runs.ts` | limit wait expiry (tick step 2); auto-resume of runs paused for a limit |
| EN-145 | setWait and freeSlots | `src/set-wait.ts`, `src/free-slots.ts` | task wait fields (setWait); slot computation |
| EN-146 | readyInput and promoteStep (tick step 5) | `src/ready-input.ts`, `src/promote-step.ts` | readyInput; promote (tick step 5) |
| EN-147 | beginSession: first phase of a session (synchronous) | `src/begin-session.ts` | beginSession (8.1) |
| EN-148 | formatList and orNone for prompt variables | `src/prompt-vars/format-list.ts` | prompt variable list formatting |
| EN-149 | readLatestResult: newest saved builder result of a task number | `src/read-latest-result.ts` | dependency and QA summaries source |
| EN-150 | validateResultFile: check the builder result.json | `src/validate-result-file.ts` | result file validation (result.schema.json) |
| EN-151 | validateVerdictFile: check the QA verdict.json | `src/validate-verdict-file.ts` | verdict file validation (verdict.schema.json) |
| EN-152 | validatePlanBody and validateReviewJson | `src/validate-plan-body.ts`, `src/validate-review-json.ts` | plan validation (shape + semantic checks); review json validation |
| EN-153 | PROMPT_VAR_NAMES: the variable names of each prompt kind | `src/prompt-vars/prompt-var-names.ts` | prompts/* templates and universal-default.md (packaged, checked against the placeholder table) |
| EN-154 | buildBuilderVars: the 21 prompt variables of a builder session | `src/prompt-vars/build-builder-vars.ts` | prompt variables: builder |
| EN-155 | buildQaVars: the 16 prompt variables of a QA session | `src/prompt-vars/build-qa-vars.ts` | prompt variables: qa |
| EN-156 | readRepoInfo and resolveFastTest | `src/prompt-vars/read-repo-info.ts`, `src/prompt-vars/resolve-fast-test.ts` | planner repo_files and readme sources; fast_test resolution |
| EN-157 | buildPlannerVars: variables of the planner, review and revise prompts | `src/prompt-vars/build-planner-vars.ts` | prompt variables: planner, plan_review, plan_revise |
| EN-158 | loadUniversal and buildSessionVars | `src/prompt-vars/load-universal.ts`, `src/prompt-vars/build-session-vars.ts` | universal instructions source; prompt variables dispatch by kind |
| EN-159 | prepareSessionDir: clean out files and write the context pack | `src/prepare-session-dir.ts` | launchSession steps 2 and 3 |
| EN-160 | buildRunRequest: the RunRequest for the adapter | `src/build-run-request.ts` | launchSession step 6 |
| EN-161 | applyRateLimit: store account utilization from rate_limit events | `src/apply-rate-limit.ts` | rate_limit events (11.2) |
| EN-162 | createEventSink: buffer and flush session events to the log file | `src/session-event-sink.ts` | launchSession step 8 (event streaming) |
| EN-163 | readSessionFiles and computeLimitMessage | `src/read-session-files.ts`, `src/limit-message.ts` | launchSession step 10 (result file, limit message) |
| EN-164 | Session end file and readJsonFile | `src/session-end-file.ts`, `src/read-json-file.ts` | session end details persisted for processEnded |
| EN-165 | endSession and makeSpawnFailureFinish: classify and apply the end of a session | `src/end-session.ts`, `src/spawn-failure-finish.ts` | launchSession step 11 (classify and end) |
| EN-166 | launchSession: second phase of a session (spawn, stream, finish) | `src/launch-session.ts` | launchSession (8.2) |
| EN-167 | formatCause: texts for an incomplete session | `src/format-cause.ts` | format_cause texts (5.2) |
| EN-168 | eventForBuilder: task event and parameters for an ended builder session | `src/event-for-builder.ts` | eventFor mapping: builder |
| EN-169 | eventForQa: task event and parameters for an ended QA session | `src/event-for-qa.ts` | eventFor mapping: qa |
| EN-170 | runQaGate: commit QA work and check that only new test files were added | `src/run-qa-gate.ts` | QA pre-step: finalCommit, diffStatusSince, qaScopeCheck |
| EN-171 | processEnded: map an ended session to its task event | `src/process-ended.ts` | processEnded (8.5); reaped sessions (build_reaped, qa_reaped) |
| EN-172 | planStage: next action for a planning run | `src/plan-stage.ts` | planStage (section 7) |
| EN-173 | processPlannerEnded: apply the end of a planner-role session | `src/process-planner-ended.ts` | processPlannerEnded (section 7) |
| EN-174 | dispatchPlannerSession: start the next planning session or finish planning | `src/dispatch-planner-session.ts` | dispatchPlannerSession (section 7); fatal_error for repo_not_found and auth (5.3 case 1) |
| EN-175 | settleEndedStep and planningStep (tick steps 3 and 4) | `src/settle-ended-step.ts`, `src/planning-step.ts` | tick step 3 (settle ended sessions); tick step 4 (planning runs) |
| EN-176 | dispatchStep: tick step 6, start builder and QA sessions | `src/dispatch-step.ts` | tick step 6 (dispatch) |
| EN-177 | startJob and jobsStep (tick step 7) | `src/start-job.ts`, `src/jobs-step.ts` | fire-and-forget jobs; tick step 7 (jobs) |
| EN-178 | budgetStep and completionStep (tick steps 8 and 9) | `src/budget-step.ts`, `src/completion-step.ts` | tick step 8 (budget pause); tick step 9 (completion) |
| EN-179 | tick: the nine-step scheduling pass | `src/tick.ts` | tick (section 6); step isolation: every step in try/catch with tick.error |
| EN-180 | requestTick and startTickLoop | `src/request-tick.ts`, `src/start-tick-loop.ts` | kick() scheduling; tick loop every tick_interval_ms |
| EN-181 | applyTaskWithEvent and applyRunWithEvent | `src/apply-task-with-event.ts`, `src/apply-run-with-event.ts` | event written in the same transaction as the transition (merge.result, budget.exhausted) |
| EN-182 | tailLines and buildChecksFailureText | `src/tail-lines.ts`, `src/build-failure-text.ts` | failure_text of the checks job |
| EN-183 | runChecksJob: commit, run the exit checks, apply checks_pass or checks_fail | `src/run-checks-job.ts` | run-checks-job (9.2) |
| EN-184 | runMergeJob: serial merge of one task into the run branch | `src/run-merge-job.ts` | run-merge-job (section 10) |
| EN-185 | createPullRequest: find, push and create the pull request idempotently | `src/create-pull-request.ts` | openPullRequest PRE steps (15.2 step 3) |
| EN-186 | runFinalCheckJob: final test run, pull request, fix rounds | `src/run-final-check-job.ts` | run-final-check-job (15.2); PR retries with delays; fix rounds (final_check_fail) |
| EN-187 | checkPlanProfiles: profile requirements for approving a plan | `src/controls/check-plan-profiles.ts` | plan_valid: profile conditions (approvePlan step 2) |
| EN-188 | approvePlan and ensureRunBranch | `src/controls/approve-plan.ts`, `src/controls/ensure-run-branch.ts` | approvePlan (section 7); effect create_run_branch (PRE ensureRunBranch); fatal_error for repo_not_found and auth while approving (5.3 case 1) |
| EN-189 | Controls rejectPlan, pauseRun, resumeRun | `src/controls/reject-plan.ts`, `src/controls/pause-run.ts`, `src/controls/resume-run.ts` | rejectPlan; pauseRun; resumeRun |
| EN-190 | Controls cancelTask and skipTask | `src/controls/end-task-control.ts`, `src/controls/cancel-task.ts`, `src/controls/skip-task.ts` | cancelTask; skipTask |
| EN-191 | Control retryTask | `src/controls/retry-task.ts` | retryTask |
| EN-192 | Control cancelRun | `src/controls/cancel-run.ts` | cancelRun (section 13) |
| EN-193 | Control openPullRequest | `src/controls/open-pull-request.ts` | openPullRequest |
| EN-194 | githubStatus, listMemoryNotes, readSessionLogTail | `src/controls/github-status.ts`, `src/controls/list-memory-notes.ts`, `src/controls/read-session-log-tail.ts` | githubStatus; listMemoryNotes; readSessionLogTail |
| EN-195 | isAliveAndOurs and reapSession | `src/reap-session.ts` | alive-and-ours test and reap (section 16) |
| EN-196 | reconcileSessions: reap every open session at startup | `src/reconcile-sessions.ts` | reconcile rows R1, R2, R8, R15, R16, R19 |
| EN-197 | reconcileTasks: orphaned building tasks and leftover worktrees | `src/reconcile-tasks.ts` | reconcile rows R4, R12, R13 (R5 to R11, R14, R17, R18: nothing to change) |
| EN-198 | acquireLock, releaseLock and housekeeping | `src/acquire-lock.ts`, `src/release-lock.ts`, `src/housekeeping.ts` | service lock (section 16 step 0, section 18 step 6); housekeeping (section 16 step 4) |
| EN-199 | reconcile: startup reconcile | `src/reconcile.ts` | startup reconcile (section 16) |
| EN-200 | shutdown: graceful stop | `src/shutdown.ts` | graceful shutdown (section 18) |
| EN-201 | createEngine: the EngineApi | `src/create-engine.ts` | createEngine / EngineApi |
