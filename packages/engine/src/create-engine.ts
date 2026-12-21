import type { EngineApi, EngineDeps } from '@orch/core/ports';
import { createEngineState } from './engine-state';
import type { EngineCtx, ProcessOps } from './engine-state';
import { requestTick } from './request-tick';
import { startTickLoop } from './start-tick-loop';
import { reconcile } from './reconcile';
import { shutdown } from './shutdown';
import { approvePlan } from './controls/approve-plan';
import { rejectPlan } from './controls/reject-plan';
import { pauseRun } from './controls/pause-run';
import { resumeRun } from './controls/resume-run';
import { cancelRun } from './controls/cancel-run';
import { cancelTask } from './controls/cancel-task';
import { skipTask } from './controls/skip-task';
import { retryTask } from './controls/retry-task';
import { openPullRequest } from './controls/open-pull-request';
import { githubStatus } from './controls/github-status';
import { checkRepoAccess } from './controls/check-repo-access';
import { listMemoryNotes } from './controls/list-memory-notes';
import { listAccountModels } from './controls/list-account-models';
import { readSessionLogTail } from './controls/read-session-log-tail';

export interface EngineOpts {
  pid?: number;
  serviceName?: string;
  version?: string;
}

export function createEngine(deps: EngineDeps, opts: EngineOpts = {}): EngineApi {
  const pid = opts.pid ?? process.pid;
  const serviceName = opts.serviceName ?? 'orch';
  const version = opts.version ?? '0.1.0';
  const ctx: EngineCtx = {
    deps,
    state: createEngineState((deps as EngineDeps & { proc?: ProcessOps }).proc),
    kick: () => requestTick(ctx),
  };

  return {
    async start() {
      const r = await reconcile(ctx, { pid, serviceName, version });
      if (!r.ok) throw new Error(r.message);
      startTickLoop(ctx);
    },
    async stop() {
      await shutdown(ctx, 'stop');
    },
    kick: () => requestTick(ctx),
    approvePlan: (runId, planId) => approvePlan(ctx, runId, planId),
    rejectPlan: (runId, guidance) => rejectPlan(ctx, runId, guidance),
    pauseRun: (runId) => pauseRun(ctx, runId),
    resumeRun: (runId) => resumeRun(ctx, runId),
    cancelRun: (runId) => cancelRun(ctx, runId),
    cancelTask: (taskId) => cancelTask(ctx, taskId),
    skipTask: (taskId) => skipTask(ctx, taskId),
    retryTask: (taskId, guidance) => retryTask(ctx, taskId, guidance),
    openPullRequest: (runId) => openPullRequest(ctx, runId),
    githubStatus: () => githubStatus(ctx),
    checkRepoAccess: (repo) => checkRepoAccess(ctx, repo),
    listMemoryNotes: (runId) => listMemoryNotes(ctx, runId),
    listAccountModels: (accountId) => listAccountModels(ctx, accountId),
    readSessionLogTail: (sessionId, tailLines) => readSessionLogTail(ctx, sessionId, tailLines),
  };
}
