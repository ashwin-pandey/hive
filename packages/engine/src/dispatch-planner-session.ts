import type { Run } from '@orch/core/types';
import { pickProfile } from '@orch/core/scheduler/pick-profile';
import type { EngineCtx } from './engine-state';
import { applyLater } from './apply-later';
import { beginSession } from './begin-session';
import { launchSession } from './launch-session';
import { planStage } from './plan-stage';
import { checkRepoAccess } from './controls/check-repo-access';

async function readJson(ctx: EngineCtx, path: string): Promise<unknown> {
  try {
    return JSON.parse(await ctx.deps.fs.readFile(path));
  } catch {
    return null;
  }
}

function asReview(v: unknown): { gaps: string[]; ok: boolean; skipped?: true } | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as { gaps?: unknown; ok?: unknown };
  if (!Array.isArray(r.gaps) || typeof r.ok !== 'boolean') return null;
  return v as { gaps: string[]; ok: boolean; skipped?: true };
}

/** Finishes planning or starts the next planner/reviewer/reviser session. True only when a session was started. */
export async function dispatchPlannerSession(ctx: EngineCtx, run: Run): Promise<boolean> {
  const { db, fs, git, paths, clock, log, config } = ctx.deps;
  const open = db.read.listSessions({ run_id: run.id, role: 'planner' });
  if (open.some((s) => s.state === 'starting' || s.state === 'running' || s.state === 'ended')) return false;

  const dir = paths.planDir(run.id);
  let files: string[] = [];
  try {
    files = await fs.readdir(dir);
  } catch {
    files = [];
  }
  const review = files.includes('review.json') ? asReview(await readJson(ctx, `${dir}/review.json`)) : null;
  const stage = planStage({ files, review, latest_plan: db.read.getLatestPlan(run.id) !== null });

  if (stage.action === 'ready') {
    const body = await readJson(ctx, `${dir}/candidate.json`);
    const r = await applyLater(ctx).run(run.id, 'plan_ready', {
      expected_from: 'planning',
      params: { plan_body: body },
    } as never);
    if (r.applied) {
      for (const f of files) {
        if (f === 'candidate.json' || f === 'review.json' || f === 'revised.flag' || f.startsWith('kind-')) {
          await fs.rm(`${dir}/${f}`, { force: true });
        }
      }
      db.tx((t) => {
        t.updateRun(run.id, r.to as never, { guidance: null });
      });
    }
    return false;
  }

  const pick = pickProfile({
    role: 'planner',
    builder_profile_id: null,
    profiles: db.read.listProfiles(),
    accounts: db.read.listAccounts(),
    sessions: db.read.listSessionsForScheduling(),
    disallowed_models: db.read.getSettings().disallowed_models,
    park_threshold: db.read.getSettings().park_threshold,
    window_ms: config.scheduler.session_window_ms,
    now: clock.now(),
  });
  if (!pick.ok) return false;

  try {
    await git.ensureBare(run.repo);
    await git.fetchBase(run.repo, run.base_branch);
  } catch (error) {
    const kind = (error as { kind?: unknown } | null)?.kind;
    if (kind === 'repo_not_found' || kind === 'auth') {
      const why = (await checkRepoAccess(ctx, run.repo)) as { ok: boolean; message?: string };
      db.tx((t) => {
        t.insertEvent({
          run_id: run.id, task_id: null, session_id: null, ts: clock.now(), kind: 'error',
          payload: { code: 'repo_unreachable', message: why.message ?? (error instanceof Error ? error.message : String(error)), scope: 'run:' + run.id },
        });
      });
      await applyLater(ctx).run(run.id, 'fatal_error', { expected_from: 'planning' });
    } else {
      log.error('job.error', { job: `plan:${run.id}`, error: error instanceof Error ? error.message : String(error) });
    }
    return false;
  }

  const h = beginSession(ctx, { task: null, run, role: 'planner', profile_id: pick.profile_id, kind: stage.kind });
  if (h === null) return false;
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(`${dir}/kind-${h.session.id}`, stage.kind);
  void launchSession(ctx, h);
  return true;
}
