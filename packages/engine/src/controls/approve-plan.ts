import type { ControlResult } from '@orch/core/ports';
import type { PlanId, RunId } from '@orch/core/types';
import type { EngineCtx } from '../engine-state';
import { applyLater } from '../apply-later';
import { validatePlanBody } from '../validate-plan-body';
import { readRepoInfo } from '../prompt-vars/read-repo-info';
import { resolveFastTest } from '../prompt-vars/resolve-fast-test';
import { checkPlanProfiles } from './check-plan-profiles';
import { ensureRunBranch } from './ensure-run-branch';

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function approvePlan(ctx: EngineCtx, runId: RunId, planId: PlanId): Promise<ControlResult> {
  const read = ctx.deps.db.read;
  const run = read.getRun(runId);
  if (run === null) return { ok: false, code: 'not_found', message: 'run not found: ' + runId };
  const plans = read.listPlans(runId);
  const plan = plans.find((p) => p.id === planId);
  if (plan === undefined) return { ok: false, code: 'not_found', message: 'plan not found: ' + planId };

  const latest = Math.max(...plans.map((p) => p.version));
  if (run.state !== 'awaiting_approval' || plan.approved_at !== null || plan.version !== latest) {
    return { ok: false, code: 'conflict_state', message: 'plan cannot be approved in the current state' };
  }

  const validated = validatePlanBody(plan.body);
  const policy = read.getRepoPolicy(run.repo);
  const errors: string[] = [
    ...(validated.ok ? [] : validated.errors),
    ...checkPlanProfiles({
      profiles: read.listProfiles(),
      accounts: read.listAccounts(),
      disallowed_models: read.getSettings().disallowed_models,
    }),
    ...(policy !== null && policy.require_ticket && (run.ticket === null || run.ticket.trim() === '')
      ? ['a ticket is required for this repository']
      : []),
  ];
  if (errors.length > 0) return { ok: false, code: 'plan_invalid', message: 'plan is not valid', errors };

  const hasConfigured = (policy !== null && policy.test_argv !== null) || read.getSettings().fast_test !== null;
  let info = { files: [] as string[], readme: null as string | null, package_json: null as object | null };
  if (!hasConfigured) {
    try {
      info = await readRepoInfo(ctx, run);
    } catch (e) {
      return { ok: false, code: 'git_error', message: errText(e) };
    }
  }
  const fast = resolveFastTest(ctx, run, info);
  if (!fast.ok) return { ok: false, code: 'no_test_command', message: fast.error };

  try {
    await ensureRunBranch(ctx, runId);
  } catch (e) {
    const kind = (e as { kind?: unknown } | null)?.kind;
    if (kind === 'repo_not_found' || kind === 'auth') {
      await applyLater(ctx).run(runId, 'fatal_error', { expected_from: 'awaiting_approval' });
    }
    return { ok: false, code: 'git_error', message: errText(e) };
  }

  const r = await applyLater(ctx).run(runId, 'approve', {
    expected_from: 'awaiting_approval',
    params: { plan_valid: true, fast_test: fast.argv },
  });
  if (!r.applied) return { ok: false, code: 'conflict_state', message: 'run state changed during approval' };
  ctx.kick();
  return { ok: true };
}
