import type { Argv, Plan, Run } from '@orch/core/types';
import type { EngineCtx, SessionHandle } from '../engine-state';
import { buildBuilderVars } from './build-builder-vars';
import { buildPlannerVars } from './build-planner-vars';
import { describeBuilders, describeCommands } from './describe-builders';
import { buildQaVars } from './build-qa-vars';
import { loadUniversal } from './load-universal';
import { readRepoInfo } from './read-repo-info';
import type { RepoInfo } from './read-repo-info';
import { resolveFastTest } from './resolve-fast-test';

type PlannerKind = 'planner' | 'plan_review' | 'plan_revise';

interface ReviewFile { gaps?: string[] }

/** Compact JSON of a file holding JSON text (`JSON.stringify(JSON.parse(text))`), or null when the file is missing. */
async function compactJsonFile(ctx: EngineCtx, path: string): Promise<string | null> {
  const { fs } = ctx.deps;
  if (!(await fs.exists(path))) return null;
  return JSON.stringify(JSON.parse(await fs.readFile(path)));
}

/** The planner-role variables (planner, plan_review, plan_revise) for the run of the handle. */
async function buildPlannerRoleVars(
  ctx: EngineCtx,
  h: SessionHandle,
  kind: PlannerKind,
  universal: string,
): Promise<Record<string, string>> {
  const { run } = h;
  const { db, fs, paths } = ctx.deps;

  const info = await readRepoInfo(ctx, run);
  const fastArgv: Argv = run.fast_test ?? resolveOrThrow(ctx, run, info);

  const dir = paths.planDir(run.id);
  const candidate = await compactJsonFile(ctx, `${dir}/candidate.json`);
  const reviewPath = `${dir}/review.json`;
  const review: ReviewFile | null = (await fs.exists(reviewPath))
    ? (JSON.parse(await fs.readFile(reviewPath)) as ReviewFile)
    : null;

  let plan_json: string | null = null;
  let gaps: string[] = [];
  let user_guidance: string | null = null;

  if (kind === 'planner') {
    user_guidance = run.guidance;
  } else if (kind === 'plan_review') {
    if (candidate === null) throw new Error('candidate.json missing');
    plan_json = candidate;
  } else {
    if (candidate !== null) {
      plan_json = candidate;
    } else {
      const latest: Plan | null = db.read.getLatestPlan(run.id);
      if (latest === null) throw new Error('no plan to revise');
      plan_json = JSON.stringify(latest.body);
    }
    if (review !== null && (review.gaps?.length ?? 0) > 0) {
      gaps = review.gaps ?? [];
    } else {
      user_guidance = run.guidance;
    }
  }

  return buildPlannerVars(kind, {
    universal,
    run,
    fast_test: fastArgv,
    repo_files: info.files,
    readme: info.readme,
    plan_json,
    gaps,
    user_guidance,
    builder_models: describeBuilders(db.read.listProfiles(), db.read.listAccounts()),
    builder_commands: describeCommands(ctx.deps.policy.allowedCommands?.(run.preset) ?? []),
  });
}

/** Fast test argv of a run without its own fast_test; throws `no_test_command` when none can be resolved. */
function resolveOrThrow(ctx: EngineCtx, run: Run, info: RepoInfo): Argv {
  const fast = resolveFastTest(ctx, run, info);
  if (!fast.ok) throw new Error('no_test_command');
  return fast.argv;
}

/** The prompt variables of any session handle: builder, qa, or one of the planner kinds (null counts as planner). */
export async function buildSessionVars(ctx: EngineCtx, h: SessionHandle): Promise<Record<string, string>> {
  const universal = await loadUniversal(ctx);
  const kind = h.kind ?? 'planner';
  if (kind === 'builder') return buildBuilderVars(ctx, h, universal);
  if (kind === 'qa') return buildQaVars(ctx, h, universal);
  return buildPlannerRoleVars(ctx, h, kind, universal);
}
