import type { FastifyInstance } from 'fastify';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { toApiNote } from '../views/record-views';
import { getRunOr404 } from './run-lookup';

// Same rules as util/parse-page (kept local: the package lint rules restrict importing util/ from routes/).
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function readInt(raw: unknown): number | null {
  return typeof raw === 'string' && /^[0-9]+$/.test(raw) ? Number(raw) : null;
}

function parsePage(query: Record<string, unknown>): { limit: number; offset: number } {
  const fields: Array<{ field: string; message: string }> = [];
  let limit = DEFAULT_LIMIT;
  let offset = 0;
  if (query.limit !== undefined) {
    const n = readInt(query.limit);
    if (n === null || n < 1 || n > MAX_LIMIT) fields.push({ field: 'limit', message: `limit must be an integer from 1 to ${MAX_LIMIT}` });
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

export function registerMemoryRoute(app: FastifyInstance, deps: Pick<ApiDeps, 'db' | 'engine'>): void {
  app.get('/v1/runs/:runId/memory', async (request) => {
    const run = getRunOr404(deps.db.read, (request.params as Record<string, unknown>).runId);
    const { limit, offset } = parsePage(request.query as Record<string, unknown>);
    const all = await deps.engine.listMemoryNotes(run.id);
    const lastN = deps.db.read.getSettings().memory_last_n;
    const kept = lastN >= all.length ? all : all.slice(all.length - lastN);
    return { items: kept.slice(offset, offset + limit).map(toApiNote), total: kept.length, limit, offset };
  });
}
