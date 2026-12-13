import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { PlanId } from '@orch/core/types';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { getRunOr404 } from '../routes/run-lookup';
// The bare-builtin pattern `util/*` in eslint.config.js also matches these relative paths.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { planEtag } from '../util/hashing';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { parseWith } from '../util/parse-with';
import { checkIfMatch, readIfMatch } from './check-if-match';
import { planDetailOf } from './plan-detail';
import { validatePlanBody } from './validate-plan-body';

const putPlanSchema = z.strictObject({ body: z.record(z.string(), z.unknown()) });

export function registerPlanWriteRoute(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'clock' | 'graph'>): void {
  app.put('/v1/runs/:runId/plan', async (request, reply) => {
    const ifMatch = readIfMatch(request.headers['if-match']);
    const { body } = parseWith(putPlanSchema, request.body);
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    if (run.state !== 'awaiting_approval') {
      throw new ApiError('conflict_state', 'The plan can only be edited while the run is awaiting approval.', { current_state: run.state });
    }
    const latest = deps.db.read.getLatestPlan(run.id);
    if (latest === null) throw new ApiError('conflict_state', 'The run has no plan yet.', { current_state: run.state });
    checkIfMatch(ifMatch, planEtag(latest.body));
    const fields = validatePlanBody(body, deps.graph);
    if (fields.length > 0) throw new ApiError('plan_invalid', 'The plan is invalid.', { fields });
    if (planEtag(body) === planEtag(latest.body)) {
      const same = planDetailOf(deps.db.read, latest);
      reply.header('ETag', same.etag);
      return same;
    }
    const now = deps.clock.now();
    const version = latest.version + 1;
    const plan = { id: `${run.id}.v${version}` as PlanId, run_id: run.id, version, body: body as unknown as typeof latest.body, created_at: now, approved_at: null };
    deps.db.tx((t) => {
      t.insertPlan(plan);
      t.insertEvent({ run_id: run.id, task_id: null, session_id: null, ts: now, kind: 'plan.saved', payload: { plan_id: plan.id, version, task_count: plan.body.tasks.length } });
    });
    const detail = planDetailOf(deps.db.read, plan);
    reply.header('ETag', detail.etag);
    return detail;
  });
}
