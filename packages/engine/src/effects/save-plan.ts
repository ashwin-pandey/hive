import type { PlanId } from '@orch/core/types';
import type { EffectCtx } from '../effect-types';

/** TX effect `save_plan`: stores the candidate plan body as the next plan version of the run. */
export function savePlan(ec: EffectCtx): void {
  const run = ec.run;
  if (!run) throw new Error('no run');
  const body = ec.params.plan_body;
  if (body === undefined) throw new Error('plan_body missing');

  const prior = ec.t.listPlans(run.id);
  const maxVersion = prior.reduce((max, p) => (p.version > max ? p.version : max), 0);
  const version = maxVersion + 1;
  const id = `${run.id}.v${version}` as PlanId;

  ec.t.insertPlan({
    id,
    run_id: run.id,
    version,
    body,
    created_at: ec.now,
    approved_at: null,
  });
  ec.t.insertEvent({
    run_id: run.id,
    task_id: null,
    session_id: null,
    ts: ec.now,
    kind: 'plan.saved',
    payload: { plan_id: id, version, task_count: body.tasks.length },
  });
}
