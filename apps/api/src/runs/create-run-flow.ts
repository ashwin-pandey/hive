import { TaskState } from '@orch/core/enums';
import type { Preset } from '@orch/core/enums';
import type { Run, RunId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
// The built-in 'util' pattern in eslint.config.js also matches the local ../util directory (false positive).
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { makeId } from '../util/make-id';
import { runView } from '../views/run-view';
import { hasRoleCoverage } from './has-role-coverage';

export interface CreateRunInput {
  body: { repo: string; base_branch?: string | undefined; goal: string; ticket?: string | null | undefined; preset?: Preset | undefined };
  key: string;
  hash: string;
}
export interface CreateRunResult { status: number; bodyText: string; replay: boolean; runId: string | null }

export async function createRunFlow(deps: Pick<ApiDeps, 'db' | 'engine' | 'clock' | 'rng' | 'config' | 'permissions'>, input: CreateRunInput): Promise<CreateRunResult> {
  const now = deps.clock.now();
  const retentionMs = deps.config.retention.idempotency_hours * 3600000;
  const record = deps.db.read.getIdempotency(input.key);
  if (record !== null && record.created_at >= now - retentionMs) {
    if (record.request_hash !== input.hash) {
      throw new ApiError('idempotency_mismatch', 'The Idempotency-Key was already used with a different request body.');
    }
    return { status: record.response_status, bodyText: record.response_body, replay: true, runId: record.run_id };
  }
  const gh = await deps.engine.githubStatus();
  if (!gh.ok) throw new ApiError('gh_not_authenticated', 'gh auth status failed. Run gh auth login in a terminal, then retry.', { retry_after_s: 10 });
  if (deps.db.read.countActiveRuns() >= deps.config.limits.max_active_runs) {
    throw new ApiError('cap_reached', `There are already ${deps.config.limits.max_active_runs} active runs. Finish or cancel one, then retry.`, { retry_after_s: 30 });
  }
  const { repo, goal } = input.body;
  const access = await deps.engine.checkRepoAccess(repo);
  if (!access.ok) {
    throw new ApiError('validation_failed', access.message, { fields: [{ field: 'repo', message: access.message }] });
  }
  const baseBranch = input.body.base_branch ?? 'main';
  const ticket = input.body.ticket ?? null;
  const policy = deps.db.read.getRepoPolicy(repo);
  const requireTicket = policy !== null ? policy.require_ticket : repo.split('/')[0] === 'solarsquare';
  if (requireTicket && ticket === null) {
    throw new ApiError('ticket_required', 'This repository requires a ticket.', { fields: [{ field: 'ticket', message: 'A ticket is required for this repository.' }] });
  }
  if (!hasRoleCoverage(deps.db.read.listProfiles(), deps.db.read.listAccounts(), deps.db.read.getSettings().disallowed_models)) {
    throw new ApiError('profile_missing_role', 'Profiles must cover planner, builder and qa, and a qa profile must differ from a builder profile.', {
      fields: [{ field: 'profiles', message: 'Add active profiles on a connected account for planner, builder and qa.' }],
    });
  }
  const id = makeId('r-', 6, deps.rng, (candidate) => deps.db.read.getRun(candidate as RunId) !== null) as RunId;
  const run: Run = {
    id, repo, base_branch: baseBranch, run_branch: `orch/${id}/run`, goal, project_kind: 'existing', state: 'planning', pause_reason: null,
    ticket, preset: input.body.preset ?? deps.permissions?.get().default_preset ?? 'strict', session_budget: null, fast_test: null, fix_rounds: 0, pr_url: null, guidance: null,
    created_at: now, updated_at: now, approved_at: null, finished_at: null,
  };
  const zeroCounts = Object.fromEntries(TaskState.map((s) => [s, 0])) as Record<TaskState, number>;
  const bodyText = JSON.stringify(runView(run, zeroCounts, 0));
  deps.db.tx((t) => {
    t.deleteIdempotencyBefore(now - retentionMs);
    t.insertRun(run);
    t.insertEvent({ run_id: id, task_id: null, session_id: null, ts: now, kind: 'run.created', payload: { repo, base_branch: baseBranch, goal, ticket, preset: run.preset } });
    t.insertIdempotency({ key: input.key, request_hash: input.hash, run_id: id, response_status: 201, response_body: bodyText, created_at: now });
  });
  deps.engine.kick();
  return { status: 201, bodyText, replay: false, runId: id };
}
