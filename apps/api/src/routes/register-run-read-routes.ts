import type { FastifyInstance } from 'fastify';
import { RunState } from '@orch/core/enums';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { getRunOr404, runViewOf } from './run-lookup';

// Same rules as util/parse-page (kept local: the package lint rules restrict importing util/ from routes/).
// Default limit 50, maximum 200, offset 0 or more; anything else is a 422 validation_failed.
function readPage(query: Record<string, unknown>): { limit: number; offset: number } {
  const readInt = (raw: unknown): number | null => (typeof raw === 'string' && /^[0-9]+$/.test(raw) ? Number(raw) : null);
  const fields: Array<{ field: string; message: string }> = [];
  let limit = 50;
  let offset = 0;
  if (query.limit !== undefined) {
    const n = readInt(query.limit);
    if (n === null || n < 1 || n > 200) fields.push({ field: 'limit', message: 'limit must be an integer from 1 to 200' });
    else limit = n;
  }
  if (query.offset !== undefined) {
    const n = readInt(query.offset);
    if (n === null) fields.push({ field: 'offset', message: 'offset must be an integer of 0 or more' });
    else offset = n;
  }
  if (fields.length > 0) throw new ApiError('validation_failed', 'Invalid paging parameters.', { fields });
  return { limit, offset };
}

export function registerRunReadRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db'>): void {
  app.get('/v1/runs', async (request) => {
    const query = request.query as Record<string, unknown>;
    const { limit, offset } = readPage(query);
    let state: RunState | undefined;
    if (query.state !== undefined) {
      if (typeof query.state !== 'string' || !(RunState as readonly string[]).includes(query.state)) {
        throw new ApiError('validation_failed', 'The state filter is not a run state.', {
          fields: [{ field: 'state', message: `state must be one of ${RunState.join(', ')}` }],
        });
      }
      state = query.state as RunState;
    }
    const page = deps.db.read.pageRuns({ limit, offset, ...(state === undefined ? {} : { state }) });
    return {
      items: page.items.map((run) => runViewOf(deps.db.read, run)),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
    };
  });

  app.get('/v1/runs/:runId', async (request) => {
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    return runViewOf(deps.db.read, run);
  });
}
