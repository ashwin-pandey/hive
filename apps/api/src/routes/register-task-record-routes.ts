import type { FastifyInstance } from 'fastify';
import type { ApiDeps } from '../api-deps';
import { ApiError } from '../errors/api-error';
import { toApiCheck, toApiFinding } from '../views/record-views';
import { getTaskOr404 } from './run-lookup';

// Same behavior as util/parse-page (kept local: the package lint rules restrict importing util/ from routes/).
const MAX_LIMIT = 200;
const DEFAULT_LIMIT = 50;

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

export function registerTaskRecordRoutes(app: FastifyInstance, deps: Pick<ApiDeps, 'db'>): void {
  app.get('/v1/tasks/:taskId/checks', async (request) => {
    const task = getTaskOr404(deps.db.read, (request.params as Record<string, unknown>).taskId);
    const page = deps.db.read.pageChecks(task.id, parsePage(request.query as Record<string, unknown>));
    return { items: page.items.map(toApiCheck), total: page.total, limit: page.limit, offset: page.offset };
  });
  app.get('/v1/tasks/:taskId/findings', async (request) => {
    const task = getTaskOr404(deps.db.read, (request.params as Record<string, unknown>).taskId);
    const page = deps.db.read.pageFindings(task.id, parsePage(request.query as Record<string, unknown>));
    return { items: page.items.map(toApiFinding), total: page.total, limit: page.limit, offset: page.offset };
  });
}
