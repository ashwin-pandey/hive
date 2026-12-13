import type { EffectRegistry } from '../run-effects';
import { clearWaitReason } from './clear-wait-reason';
import { setWaitReason } from './set-wait-reason';
import { clearNeedsReason } from './clear-needs-reason';
import { setNeedsReason } from './set-needs-reason';
import { createWorktreeEffect } from './ensure-task-worktree';
import { insertSessionRow } from './insert-session-row';
import { noopPlannerMarker } from './noop-planner-marker';
import { settleSession } from './settle-session';
import { commitTaskWork } from './commit-task-work';
import { appendSessionNotes } from './append-session-notes';
import { kickEffect } from './kick-effect';
import { recordCheckResults } from './record-check-results';
import { appendFormatReminder } from './append-format-reminder';
import { attachFailureOutput } from './attach-failure-output';
import { attachFindings } from './attach-findings';
import { recordFindings } from './record-findings';
import { checkpointTask } from './checkpoint-task';
import { recordLimitReset } from './record-limit-reset';
import { pauseRunIfSetting } from './pause-run-if-setting';
import { recordDenials } from './record-denials';
import { recordQuestion } from './record-question';
import { recordMergedSha } from './record-merged-sha';
import { removeTaskWorktree } from './remove-task-worktree';
import { deleteTaskBranch } from './delete-task-branch';
import { noopMergeCleanup } from './noop-merge-cleanup';
import { abortMergeJob } from './abort-merge-job';
import { killTaskSession } from './kill-task-session';
import { resetCounters } from './reset-counters';
import { savePlan } from './save-plan';
import { noopPreEffect } from './noop-pre-effect';
import { createTasks } from './create-tasks';
import { setSessionBudget } from './set-session-budget';
import { setFastTest } from './set-fast-test';
import { promoteReadyTasks } from './promote-ready-tasks';
import { setPauseReason } from './set-pause-reason';
import { clearPauseReason } from './clear-pause-reason';
import { bumpBudget } from './bump-budget';
import { createFixTask } from './create-fix-task';
import { setFinishedAt } from './set-finished-at';
import { cancelAllTasks } from './cancel-all-tasks';
import { killAllSessions } from './kill-all-sessions';
import { recordPid } from './record-pid';
import { killProcessGroup } from './kill-process-group';
import { setOutcome } from './set-outcome';
import { setExitReason } from './set-exit-reason';
import { classifyOutcomeEffect } from './classify-outcome-effect';

export const EFFECT_REGISTRY: EffectRegistry = {
  clear_wait_reason: clearWaitReason,
  set_wait_reason: setWaitReason,
  clear_needs_reason: clearNeedsReason,
  set_needs_reason: setNeedsReason,
  create_worktree: createWorktreeEffect,
  insert_session_builder: insertSessionRow,
  insert_session_planner: noopPlannerMarker,
  close_session: settleSession,
  orchestrator_commit: commitTaskWork,
  append_memory_notes: appendSessionNotes,
  run_exit_check: kickEffect,
  record_check_results: recordCheckResults,
  append_format_reminder: appendFormatReminder,
  attach_failure_output: attachFailureOutput,
  attach_findings: attachFindings,
  record_findings: recordFindings,
  checkpoint_commit: checkpointTask,
  record_limit_reset: recordLimitReset,
  pause_run_if_setting: pauseRunIfSetting,
  record_denials: recordDenials,
  record_question: recordQuestion,
  verify_ancestor: recordMergedSha,
  remove_worktree: removeTaskWorktree,
  delete_task_branch: deleteTaskBranch,
  reset_to_pre: noopMergeCleanup,
  abort_merge: abortMergeJob,
  kill_session: killTaskSession,
  reset_counters: resetCounters,
  save_plan: savePlan,
  create_run_branch: noopPreEffect,
  create_tasks: createTasks,
  set_session_budget: setSessionBudget,
  set_fast_test: setFastTest,
  promote_ready_tasks: promoteReadyTasks,
  set_pause_reason: setPauseReason,
  clear_pause_reason: clearPauseReason,
  bump_budget_if_budget_pause: bumpBudget,
  run_final_check: kickEffect,
  create_fix_task: createFixTask,
  open_pull_request: noopPreEffect,
  set_finished_at: setFinishedAt,
  cancel_all_tasks: cancelAllTasks,
  kill_all_sessions: killAllSessions,
  record_pid: recordPid,
  kill_process_group: killProcessGroup,
  set_outcome: setOutcome,
  set_exit_reason: setExitReason,
  classify_outcome: classifyOutcomeEffect,
};
