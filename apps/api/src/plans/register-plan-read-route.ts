import type { FastifyInstance } from 'fastify';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { getRunOr404 } from '../routes/run-lookup';
import { planDetailOf } from './plan-detail';

export function registerPlanReadRoute(app: FastifyInstance, deps: Pick<ApiDeps, 'db'>): void {
  app.get('/v1/runs/:runId/plan', async (request, reply) => {
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    const raw = (request.query as Record<string, unknown>).version;
    let plan;
    if (raw === undefined) {
      plan = deps.db.read.getLatestPlan(run.id);
      if (plan === null) throw new ApiError('not_found', `Run ${run.id} has no plan yet.`);
    } else {
      if (typeof raw !== 'string' || !/^[1-9][0-9]*$/.test(raw)) {
        throw new ApiError('validation_failed', 'The version must be a positive integer.', {
          fields: [{ field: 'version', message: 'version must be an integer of 1 or more' }],
        });
      }
      plan = deps.db.read.getPlanByVersion(run.id, Number(raw));
      if (plan === null) throw new ApiError('not_found', `Plan version ${raw} of run ${run.id} does not exist.`);
    }
    const detail = planDetailOf(deps.db.read, plan);
    reply.header('ETag', detail.etag);
    return detail;
  });
}
