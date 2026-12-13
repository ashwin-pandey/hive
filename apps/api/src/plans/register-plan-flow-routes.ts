import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { getRunOr404, runViewOf } from '../routes/run-lookup';
import { throwControlFailure } from '../routes/throw-control-failure';
import { hasRoleCoverage } from '../runs/has-role-coverage';
import { checkIfMatch, readIfMatch } from './check-if-match';

// Kept local: the package lint rules restrict importing util/ from plans/ (same as routes/run-lookup.ts).
// These copies match util/canonical-json, util/hashing.planEtag and util/parse-with exactly.

/** Object keys sorted by UTF-16 code unit order, no whitespace; undefined object values dropped. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map((v) => canonicalJson(v === undefined ? null : v)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

/** Strong, always-quoted ETag of a plan body: `"` + sha256 of canonical JSON + `"`. */
function planEtag(body: unknown): string {
  return '"' + createHash('sha256').update(canonicalJson(body), 'utf8').digest('hex') + '"';
}

const reviseSchema = z.strictObject({ instruction: z.string().min(1).max(4000) });

export function registerPlanFlowRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'engine'>): void {
  app.post('/v1/runs/:runId/plan/revise', async (request, reply) => {
    const parsed = reviseSchema.safeParse(request.body);
    if (!parsed.success) {
      const fields = parsed.error.issues.map((i) => ({
        field: i.path.length > 0 ? i.path.map(String).join('.') : 'body',
        message: i.message,
      }));
      throw new ApiError('validation_failed', 'The request is invalid.', { fields });
    }
    const { instruction } = parsed.data;
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    if (run.state !== 'awaiting_approval') {
      throw new ApiError('conflict_state', 'A plan can only be revised while the run is awaiting approval.', { current_state: run.state });
    }
    const result = await deps.engine.rejectPlan(run.id, instruction);
    if (!result.ok) throwControlFailure(result, run.state);
    return reply.status(202).send(runViewOf(deps.db.read, getRunOr404(deps.db.read, run.id)));
  });

  app.post('/v1/runs/:runId/plan/approve', async (request) => {
    const ifMatch = readIfMatch(request.headers['if-match']);
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    const latest = deps.db.read.getLatestPlan(run.id);
    if (run.state !== 'awaiting_approval' || latest === null || latest.approved_at !== null) {
      throw new ApiError('run_not_approvable', 'The run is not awaiting approval, or its latest plan is already approved.', { current_state: run.state });
    }
    checkIfMatch(ifMatch, planEtag(latest.body));
    if (!hasRoleCoverage(deps.db.read.listProfiles(), deps.db.read.listAccounts(), deps.db.read.getSettings().disallowed_models)) {
      throw new ApiError('profile_missing_role', 'Profiles must cover planner, builder and qa, and a qa profile must differ from a builder profile.', {
        fields: [{ field: 'profiles', message: 'Add active profiles on a connected account for planner, builder and qa.' }],
      });
    }
    const result = await deps.engine.approvePlan(run.id, latest.id);
    if (!result.ok) throwControlFailure(result, run.state);
    return runViewOf(deps.db.read, getRunOr404(deps.db.read, run.id));
  });
}
