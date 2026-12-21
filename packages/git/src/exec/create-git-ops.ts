import type { GitOps, GitOpsDeps } from '@orch/core/ports';
import { addPlanWorktree } from './add-plan-worktree';
import { addWorktree } from './add-worktree';
import { checkpointCommit } from './checkpoint-commit';
import { checkRepoAccess } from './check-repo-access';
import { cleanupRun } from './cleanup-run';
import { createGitContext } from './create-git-context';
import { createPr } from './create-pr';
import { createRunBranch } from './create-run-branch';
import { deleteRemoteBranch } from './delete-remote-branch';
import { deleteTaskBranch } from './delete-task-branch';
import { discardUntracked } from './discard-untracked';
import { diffNames } from './diff-names';
import { diffStatusSince } from './diff-status-since';
import { ensureBare } from './ensure-bare';
import { fetchBase } from './fetch-base';
import { findPr } from './find-pr';
import { finalCommit } from './final-commit';
import { ghAuthStatus } from './gh-auth-status';
import { isAncestor } from './is-ancestor';
import { mergeTask } from './merge-task';
import { prepareMergeWorktree } from './prepare-merge-worktree';
import { pushRun } from './push-run';
import { removeWorktree } from './remove-worktree';
import { resolveRef } from './resolve-ref';

export function createGitOps(deps: GitOpsDeps): GitOps {
  const ctx = createGitContext(deps);
  return {
    ensureBare: (repo) => ensureBare(ctx, repo),
    fetchBase: (repo, base) => fetchBase(ctx, repo, base),
    createRunBranch: (runId, baseSha) => createRunBranch(ctx, runId, baseSha),
    prepareMergeWorktree: (runId) => prepareMergeWorktree(ctx, runId),
    addPlanWorktree: (runId, fromRef) => addPlanWorktree(ctx, runId, fromRef),
    addWorktree: (taskId, branch, fromRef) => addWorktree(ctx, taskId, branch, fromRef),
    removeWorktree: (taskId) => removeWorktree(ctx, taskId),
    deleteTaskBranch: (taskId) => deleteTaskBranch(ctx, taskId),
    cleanupRun: (runId) => cleanupRun(ctx, runId),
    resolveRef: (runId, ref) => resolveRef(ctx, runId, ref),
    diffNames: (taskId) => diffNames(ctx, taskId),
    discardUntracked: (taskId, keep) => discardUntracked(ctx, taskId, keep),
    diffStatusSince: (taskId, sinceSha) => diffStatusSince(ctx, taskId, sinceSha),
    finalCommit: (taskId, message, allowEmpty) => finalCommit(ctx, taskId, message, allowEmpty),
    checkpointCommit: (taskId) => checkpointCommit(ctx, taskId),
    mergeTask: (runId, taskBranch, fastTest) => mergeTask(ctx, runId, taskBranch, fastTest),
    isAncestor: (ancestor, descendant, runId) => isAncestor(ctx, ancestor, descendant, runId),
    pushRun: (runId) => pushRun(ctx, runId),
    deleteRemoteBranch: (branch) => deleteRemoteBranch(ctx, branch),
    findPr: (runId) => findPr(ctx, runId),
    createPr: (runId, title, body) => createPr(ctx, runId, title, body),
    ghAuthStatus: () => ghAuthStatus(ctx),
    checkRepoAccess: (repo) => checkRepoAccess(ctx, repo),
  };
}
