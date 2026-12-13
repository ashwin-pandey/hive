import type { Session } from '@orch/core/types';
import type { EngineCtx } from './engine-state';
import { readSessionEnd } from './session-end-file';
import { validatePlanBody } from './validate-plan-body';
import { validateReviewJson } from './validate-review-json';
import { applyLater } from './apply-later';

/** Applies the end of a planner, plan_revise or plan_review session: marker files, run guidance, and the planning attempt limit. */
export async function processPlannerEnded(ctx: EngineCtx, s: Session): Promise<void> {
  const { db, fs, paths, clock } = ctx.deps;
  const later = applyLater(ctx);
  const dir = paths.planDir(s.run_id);
  let kind = 'planner';
  if (await fs.exists(`${dir}/kind-${s.id}`)) kind = (await fs.readFile(`${dir}/kind-${s.id}`)).trim();
  const end = await readSessionEnd(ctx, s.run_id, s.id);
  const run = db.read.getRun(s.run_id);
  if (run === null || run.state !== 'planning') {
    await later.session(s.id, 'settle', { expected_from: 'ended' });
    return;
  }

  const setGuidance = (guidance: string | null, withLimit: boolean): void => {
    db.tx((t) => {
      const now = clock.now();
      t.updateRun(run.id, 'planning', { guidance, updated_at: now });
      if (withLimit && end.limit !== null) {
        const account = t.getAccount(end.limit.account_id);
        t.updateAccount(end.limit.account_id, { limit_until: Math.max(account?.limit_until ?? 0, end.limit.resets_at) });
        t.insertEvent({
          run_id: run.id,
          task_id: null,
          session_id: s.id,
          ts: now,
          kind: 'limit.hit',
          payload: { account_id: end.limit.account_id, resets_at: end.limit.resets_at },
        });
      }
    });
  };

  if (kind === 'plan_review') {
    await fs.mkdir(dir, { recursive: true });
    const review = s.outcome === 'done' ? validateReviewJson(end.planner_json) : null;
    if (review !== null && review.ok) {
      await fs.writeFile(`${dir}/review.json`, JSON.stringify(review.review));
    } else {
      await fs.writeFile(`${dir}/review.json`, JSON.stringify({ gaps: [], ok: true, skipped: true }));
    }
    await later.session(s.id, 'settle', { expected_from: 'ended' });
    return;
  }

  const isRevise = kind === 'plan_revise';
  const validation = end.planner_json !== null ? validatePlanBody(end.planner_json) : null;

  if (s.outcome === 'done' && validation !== null && validation.ok) {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(`${dir}/candidate.json`, JSON.stringify(validation.body));
    if (isRevise) await fs.writeFile(`${dir}/revised.flag`, '');
    setGuidance(null, false);
    await later.session(s.id, 'settle', { expected_from: 'ended' });
    return;
  }

  if (isRevise) {
    await fs.mkdir(dir, { recursive: true });
    if (!(await fs.exists(`${dir}/candidate.json`))) {
      const latest = db.read.getLatestPlan(run.id);
      if (latest !== null) await fs.writeFile(`${dir}/candidate.json`, JSON.stringify(latest.body));
    }
    await fs.writeFile(`${dir}/revised.flag`, '');
    await later.session(s.id, 'settle', { expected_from: 'ended' });
    return;
  }

  const errors = validation !== null && !validation.ok ? validation.errors : [];
  const reason = errors.length > 0 ? errors.slice(0, 5).join('; ') : s.outcome;
  setGuidance(`Your previous plan was invalid: ${reason}`, s.outcome === 'limit_hit');
  await later.session(s.id, 'settle', { expected_from: 'ended' });
  await later.run(run.id, 'plan_failed', { expected_from: 'planning' });
}
